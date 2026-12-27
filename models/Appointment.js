const mongoose = require("mongoose");

const APPOINTMENT_STATUSES = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"];
const ACTIVE_SLOT_STATUSES = ["PENDING", "CONFIRMED", "COMPLETED"];
const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const appointmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Patient is required"],
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: [true, "Doctor is required"],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department is required"],
    },
    appointmentDate: {
      type: Date,
      required: [true, "Appointment date is required"],
    },
    timeSlot: {
      type: String,
      required: [true, "Time slot is required"],
      trim: true,
      match: [TIME_SLOT_REGEX, "Time slot must be in 24-hour HH:MM format (e.g. 10:30)"],
    },
    reason: {
      type: String,
      required: [true, "Reason for appointment is required"],
      trim: true,
      minlength: [3, "Reason must be at least 3 characters"],
      maxlength: [500, "Reason cannot exceed 500 characters"],
    },
    status: {
      type: String,
      enum: {
        values: APPOINTMENT_STATUSES,
        message: "Status must be PENDING, CONFIRMED, COMPLETED, or CANCELLED",
      },
      default: "PENDING",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, "Notes cannot exceed 1000 characters"],
      default: "",
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [500, "Cancellation reason cannot exceed 500 characters"],
      default: "",
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent double-booking the same doctor, date, and time slot while ignoring cancelled slots
appointmentSchema.index(
  { doctor: 1, appointmentDate: 1, timeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_SLOT_STATUSES },
    },
  }
);

appointmentSchema.index({ patient: 1, appointmentDate: -1 });
appointmentSchema.index({ doctor: 1, appointmentDate: 1 });

module.exports = mongoose.model("Appointment", appointmentSchema);
module.exports.APPOINTMENT_STATUSES = APPOINTMENT_STATUSES;
module.exports.ACTIVE_SLOT_STATUSES = ACTIVE_SLOT_STATUSES;
module.exports.TIME_SLOT_REGEX = TIME_SLOT_REGEX;
