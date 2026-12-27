const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Doctor = require("../models/Doctor");
const { AppError } = require("../middleware/errorMiddleware");

const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new AppError("JWT_SECRET is not configured on the server.", 500);
  }

  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
};

// @desc    Register a new patient account (public registration always assigns PATIENT role)
// @route   POST /api/auth/register
// @access  Public
const registerPatient = async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return next(new AppError("Name is required", 400));
    }
    if (!email || typeof email !== "string" || !email.trim()) {
      return next(new AppError("Email is required", 400));
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return next(new AppError("Password is required and must be at least 6 characters", 400));
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(new AppError("An account with this email already exists", 409));
    }

    // Security: Always force role to PATIENT regardless of any role sent in req.body
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      phone: typeof phone === "string" ? phone.trim() : "",
      role: "PATIENT",
    });

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: "Patient registered successfully",
      data: {
        user: user.toJSON(),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login for Patient, Doctor, and Admin
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || typeof email !== "string" || !email.trim()) {
      return next(new AppError("Email is required", 400));
    }
    if (!password || typeof password !== "string") {
      return next(new AppError("Password is required", 400));
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select("+password");

    if (!user) {
      return next(new AppError("Invalid email or password", 401));
    }

    const isPasswordMatch = await user.comparePassword(password);
    if (!isPasswordMatch) {
      return next(new AppError("Invalid email or password", 401));
    }

    if (!user.isActive) {
      return next(new AppError("Your account has been deactivated. Please contact admin.", 401));
    }

    const token = generateToken(user);
    const responseData = {
      user: user.toJSON(),
      token,
    };

    if (user.role === "DOCTOR") {
      const doctorProfile = await Doctor.findOne({ user: user._id }).populate(
        "department",
        "name description location"
      );
      if (doctorProfile) {
        responseData.doctorProfile = doctorProfile;
      }
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current logged-in user's profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  try {
    const data = {
      user: req.user,
    };

    if (req.user.role === "DOCTOR") {
      const doctorProfile = await Doctor.findOne({ user: req.user._id }).populate(
        "department",
        "name description location"
      );
      if (doctorProfile) {
        data.doctorProfile = doctorProfile;
      }
    }

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update current logged-in user's permitted profile fields (name, phone)
// @route   PUT /api/auth/me
// @access  Private
const updateMe = async (req, res, next) => {
  try {
    const { name, phone } = req.body || {};

    const user = await User.findById(req.user._id);
    if (!user) {
      return next(new AppError("User not found", 404));
    }

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2) {
        return next(new AppError("Name must be at least 2 characters", 400));
      }
      user.name = name.trim();
    }

    if (phone !== undefined) {
      if (typeof phone !== "string") {
        return next(new AppError("Phone must be a string", 400));
      }
      user.phone = phone.trim();
    }

    await user.save();

    const data = {
      user: user.toJSON(),
    };

    if (user.role === "DOCTOR") {
      const doctorProfile = await Doctor.findOne({ user: user._id }).populate(
        "department",
        "name description location"
      );
      if (doctorProfile) {
        data.doctorProfile = doctorProfile;
      }
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerPatient,
  login,
  getMe,
  updateMe,
};
