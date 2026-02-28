const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const { body, validationResult } = require("express-validator");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const { generateOTP, sendEmailOTP, sendSmsOTP } = require("../services/otpService");

// ── Helper: generate JWT ──────────────────────────────────────────────────────
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || "30d",
  });
};

// ── POST /api/auth/request-otp ────────────────────────────────────────────────
router.post("/request-otp", async (req, res) => {
  const { identifier, password, name, targetExam, currentClass } = req.body;
  // identifier could be email or phone. 
  if (!identifier) return res.status(400).json({ success: false, message: "Please provide email or phone" });

  try {
    let user = await User.findOne({ $or: [{ email: identifier }, { phone: identifier }] }).select("+password +role");

    // Admin login requires BOTH OTP + Password
    if (user && user.role === "admin") {
      if (!password) {
        return res.status(401).json({ success: false, message: "Admins require a password to authenticate" });
      }
      const isMatch = await user.matchPassword(password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: "Invalid admin credentials" });
      }

      // Admin gets Both OTPs
      const eOtp = generateOTP();
      const sOtp = generateOTP();

      user.emailOtp = eOtp;
      user.smsOtp = sOtp;
      // Expires 10 mins
      user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      await user.save();

      const promises = [];
      if (user.email) promises.push(sendEmailOTP(user.email, eOtp));
      if (user.phone) promises.push(sendSmsOTP(user.phone, sOtp));
      await Promise.all(promises);

      return res.json({ success: true, message: "OTP sent to both Email and SMS (Admin 2FA)" });
    }

    // User flow (Student/Teacher)
    // If user doesn't exist, create a new pending user structure for registration
    if (!user) {
      const isEmail = identifier.includes('@');
      user = new User({
        name: name || "New Student",
        targetExam: targetExam || "Other",
        currentClass: currentClass || "Class 11",
        role: "student"
      });
      if (isEmail) user.email = identifier.toLowerCase();
      else user.phone = identifier;
    }

    const otp = generateOTP();
    // Decide which channel the identifier represents
    const isEmail = identifier.includes('@');
    if (isEmail) {
      user.emailOtp = otp;
      user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      await user.save();
      await sendEmailOTP(identifier, otp);
      return res.json({ success: true, message: "OTP sent to email" });
    } else {
      user.smsOtp = otp;
      user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      await user.save();
      await sendSmsOTP(identifier, otp);
      return res.json({ success: true, message: "OTP sent to SMS" });
    }
  } catch (err) {
    console.error("[OTP Request Error]", err.message);
    res.status(500).json({ success: false, message: "Server error during OTP request" });
  }
});

// ── POST /api/auth/verify-otp ─────────────────────────────────────────────────
router.post("/verify-otp", async (req, res) => {
  const { identifier, otp, emailOtp, smsOtp } = req.body;
  if (!identifier) return res.status(400).json({ success: false, message: "Please provide email or phone" });

  try {
    const user = await User.findOne({ $or: [{ email: identifier }, { phone: identifier }] }).select("+emailOtp +smsOtp +otpExpires +role");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    if (!user.otpExpires || user.otpExpires < new Date()) {
      return res.status(400).json({ success: false, message: "OTP has expired. Please request a new one." });
    }

    if (user.role === "admin") {
      // Must have both
      if (!emailOtp || !smsOtp) return res.status(400).json({ success: false, message: "Admins must provide BOTH email and sms OTPs" });
      if (user.emailOtp !== emailOtp || user.smsOtp !== smsOtp) {
        return res.status(400).json({ success: false, message: "Invalid OTPs" });
      }
    } else {
      // User just needs the one they requested
      const isEmail = identifier.includes('@');
      if (isEmail && user.emailOtp !== otp) {
        return res.status(400).json({ success: false, message: "Invalid email OTP" });
      } else if (!isEmail && user.smsOtp !== otp) {
        return res.status(400).json({ success: false, message: "Invalid SMS OTP" });
      }
    }

    // Wipe OTPs
    user.emailOtp = undefined;
    user.smsOtp = undefined;
    user.otpExpires = undefined;
    await user.save();

    const token = generateToken(user._id);
    res.json({
      success: true,
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatar: user.avatar,
        targetExam: user.targetExam,
        currentClass: user.currentClass,
      },
    });
  } catch (err) {
    console.error("[OTP Verify Error]", err.message);
    res.status(500).json({ success: false, message: "Server error during OTP verification" });
  }
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────
router.get("/me", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate("enrolledCourses.course", "title thumbnail subject price");
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ── PUT /api/auth/profile ─────────────────────────────────────────────────────
router.put("/profile", protect, async (req, res) => {
  const { name, phone, targetExam, currentClass, avatar } = req.body;
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name, phone, targetExam, currentClass, avatar },
      { new: true, runValidators: true }
    );
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: "Could not update profile" });
  }
});

module.exports = router;
