const mongoose = require("mongoose");
const User = require("../models/User");
const Doctor = require("../models/Doctor");
const Department = require("../models/Department");
const Appointment = require("../models/Appointment");
const { AppError } = require("../middleware/errorMiddleware");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const populateDoctorQuery = (query) =>
  query
    .populate("user", "name email phone role isActive")
    .populate("department", "name description location isActive");

// @desc    Create a new doctor account and profile
// @route   POST /api/doctors
// @access  Private (ADMIN)
const createDoctor = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name,
      email,
      password,
      phone,
      department,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      availableDays,
      availableSlots,
      bio,
      isAvailable,
    } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return next(new AppError("Doctor name is required", 400));
    }
    if (!email || typeof email !== "string" || !email.trim()) {
      return next(new AppError("Doctor email is required", 400));
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return next(new AppError("Password is required and must be at least 6 characters", 400));
    }
    if (!department || !mongoose.isValidObjectId(department)) {
      return next(new AppError("A valid department ID is required", 400));
    }
    if (!specialization || typeof specialization !== "string" || !specialization.trim()) {
      return next(new AppError("Specialization is required", 400));
    }

    const departmentDoc = await Department.findById(department);
    if (!departmentDoc) {
      return next(new AppError("Department not found", 404));
    }
    if (!departmentDoc.isActive) {
      return next(new AppError("Cannot assign doctor to an inactive department", 400));
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(new AppError("An account with this email already exists", 409));
    }

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      phone: typeof phone === "string" ? phone.trim() : "",
      role: "DOCTOR",
    });

    const doctor = await Doctor.create({
      user: createdUser._id,
      department: departmentDoc._id,
      specialization: specialization.trim(),
      qualification: typeof qualification === "string" ? qualification.trim() : "",
      experienceYears: experienceYears !== undefined ? experienceYears : 0,
      consultationFee: consultationFee !== undefined ? consultationFee : 0,
      availableDays: Array.isArray(availableDays) ? availableDays : [],
      availableSlots: Array.isArray(availableSlots) ? availableSlots : [],
      bio: typeof bio === "string" ? bio.trim() : "",
      isAvailable: typeof isAvailable === "boolean" ? isAvailable : true,
    });

    const populatedDoctor = await populateDoctorQuery(Doctor.findById(doctor._id));

    res.status(201).json({
      success: true,
      message: "Doctor account created successfully",
      data: populatedDoctor,
    });
  } catch (error) {
    // Roll back user creation if doctor profile creation failed
    if (createdUser) {
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }
    next(error);
  }
};

// @desc    Get all doctors with optional filters
// @route   GET /api/doctors
// @access  Public
const getAllDoctors = async (req, res, next) => {
  try {
    const { department, specialization, isAvailable, search } = req.query;
    const filter = {};

    if (department) {
      if (!mongoose.isValidObjectId(department)) {
        return next(new AppError("Invalid department ID filter", 400));
      }
      filter.department = department;
    }

    if (specialization && typeof specialization === "string" && specialization.trim()) {
      filter.specialization = new RegExp(escapeRegex(specialization.trim()), "i");
    }

    if (isAvailable === "true") {
      filter.isAvailable = true;
    } else if (isAvailable === "false") {
      filter.isAvailable = false;
    }

    let doctors = await populateDoctorQuery(Doctor.find(filter).sort({ createdAt: -1 }));

    if (search && typeof search === "string" && search.trim()) {
      const searchRegex = new RegExp(escapeRegex(search.trim()), "i");
      doctors = doctors.filter(
        (doc) =>
          searchRegex.test(doc.specialization) ||
          (doc.user && searchRegex.test(doc.user.name)) ||
          (doc.department && searchRegex.test(doc.department.name))
      );
    }

    res.status(200).json({
      success: true,
      count: doctors.length,
      data: doctors,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get logged-in doctor's own profile
// @route   GET /api/doctors/me
// @access  Private (DOCTOR)
const getMyDoctorProfile = async (req, res, next) => {
  try {
    const doctor = await populateDoctorQuery(Doctor.findOne({ user: req.user._id }));

    if (!doctor) {
      return next(new AppError("Doctor profile not found for this account", 404));
    }

    res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update logged-in doctor's permitted profile & availability fields
// @route   PUT /api/doctors/me
// @access  Private (DOCTOR)
const updateMyDoctorProfile = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(new AppError("Doctor profile not found for this account", 404));
    }

    const {
      name,
      phone,
      qualification,
      experienceYears,
      consultationFee,
      availableDays,
      availableSlots,
      bio,
      isAvailable,
    } = req.body;

    if (qualification !== undefined) {
      doctor.qualification = typeof qualification === "string" ? qualification.trim() : "";
    }
    if (experienceYears !== undefined) {
      doctor.experienceYears = experienceYears;
    }
    if (consultationFee !== undefined) {
      doctor.consultationFee = consultationFee;
    }
    if (availableDays !== undefined) {
      doctor.availableDays = availableDays;
    }
    if (availableSlots !== undefined) {
      doctor.availableSlots = availableSlots;
    }
    if (bio !== undefined) {
      doctor.bio = typeof bio === "string" ? bio.trim() : "";
    }
    if (isAvailable !== undefined) {
      if (typeof isAvailable !== "boolean") {
        return next(new AppError("isAvailable must be a boolean", 400));
      }
      doctor.isAvailable = isAvailable;
    }

    await doctor.save();

    if (name !== undefined || phone !== undefined) {
      const linkedUser = await User.findById(req.user._id);
      if (linkedUser) {
        if (name !== undefined) {
          if (typeof name !== "string" || name.trim().length < 2) {
            return next(new AppError("Name must be at least 2 characters", 400));
          }
          linkedUser.name = name.trim();
        }
        if (phone !== undefined) {
          if (typeof phone !== "string") {
            return next(new AppError("Phone must be a string", 400));
          }
          linkedUser.phone = phone.trim();
        }
        await linkedUser.save();
      }
    }

    const updatedDoctor = await populateDoctorQuery(Doctor.findById(doctor._id));

    res.status(200).json({
      success: true,
      message: "Doctor profile updated successfully",
      data: updatedDoctor,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single doctor by ID
// @route   GET /api/doctors/:id
// @access  Public
const getDoctorById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid doctor ID", 400));
    }

    const doctor = await populateDoctorQuery(Doctor.findById(id));
    if (!doctor) {
      return next(new AppError("Doctor not found", 404));
    }

    res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a doctor profile (and basic linked user fields)
// @route   PUT /api/doctors/:id
// @access  Private (ADMIN)
const updateDoctor = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid doctor ID", 400));
    }

    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return next(new AppError("Doctor not found", 404));
    }

    const {
      name,
      phone,
      isActive,
      department,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      availableDays,
      availableSlots,
      bio,
      isAvailable,
    } = req.body;

    if (department !== undefined) {
      if (!mongoose.isValidObjectId(department)) {
        return next(new AppError("Invalid department ID", 400));
      }
      const departmentDoc = await Department.findById(department);
      if (!departmentDoc) {
        return next(new AppError("Department not found", 404));
      }
      if (!departmentDoc.isActive) {
        return next(new AppError("Cannot assign doctor to an inactive department", 400));
      }
      doctor.department = departmentDoc._id;
    }

    if (specialization !== undefined) {
      if (typeof specialization !== "string" || !specialization.trim()) {
        return next(new AppError("Specialization cannot be empty", 400));
      }
      doctor.specialization = specialization.trim();
    }

    if (qualification !== undefined) {
      doctor.qualification = typeof qualification === "string" ? qualification.trim() : "";
    }
    if (experienceYears !== undefined) {
      doctor.experienceYears = experienceYears;
    }
    if (consultationFee !== undefined) {
      doctor.consultationFee = consultationFee;
    }
    if (availableDays !== undefined) {
      doctor.availableDays = availableDays;
    }
    if (availableSlots !== undefined) {
      doctor.availableSlots = availableSlots;
    }
    if (bio !== undefined) {
      doctor.bio = typeof bio === "string" ? bio.trim() : "";
    }
    if (isAvailable !== undefined) {
      if (typeof isAvailable !== "boolean") {
        return next(new AppError("isAvailable must be a boolean", 400));
      }
      doctor.isAvailable = isAvailable;
    }

    await doctor.save();

    if (name !== undefined || phone !== undefined || isActive !== undefined) {
      const linkedUser = await User.findById(doctor.user);
      if (linkedUser) {
        if (name !== undefined) {
          if (typeof name !== "string" || !name.trim()) {
            return next(new AppError("Doctor name cannot be empty", 400));
          }
          linkedUser.name = name.trim();
        }
        if (phone !== undefined) {
          linkedUser.phone = typeof phone === "string" ? phone.trim() : "";
        }
        if (isActive !== undefined) {
          if (typeof isActive !== "boolean") {
            return next(new AppError("isActive must be a boolean", 400));
          }
          linkedUser.isActive = isActive;
        }
        await linkedUser.save();
      }
    }

    const updatedDoctor = await populateDoctorQuery(Doctor.findById(doctor._id));

    res.status(200).json({
      success: true,
      message: "Doctor updated successfully",
      data: updatedDoctor,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a doctor profile and linked doctor user account
// @route   DELETE /api/doctors/:id
// @access  Private (ADMIN)
const deleteDoctor = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid doctor ID", 400));
    }

    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return next(new AppError("Doctor not found", 404));
    }

    const activeAppointmentsExist = await Appointment.exists({
      doctor: id,
      status: { $in: ["PENDING", "CONFIRMED"] },
    });

    if (activeAppointmentsExist) {
      return next(
        new AppError(
          "Cannot delete doctor with pending or confirmed appointments. Cancel or complete them first.",
          409
        )
      );
    }

    const userId = doctor.user;
    await doctor.deleteOne();
    await User.findOneAndDelete({ _id: userId, role: "DOCTOR" });

    res.status(200).json({
      success: true,
      message: "Doctor deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDoctor,
  getAllDoctors,
  getMyDoctorProfile,
  updateMyDoctorProfile,
  getDoctorById,
  updateDoctor,
  deleteDoctor,
};
