const mongoose = require("mongoose");

const lectureSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: "" },
  videoUrl: { type: String, required: true },
  videoPublicId: { type: String, default: "" },
  duration: { type: Number, default: 0 }, // in minutes
  order: { type: Number, default: 0 },
  isFree: { type: Boolean, default: false },
  notes: { type: String, default: "" }, // PDF URL
  createdAt: { type: Date, default: Date.now },
});

const chapterSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: "" },
  order: { type: Number, default: 0 },
  lectures: [lectureSchema],
});

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Course title is required"],
      trim: true,
      maxlength: [120, "Title cannot exceed 120 characters"],
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
    },
    shortDescription: {
      type: String,
      maxlength: [200, "Short description max 200 chars"],
    },
    thumbnail: {
      type: String,
      default: "",
    },
    instructor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subject: {
      type: String,
      enum: ["Physics", "Chemistry", "Mathematics", "Biology", "Science", "English", "Computer Science", "Other"],
      required: true,
    },
    targetClass: {
      type: String,
      enum: ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12", "Dropper", "All"],
      default: "Class 11",
    },
    targetExam: {
      type: String,
      enum: ["JEE", "NEET", "Class 10 Boards", "Class 12 Boards", "Olympiad", "General", "All"],
      default: "All",
    },
    language: {
      type: String,
      enum: ["Hindi", "English", "Hinglish", "Assamese", "Bengali"],
      default: "English",
    },
    price: {
      type: Number,
      required: true,
      default: 0,
    },
    originalPrice: {
      type: Number,
      default: 0,
    },
    isFree: {
      type: Boolean,
      default: false,
    },
    chapters: [chapterSchema],
    enrolledStudents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    rating: {
      average: { type: Number, default: 0, min: 0, max: 5 },
      count: { type: Number, default: 0 },
    },
    reviews: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    tags: [String],
    whatYouLearn: [String],
    requirements: [String],
    totalDuration: { type: Number, default: 0 }, // total minutes
    totalLectures: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: false },
    publishedAt: { type: Date },
    level: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced"],
      default: "Intermediate",
    },
  },
  { timestamps: true }
);

// Auto-generate slug from title
courseSchema.pre("save", function () {
  if (this.isModified("title") && !this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, "")
      .replace(/\s+/g, "-")
      .substring(0, 80) + "-" + Date.now().toString().slice(-5);
  }
  // Update total counts
  let totalLectures = 0;
  let totalDuration = 0;
  this.chapters.forEach((ch) => {
    totalLectures += ch.lectures.length;
    ch.lectures.forEach((lec) => { totalDuration += lec.duration || 0; });
  });
  this.totalLectures = totalLectures;
  this.totalDuration = totalDuration;
});

module.exports = mongoose.model("Course", courseSchema);
