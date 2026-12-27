const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const Doctor = require("../models/Doctor");
const { AppError } = require("../middleware/errorMiddleware");

const {
  APPOINTMENT_STATUSES,
  ACTIVE_SLOT_STATUSES,
  TIME_SLOT_REGEX,
} = Appointment;

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/**
 * Parse a date string (preferring YYYY-MM-DD) into UTC midnight so dates are
 * normalized consistently across queries and unique indexes.
 */
const parseNormalizedDate = (dateInput) => {
  if (!dateInput || typeof dateInput !== "string") {
    return null;
  }

  const trimmed = dateInput.trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const utcDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

    if (
      utcDate.getUTCFullYear() !== year ||
      utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day
    ) {
      return null;
    }
    return utcDate;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 0, 0, 0, 0)
  );
};

const isPastDateOrTime = (normalizedDate, timeSlot) => {
  const now = new Date();
  const todayMidnightUTC = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  );

  if (normalizedDate.getTime() < todayMidnightUTC.getTime()) {
    return "Appointment date cannot be in the past";
  }

  if (normalizedDate.getTime() === todayMidnightUTC.getTime()) {
    const [hours, minutes] = timeSlot.split(":").map(Number);
    const slotMinutes = hours * 60 + minutes;
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    if (slotMinutes <= nowMinutes) {
      return "Appointment time slot cannot be in the past";
    }
  }

  return null;
};

const populateAppointmentQuery = (query) =>
  query
    .populate("patient", "name email phone")
    .populate({
      path: "doctor",
      select: "specialization qualification consultationFee department user",
      populate: [
        { path: "user", select: "name email phone" },
        { path: "department", select: "name location" },
      ],
    })
    .populate("department", "name location")
    .populate("cancelledBy", "name role");

// @desc    Book a new appointment (PATIENT only)
// @route   POST /api/appointments
// @access  Private (PATIENT)
const bookAppointment = async (req, res, next) => {
  try {
    const { doctor: doctorId, appointmentDate, timeSlot, reason, notes } = req.body;

    if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
      return next(new AppError("A valid doctor ID is required", 400));
    }

    const normalizedDate = parseNormalizedDate(appointmentDate);
    if (!normalizedDate) {
      return next(
        new AppError("Please provide a valid appointmentDate (e.g. YYYY-MM-DD)", 400)
      );
    }

    if (!timeSlot || typeof timeSlot !== "string" || !TIME_SLOT_REGEX.test(timeSlot.trim())) {
      return next(
        new AppError("timeSlot is required in 24-hour HH:MM format (e.g. 10:30)", 400)
      );
    }
    const cleanTimeSlot = timeSlot.trim();

    if (!reason || typeof reason !== "string" || reason.trim().length < 3) {
      return next(new AppError("Appointment reason is required (at least 3 characters)", 400));
    }

    const pastError = isPastDateOrTime(normalizedDate, cleanTimeSlot);
    if (pastError) {
      return next(new AppError(pastError, 400));
    }

    const doctor = await Doctor.findById(doctorId)
      .populate("user", "isActive")
      .populate("department", "isActive");

    if (!doctor) {
      return next(new AppError("Doctor not found", 404));
    }

    if (!doctor.isAvailable || !doctor.user || !doctor.user.isActive) {
      return next(new AppError("Selected doctor is currently unavailable for appointments", 400));
    }

    if (!doctor.department || !doctor.department.isActive) {
      return next(new AppError("Selected doctor's department is currently inactive", 400));
    }

    if (Array.isArray(doctor.availableDays) && doctor.availableDays.length > 0) {
      const requestedDay = DAY_NAMES[normalizedDate.getUTCDay()];
      if (!doctor.availableDays.includes(requestedDay)) {
        return next(
          new AppError(
            `Doctor is not available on ${requestedDay}. Available days: ${doctor.availableDays.join(", ")}`,
            400
          )
        );
      }
    }

    if (Array.isArray(doctor.availableSlots) && doctor.availableSlots.length > 0) {
      if (!doctor.availableSlots.includes(cleanTimeSlot)) {
        return next(
          new AppError(
            `Time slot ${cleanTimeSlot} is not offered by this doctor. Available slots: ${doctor.availableSlots.join(", ")}`,
            400
          )
        );
      }
    }

    const doctorSlotConflict = await Appointment.findOne({
      doctor: doctor._id,
      appointmentDate: normalizedDate,
      timeSlot: cleanTimeSlot,
      status: { $in: ACTIVE_SLOT_STATUSES },
    });

    if (doctorSlotConflict) {
      return next(
        new AppError(
          "This doctor already has an appointment booked for the selected date and time slot",
          409
        )
      );
    }

    const patientSlotConflict = await Appointment.findOne({
      patient: req.user._id,
      appointmentDate: normalizedDate,
      timeSlot: cleanTimeSlot,
      status: { $in: ACTIVE_SLOT_STATUSES },
    });

    if (patientSlotConflict) {
      return next(
        new AppError("You already have an appointment booked at this date and time slot", 409)
      );
    }

    // Security: Always derive patient from req.user._id and force initial status to PENDING
    const appointment = await Appointment.create({
      patient: req.user._id,
      doctor: doctor._id,
      department: doctor.department._id,
      appointmentDate: normalizedDate,
      timeSlot: cleanTimeSlot,
      reason: reason.trim(),
      notes: typeof notes === "string" ? notes.trim() : "",
      status: "PENDING",
    });

    const populatedAppointment = await populateAppointmentQuery(
      Appointment.findById(appointment._id)
    );

    res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: populatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get appointments scoped by authenticated user's role
// @route   GET /api/appointments
// @access  Private (PATIENT, DOCTOR, ADMIN)
const getAppointments = async (req, res, next) => {
  try {
    const { status, doctor, patient, department, date } = req.query;
    const filter = {};

    if (req.user.role === "PATIENT") {
      filter.patient = req.user._id;
    } else if (req.user.role === "DOCTOR") {
      const doctorProfile = await Doctor.findOne({ user: req.user._id });
      if (!doctorProfile) {
        return next(new AppError("Doctor profile not found for this account", 404));
      }
      filter.doctor = doctorProfile._id;
    } else if (req.user.role === "ADMIN") {
      if (doctor) {
        if (!mongoose.isValidObjectId(doctor)) {
          return next(new AppError("Invalid doctor ID filter", 400));
        }
        filter.doctor = doctor;
      }
      if (patient) {
        if (!mongoose.isValidObjectId(patient)) {
          return next(new AppError("Invalid patient ID filter", 400));
        }
        filter.patient = patient;
      }
      if (department) {
        if (!mongoose.isValidObjectId(department)) {
          return next(new AppError("Invalid department ID filter", 400));
        }
        filter.department = department;
      }
    }

    if (status) {
      const normalizedStatus = String(status).trim().toUpperCase();
      if (!APPOINTMENT_STATUSES.includes(normalizedStatus)) {
        return next(
          new AppError(
            `Invalid status filter. Must be one of: ${APPOINTMENT_STATUSES.join(", ")}`,
            400
          )
        );
      }
      filter.status = normalizedStatus;
    }

    if (date) {
      const normalizedDate = parseNormalizedDate(date);
      if (!normalizedDate) {
        return next(new AppError("Invalid date filter. Use YYYY-MM-DD format", 400));
      }
      filter.appointmentDate = normalizedDate;
    }

    const appointments = await populateAppointmentQuery(
      Appointment.find(filter).sort({ appointmentDate: 1, timeSlot: 1 })
    );

    res.status(200).json({
      success: true,
      count: appointments.length,
      data: appointments,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single appointment by ID (role & ownership checked)
// @route   GET /api/appointments/:id
// @access  Private (PATIENT, DOCTOR, ADMIN)
const getAppointmentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid appointment ID", 400));
    }

    const appointment = await populateAppointmentQuery(Appointment.findById(id));
    if (!appointment) {
      return next(new AppError("Appointment not found", 404));
    }

    if (req.user.role === "PATIENT") {
      if (!appointment.patient || !appointment.patient._id.equals(req.user._id)) {
        return next(new AppError("Access denied. You can only view your own appointments.", 403));
      }
    } else if (req.user.role === "DOCTOR") {
      const doctorProfile = await Doctor.findOne({ user: req.user._id });
      if (
        !doctorProfile ||
        !appointment.doctor ||
        !appointment.doctor._id.equals(doctorProfile._id)
      ) {
        return next(
          new AppError("Access denied. You can only view appointments assigned to you.", 403)
        );
      }
    }

    res.status(200).json({
      success: true,
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel an appointment (PATIENT for own, or ADMIN for any)
// @route   PATCH /api/appointments/:id/cancel
// @access  Private (PATIENT, ADMIN)
const cancelAppointment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid appointment ID", 400));
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return next(new AppError("Appointment not found", 404));
    }

    if (req.user.role === "PATIENT" && !appointment.patient.equals(req.user._id)) {
      return next(
        new AppError("Access denied. You can only cancel your own appointments.", 403)
      );
    }

    if (appointment.status === "CANCELLED") {
      return next(new AppError("Appointment is already cancelled", 400));
    }

    if (appointment.status === "COMPLETED") {
      return next(new AppError("Completed appointments cannot be cancelled", 400));
    }

    appointment.status = "CANCELLED";
    appointment.cancelledBy = req.user._id;
    appointment.cancellationReason =
      typeof req.body?.cancellationReason === "string"
        ? req.body.cancellationReason.trim()
        : "";

    await appointment.save();

    const updatedAppointment = await populateAppointmentQuery(
      Appointment.findById(appointment._id)
    );

    res.status(200).json({
      success: true,
      message: "Appointment cancelled successfully",
      data: updatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update appointment status (assigned DOCTOR or ADMIN)
// @route   PATCH /api/appointments/:id/status
// @access  Private (DOCTOR, ADMIN)
const updateAppointmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes, cancellationReason } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid appointment ID", 400));
    }

    if (!status || typeof status !== "string") {
      return next(new AppError("New status is required", 400));
    }

    const nextStatus = status.trim().toUpperCase();
    if (!APPOINTMENT_STATUSES.includes(nextStatus)) {
      return next(
        new AppError(`Status must be one of: ${APPOINTMENT_STATUSES.join(", ")}`, 400)
      );
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return next(new AppError("Appointment not found", 404));
    }

    if (req.user.role === "DOCTOR") {
      const doctorProfile = await Doctor.findOne({ user: req.user._id });
      if (!doctorProfile || !appointment.doctor.equals(doctorProfile._id)) {
        return next(
          new AppError("Access denied. You can only update your own assigned appointments.", 403)
        );
      }
    }

    const allowedTransitions = {
      PENDING: ["CONFIRMED", "COMPLETED", "CANCELLED"],
      CONFIRMED: ["COMPLETED", "CANCELLED"],
      COMPLETED: [],
      CANCELLED: [],
    };

    const validNextStatuses = allowedTransitions[appointment.status] || [];
    if (!validNextStatuses.includes(nextStatus)) {
      return next(
        new AppError(
          `Cannot change appointment status from ${appointment.status} to ${nextStatus}`,
          400
        )
      );
    }

    appointment.status = nextStatus;

    if (typeof notes === "string") {
      appointment.notes = notes.trim();
    }

    if (nextStatus === "CANCELLED") {
      appointment.cancelledBy = req.user._id;
      if (typeof cancellationReason === "string") {
        appointment.cancellationReason = cancellationReason.trim();
      }
    }

    await appointment.save();

    const updatedAppointment = await populateAppointmentQuery(
      Appointment.findById(appointment._id)
    );

    res.status(200).json({
      success: true,
      message: "Appointment status updated successfully",
      data: updatedAppointment,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  bookAppointment,
  getAppointments,
  getAppointmentById,
  cancelAppointment,
  updateAppointmentStatus,
};
