const mongoose = require("mongoose");
const { app, ensureAdminAccount } = require("../server");
const connectDB = require("../config/db");

let adminCheckPromise;

module.exports = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB();
    }

    if (!adminCheckPromise) {
      adminCheckPromise = ensureAdminAccount().catch((error) => {
        adminCheckPromise = null;
        throw error;
      });
    }

    await adminCheckPromise;
    return app(req, res);
  } catch (error) {
    console.error("API initialization failed:", error.message);
    return res.status(503).json({
      success: false,
      message: "Backend initialization failed"
    });
  }
};
