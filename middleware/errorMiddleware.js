class AppError extends Error {
  constructor(message, statusCode = 500, errors = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const notFound = (req, _res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

// Centralized error handler (must keep 4 parameters for Express)
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal Server Error";
  let errors = err.errors;

  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON payload in request body";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    const validationMessages = Object.values(err.errors).map((e) => e.message);
    message = "Validation failed";
    errors = validationMessages;
  } else if (err.code === 11000) {
    statusCode = 409;
    const keyPattern = err.keyPattern || {};
    if (keyPattern.doctor && keyPattern.appointmentDate && keyPattern.timeSlot) {
      message =
        "This doctor already has an appointment booked for the selected date and time slot";
    } else {
      const duplicateField = Object.keys(err.keyValue || keyPattern)[0];
      message = duplicateField
        ? `${duplicateField.charAt(0).toUpperCase() + duplicateField.slice(1)} already exists`
        : "Duplicate resource conflict";
    }
  } else if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid authentication token";
  } else if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Authentication token has expired";
  }

  if (statusCode === 500) {
    console.error("[Server Error]", err.message);
  }

  const response = {
    success: false,
    message,
  };

  if (errors) {
    response.errors = errors;
  }

  res.status(statusCode).json(response);
};

module.exports = {
  AppError,
  notFound,
  errorHandler,
};
