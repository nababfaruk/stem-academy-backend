const mongoose = require("mongoose");

const ProgressSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
    percentComplete: { type: Number, default: 0 },
    completedLectures: [
        {
            lectureId: { type: String },
            watchedSeconds: { type: Number },
        },
    ],
    lastWatched: {
        lectureId: { type: String },
        chapterId: { type: String },
        timestamp: { type: Number },
        watchedAt: { type: Date },
    },
}, { timestamps: true });

module.exports = mongoose.model("Progress", ProgressSchema);
