const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const Razorpay = require("razorpay");
const { protect } = require("../middleware/auth");
const Payment = require("../models/Payment");
const Course = require("../models/Course");
const User = require("../models/User");
const Progress = require("../models/Progress");

// Initialize Razorpay
const getRazorpay = () => {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

// ── POST /api/payment/create-order ────────────────────────────────────────────
router.post("/create-order", protect, async (req, res) => {
  const { courseId } = req.body;

  try {
    const course = await Course.findById(courseId);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });

    if (course.isFree) {
      return res.status(400).json({ success: false, message: "This course is free. Use /enroll instead." });
    }

    const alreadyEnrolled = course.enrolledStudents.includes(req.user._id);
    if (alreadyEnrolled) {
      return res.status(400).json({ success: false, message: "Already enrolled in this course" });
    }

    const razorpay = getRazorpay();
    const options = {
      amount: course.price * 100, // paise
      currency: "INR",
      receipt: `rcpt_${req.user._id}_${courseId}_${Date.now()}`,
      notes: { courseId, userId: req.user._id.toString() },
    };

    const order = await razorpay.orders.create(options);

    // Save pending payment record
    const payment = await Payment.create({
      user: req.user._id,
      course: courseId,
      razorpayOrderId: order.id,
      amount: course.price,
    });

    res.json({
      success: true,
      order,
      key: process.env.RAZORPAY_KEY_ID,
      course: { title: course.title, thumbnail: course.thumbnail, price: course.price },
      user: { name: req.user.name, email: req.user.email },
    });
  } catch (err) {
    console.error("[Payment Order Error]", err.message);
    res.status(500).json({ success: false, message: "Could not create payment order" });
  }
});

// ── POST /api/payment/verify ──────────────────────────────────────────────────
router.post("/verify", protect, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, courseId } = req.body;

  try {
    // Verify signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, message: "Payment verification failed — invalid signature" });
    }

    // Update payment record
    const payment = await Payment.findOneAndUpdate(
      { razorpayOrderId: razorpay_order_id },
      {
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        status: "paid",
        paidAt: new Date(),
      },
      { new: true }
    );

    // Enroll student
    await Course.findByIdAndUpdate(courseId, {
      $addToSet: { enrolledStudents: req.user._id },
    });

    await User.findByIdAndUpdate(req.user._id, {
      $push: { enrolledCourses: { course: courseId } },
    });

    // Initialize progress
    const existingProgress = await Progress.findOne({ user: req.user._id, course: courseId });
    if (!existingProgress) {
      await Progress.create({ user: req.user._id, course: courseId });
    }

    res.json({ success: true, message: "Payment verified and enrollment successful!", payment });
  } catch (err) {
    console.error("[Payment Verify Error]", err.message);
    res.status(500).json({ success: false, message: "Server error during payment verification" });
  }
});

// ── GET /api/payment/my-payments ─────────────────────────────────────────────
router.get("/my-payments", protect, async (req, res) => {
  try {
    const payments = await Payment.find({ user: req.user._id, status: "paid" })
      .populate("course", "title thumbnail price")
      .sort({ paidAt: -1 });
    res.json({ success: true, payments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
