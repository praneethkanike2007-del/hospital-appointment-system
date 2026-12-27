const mongoose = require("mongoose");
const User = require("../models/User");
const Appointment = require("../models/Appointment");
const { AppError } = require("../middleware/errorMiddleware");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// @desc    Get all patients with optional search and active filter
// @route   GET /api/patients
// @access  Private (ADMIN)
const getAllPatients = async (req, res, next) => {
  try {
    const { search, isActive } = req.query;
    const filter = { role: "PATIENT" };

    if (isActive === "true") {
      filter.isActive = true;
    } else if (isActive === "false") {
      filter.isActive = false;
    }

    if (search && typeof search === "string" && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const patients = await User.find(filter).sort({ createdAt: -1 });

    const patientIds = patients.map((p) => p._id);
    const counts = await Appointment.aggregate([
      { $match: { patient: { $in: patientIds } } },
      { $group: { _id: "$patient", count: { $sum: 1 } } },
    ]);

    const countMap = new Map(counts.map((item) => [String(item._id), item.count]));
    const data = patients.map((patient) => ({
      ...patient.toJSON(),
      appointmentCount: countMap.get(String(patient._id)) || 0,
    }));

    res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single patient by ID along with appointment history
// @route   GET /api/patients/:id
// @access  Private (ADMIN)
const getPatientById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid patient ID", 400));
    }

    const patient = await User.findOne({ _id: id, role: "PATIENT" });
    if (!patient) {
      return next(new AppError("Patient not found", 404));
    }

    const appointments = await Appointment.find({ patient: id })
      .populate({
        path: "doctor",
        select: "specialization department user",
        populate: [
          { path: "user", select: "name email" },
          { path: "department", select: "name" },
        ],
      })
      .populate("department", "name")
      .sort({ appointmentDate: -1, timeSlot: -1 });

    res.status(200).json({
      success: true,
      data: {
        patient: patient.toJSON(),
        appointments,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new patient account (ADMIN only, always assigns PATIENT role)
// @route   POST /api/patients
// @access  Private (ADMIN)
const createPatient = async (req, res, next) => {
  try {
    const { name, email, password, phone, isActive } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return next(new AppError("Patient name is required", 400));
    }
    if (!email || typeof email !== "string" || !email.trim()) {
      return next(new AppError("Patient email is required", 400));
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return next(
        new AppError("Password is required and must be at least 6 characters", 400)
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(new AppError("An account with this email already exists", 409));
    }

    // Security: Always force role to PATIENT regardless of request payload
    const patient = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      phone: typeof phone === "string" ? phone.trim() : "",
      isActive: typeof isActive === "boolean" ? isActive : true,
      role: "PATIENT",
    });

    res.status(201).json({
      success: true,
      message: "Patient created successfully",
      data: patient.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update patient details or deactivate/reactivate via isActive
// @route   PUT /api/patients/:id
// @access  Private (ADMIN)
const updatePatient = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid patient ID", 400));
    }

    const patient = await User.findOne({ _id: id, role: "PATIENT" });
    if (!patient) {
      return next(new AppError("Patient not found", 404));
    }

    const { name, email, phone, isActive } = req.body;

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2) {
        return next(new AppError("Name must be at least 2 characters", 400));
      }
      patient.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string" || !email.trim()) {
        return next(new AppError("Email cannot be empty", 400));
      }
      const normalizedEmail = email.trim().toLowerCase();
      const duplicate = await User.findOne({
        _id: { $ne: id },
        email: normalizedEmail,
      });
      if (duplicate) {
        return next(new AppError("Another account with this email already exists", 409));
      }
      patient.email = normalizedEmail;
    }

    if (phone !== undefined) {
      if (typeof phone !== "string") {
        return next(new AppError("Phone must be a string", 400));
      }
      patient.phone = phone.trim();
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return next(new AppError("isActive must be a boolean", 400));
      }
      patient.isActive = isActive;
    }

    await patient.save();

    res.status(200).json({
      success: true,
      message: "Patient updated successfully",
      data: patient.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Safely delete a patient only if they have no appointment history
// @route   DELETE /api/patients/:id
// @access  Private (ADMIN)
const deletePatient = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid patient ID", 400));
    }

    const patient = await User.findOne({ _id: id, role: "PATIENT" });
    if (!patient) {
      return next(new AppError("Patient not found", 404));
    }

    const hasAppointmentHistory = await Appointment.exists({ patient: id });
    if (hasAppointmentHistory) {
      return next(
        new AppError(
          "Cannot delete patient with existing appointment history. Deactivate the patient account instead.",
          409
        )
      );
    }

    await patient.deleteOne();

    res.status(200).json({
      success: true,
      message: "Patient deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllPatients,
  getPatientById,
  createPatient,
  updatePatient,
  deletePatient,
};
