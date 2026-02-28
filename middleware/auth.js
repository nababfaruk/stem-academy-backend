const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Stub for protect middleware
const protect = async (req, res, next) => {
    // Bypassing auth for now
    req.user = { _id: "dummy_user_id" };
    next();
};

// Stub for adminOnly middleware
const adminOnly = (req, res, next) => {
    // Bypassing admin check for now
    next();
};

module.exports = { protect, adminOnly };
