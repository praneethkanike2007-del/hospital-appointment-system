const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { AppError } = require("./errorMiddleware");

const protect = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next(new AppError("Authentication required. Please provide a Bearer token.", 401));
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      return next(new AppError("Authentication token is missing.", 401));
    }

    if (!process.env.JWT_SECRET) {
      return next(new AppError("JWT_SECRET is not configured on the server.", 500));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return next(new AppError("User belonging to this token no longer exists.", 401));
    }

    if (!user.isActive) {
      return next(new AppError("Your account has been deactivated. Please contact admin.", 401));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { protect };
