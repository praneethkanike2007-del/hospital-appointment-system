require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const User = require("./models/User");

const authRoutes = require("./routes/authRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const doctorRoutes = require("./routes/doctorRoutes");
const appointmentRoutes = require("./routes/appointmentRoutes");
const patientRoutes = require("./routes/patientRoutes");
const { AppError, notFound, errorHandler } = require("./middleware/errorMiddleware");

const app = express();

// Origin-restricted CORS support (supports comma-separated CLIENT_URL origins)
const rawOrigins = process.env.CLIENT_URL || "http://localhost:5173";
const allowedOrigins = rawOrigins
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use((req, res, next) => {
  const requestOrigin = req.headers.origin ? req.headers.origin.replace(/\/+$/, "") : "";
  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// Body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * Create an initial ADMIN user from .env if configured and not already in DB.
 * Does not modify or overwrite any existing user records.
 */
const ensureAdminAccount = async () => {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME || "System Admin";

  if (!adminEmail || !adminPassword) {
    return;
  }

  const normalizedEmail = adminEmail.trim().toLowerCase();
  const existingAdmin = await User.findOne({ email: normalizedEmail });

  if (!existingAdmin) {
    await User.create({
      name: adminName.trim(),
      email: normalizedEmail,
      password: adminPassword,
      role: "ADMIN",
    });
    console.log(`Initial admin account created: ${normalizedEmail}`);
  }
};

let dbReadyPromise = null;

const ensureDatabaseReady = async () => {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!dbReadyPromise) {
    dbReadyPromise = (async () => {
      await connectDB();
      await ensureAdminAccount();
    })().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  await dbReadyPromise;
};

// Lazily connect to MongoDB on serverless cold starts
app.use(async (req, _res, next) => {
  if (process.env.NODE_ENV === "test" || mongoose.connection.readyState === 1) {
    return next();
  }
  try {
    await ensureDatabaseReady();
    return next();
  } catch {
    if (req.path === "/api/health" || req.path === "/") {
      return next();
    }
    return next(new AppError("Database connection is currently unavailable", 503));
  }
});

// Root welcome route
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to Hospital Appointment Management System",
  });
});

// Health-check endpoint
app.get("/api/health", (_req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  const statusCode = isDbConnected ? 200 : 503;

  res.status(statusCode).json({
    success: isDbConnected,
    status: isDbConnected ? "OK" : "DEGRADED",
    database: isDbConnected ? "connected" : "disconnected",
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/patients", patientRoutes);

// 404 and centralized error handling
app.use(notFound);
app.use(errorHandler);

const startServer = async () => {
  try {
    await connectDB();
    await ensureAdminAccount();

    const PORT = process.env.PORT || 5000;
    const server = app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
    return server;
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

// Export Express app directly for Vercel serverless while preserving named helpers
app.app = app;
app.startServer = startServer;
app.ensureAdminAccount = ensureAdminAccount;
module.exports = app;
