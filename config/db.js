const mongoose = require("mongoose");

let cachedConnectPromise = null;

/**
 * Connect to MongoDB using process.env.MONGO_URI, caching the connection
 * across serverless invocations.
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("MONGO_URI is not defined in environment variables.");
  }

  if (!cachedConnectPromise) {
    cachedConnectPromise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: 10000,
      })
      .then((conn) => {
        console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
        return conn;
      })
      .catch((err) => {
        cachedConnectPromise = null;
        throw err;
      });
  }

  return cachedConnectPromise;
};

module.exports = connectDB;
