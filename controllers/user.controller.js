// backend/controllers/user.controller.js
const bcrypt = require("bcryptjs");
const User = require("../models/user.model");

// Helper — remove sensitive fields
const safeUserResponse = (userDoc) => {
  const user = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete user.password;
  return user;
};

// Get all users
exports.getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find().select("-password");
    return res.json(users);
  } catch (error) {
    return next(error);
  }
};

// Get user by ID
exports.getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select("-password").lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json(user);
  } catch (error) {
    return res.status(500).json({ error: error.message || "Server error" });
  }
};

// Create User
exports.createUser = async (req, res, next) => {
  try {
    const { fullName, email, userName, password, role } = req.body;

    // Validation
    if (!fullName || !email || !password || !userName) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    // Check for existing email
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({ message: "Email already used" });
    }

    // Check for existing username
    const existingUser = await User.findOne({ userName });
    if (existingUser) {
      return res.status(400).json({ message: "UserName already used" });
    }

    // Create user with plain password - model will hash it
    const user = new User({
      fullName,
      email,
      userName,
      password, // Send plain password, model will hash it
      role: role || "Staff",
    });

    await user.save();

    return res.status(201).json({
      message: "User created successfully",
      user: safeUserResponse(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({
        message: `${field === "email" ? "Email" : "Username"} already in use`,
      });
    }
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({ message: messages.join(", ") });
    }
    return next(error);
  }
};

// Update user by ID
exports.updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const requester = req.user;

    if (!requester) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const requesterId = requester.id?.toString();
    const targetId = id.toString();

    // Permission check
    if (
      requesterId !== targetId &&
      !["Admin", "SuperAdmin"].includes(requester.role)
    ) {
      return res.status(403).json({ message: "Forbidden" });
    }

    // ❌ Block username update completely
    if (req.body.userName !== undefined) {
      return res.status(400).json({
        message: "Username cannot be changed",
      });
    }

    // Prevent role escalation
    if (req.body.role === "SuperAdmin" && requester.role !== "SuperAdmin") {
      return res.status(403).json({
        message: "Only SuperAdmin can assign SuperAdmin role",
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Email uniqueness check
    if (req.body.email && req.body.email !== user.email) {
      const conflict = await User.findOne({ email: req.body.email });
      if (conflict) {
        return res.status(400).json({ message: "Email already in use" });
      }
    }

    // ✅ Allowed updates
    if (req.body.fullName !== undefined) user.fullName = req.body.fullName;
    if (req.body.email !== undefined) user.email = req.body.email;
    if (req.body.role !== undefined) user.role = req.body.role;

    // Password update (hashed by model)
    if (req.body.password?.trim()) {
      user.password = req.body.password;
    }

    await user.save();

    return res.json({
      message: "User updated successfully",
      user: safeUserResponse(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        message: "Duplicate field value",
      });
    }

    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ message: messages.join(", ") });
    }

    return next(error);
  }
};
