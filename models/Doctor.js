const mongoose = require("mongoose");

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const doctorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      unique: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Department",
      required: [true, "Department reference is required"],
    },
    specialization: {
      type: String,
      required: [true, "Specialization is required"],
      trim: true,
      minlength: [2, "Specialization must be at least 2 characters"],
      maxlength: [120, "Specialization cannot exceed 120 characters"],
    },
    qualification: {
      type: String,
      trim: true,
      maxlength: [200, "Qualification cannot exceed 200 characters"],
      default: "",
    },
    experienceYears: {
      type: Number,
      min: [0, "Experience years cannot be negative"],
      max: [70, "Experience years cannot exceed 70"],
      default: 0,
    },
    consultationFee: {
      type: Number,
      min: [0, "Consultation fee cannot be negative"],
      default: 0,
    },
    availableDays: {
      type: [String],
      enum: {
        values: DAYS_OF_WEEK,
        message: "Invalid day of week in availableDays",
      },
      default: [],
    },
    availableSlots: {
      type: [String],
      validate: {
        validator(slots) {
          return slots.every((slot) => TIME_SLOT_REGEX.test(slot));
        },
        message: "All availableSlots must be in 24-hour HH:MM format (e.g. 09:30)",
      },
      default: [],
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [1000, "Bio cannot exceed 1000 characters"],
      default: "",
    },
    isAvailable: {
      type: Boolean,
      default: true,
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

doctorSchema.index({ department: 1 });

module.exports = mongoose.model("Doctor", doctorSchema);
module.exports.DAYS_OF_WEEK = DAYS_OF_WEEK;
module.exports.TIME_SLOT_REGEX = TIME_SLOT_REGEX;
