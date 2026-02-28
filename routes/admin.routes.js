const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');

// GET /api/admin/users — list all registered student users
router.get('/users', protect, adminOnly, async (req, res) => {
    try {
        const users = await User.find({ role: { $ne: 'admin' } })
            .select('name email phone targetExam currentClass enrolledCourses createdAt')
            .populate({ path: 'enrolledCourses.course', select: 'title subject targetClass' })
            .sort({ createdAt: -1 });

        res.json({ success: true, count: users.length, users });
    } catch (err) {
        console.error('[Admin Users]', err);
        res.status(500).json({ success: false, message: 'Failed to load users' });
    }
});

module.exports = router;
