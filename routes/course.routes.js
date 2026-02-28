const express = require("express");
const router = express.Router();
const Course = require("../models/Course");
const User = require("../models/User");
const Progress = require("../models/Progress");
const { protect, adminOnly } = require("../middleware/auth");

// ── GET /api/courses ─── List all published courses ──────────────────────────
router.get("/", async (req, res) => {
  try {
    const { subject, targetExam, targetClass, search, isFree, page = 1, limit = 12 } = req.query;
    const filter = { isPublished: true };

    if (subject) filter.subject = subject;
    if (targetExam) filter.targetExam = targetExam;
    if (targetClass) filter.targetClass = targetClass;
    if (isFree === "true") filter.isFree = true;
    if (search) filter.$text = { $search: search };

    const skip = (Number(page) - 1) * Number(limit);
    const total = await Course.countDocuments(filter);
    const courses = await Course.find(filter)
      .populate("instructor", "name avatar")
      .select("-chapters")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    res.json({
      success: true,
      courses,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/courses/:id ─── Single course detail ────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate("instructor", "name avatar email")
      .populate("reviews.user", "name avatar");

    if (!course) return res.status(404).json({ success: false, message: "Course not found" });

    // Hide video URLs for non-enrolled / non-free lectures
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer")) {
      try {
        const jwt = require("jsonwebtoken");
        const decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
        userId = decoded.id;
      } catch (_) {}
    }

    const isEnrolled = userId
      ? course.enrolledStudents.some((id) => id.toString() === userId)
      : false;

    const sanitized = course.toObject();
    if (!isEnrolled) {
      sanitized.chapters = sanitized.chapters.map((ch) => ({
        ...ch,
        lectures: ch.lectures.map((lec) => ({
          ...lec,
          videoUrl: lec.isFree ? lec.videoUrl : null,
          notes: lec.isFree ? lec.notes : null,
        })),
      }));
    }

    res.json({ success: true, course: sanitized, isEnrolled });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/courses ─── Create course (admin/teacher only) ─────────────────
router.post("/", protect, adminOnly, async (req, res) => {
  try {
    const course = await Course.create({ ...req.body, instructor: req.user._id });
    res.status(201).json({ success: true, course });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── PUT /api/courses/:id ─── Update course ────────────────────────────────────
router.put("/:id", protect, adminOnly, async (req, res) => {
  try {
    const course = await Course.findByIdAndUpdate(req.params.id, req.body, {
      new: true, runValidators: true,
    });
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    res.json({ success: true, course });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── POST /api/courses/:id/chapter ─── Add chapter ────────────────────────────
router.post("/:id/chapter", protect, adminOnly, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    course.chapters.push(req.body);
    await course.save();
    res.json({ success: true, course });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── POST /api/courses/:id/chapter/:chapterId/lecture ─── Add lecture ──────────
router.post("/:id/chapter/:chapterId/lecture", protect, adminOnly, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    const chapter = course.chapters.id(req.params.chapterId);
    if (!chapter) return res.status(404).json({ success: false, message: "Chapter not found" });
    chapter.lectures.push(req.body);
    await course.save();
    res.json({ success: true, course });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ── POST /api/courses/:id/enroll ─── Enroll (free courses) ───────────────────
router.post("/:id/enroll", protect, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (!course.isFree && course.price > 0) {
      return res.status(400).json({ success: false, message: "This course requires payment" });
    }

    const alreadyEnrolled = course.enrolledStudents.includes(req.user._id);
    if (alreadyEnrolled) {
      return res.status(400).json({ success: false, message: "Already enrolled" });
    }

    course.enrolledStudents.push(req.user._id);
    await course.save();

    await User.findByIdAndUpdate(req.user._id, {
      $push: { enrolledCourses: { course: course._id } },
    });

    await Progress.create({ user: req.user._id, course: course._id });

    res.json({ success: true, message: "Enrolled successfully!" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/courses/:id/progress ─── Get student's progress ─────────────────
router.get("/:id/progress", protect, async (req, res) => {
  try {
    const progress = await Progress.findOne({ user: req.user._id, course: req.params.id });
    res.json({ success: true, progress });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PUT /api/courses/:id/progress ─── Update lecture watch progress ───────────
router.put("/:id/progress", protect, async (req, res) => {
  const { lectureId, chapterId, timestamp, completed } = req.body;
  try {
    let progress = await Progress.findOne({ user: req.user._id, course: req.params.id });
    if (!progress) {
      progress = await Progress.create({ user: req.user._id, course: req.params.id });
    }

    progress.lastWatched = { lectureId, chapterId, timestamp, watchedAt: new Date() };

    if (completed && !progress.completedLectures.find((l) => l.lectureId === lectureId)) {
      progress.completedLectures.push({ lectureId, watchedSeconds: timestamp });
      const course = await Course.findById(req.params.id);
      const total = course.totalLectures || 1;
      progress.percentComplete = Math.round((progress.completedLectures.length / total) * 100);
    }

    await progress.save();
    res.json({ success: true, progress });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/courses/:id/review ─── Add review ───────────────────────────────
router.post("/:id/review", protect, async (req, res) => {
  const { rating, comment } = req.body;
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });

    const alreadyReviewed = course.reviews.find((r) => r.user.toString() === req.user._id.toString());
    if (alreadyReviewed) return res.status(400).json({ success: false, message: "Already reviewed" });

    course.reviews.push({ user: req.user._id, rating, comment });
    course.rating.count = course.reviews.length;
    course.rating.average = course.reviews.reduce((acc, r) => acc + r.rating, 0) / course.reviews.length;
    await course.save();

    res.status(201).json({ success: true, message: "Review added" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/courses/:id ────────────────────────────────────────────────────
router.delete("/:id", protect, adminOnly, async (req, res) => {
  try {
    await Course.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "Course deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/courses/admin/all ─── Admin: all courses including unpublished ────
router.get("/admin/all", protect, adminOnly, async (req, res) => {
  try {
    const courses = await Course.find({})
      .populate("instructor", "name")
      .select("-chapters")
      .sort({ createdAt: -1 });
    res.json({ success: true, courses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
