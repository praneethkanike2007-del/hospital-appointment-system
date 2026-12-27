const express = require("express");
const {
  bookAppointment,
  getAppointments,
  getAppointmentById,
  cancelAppointment,
  updateAppointmentStatus,
} = require("../controllers/appointmentController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(protect);

router.post("/", authorizeRoles("PATIENT"), bookAppointment);
router.get("/", authorizeRoles("PATIENT", "DOCTOR", "ADMIN"), getAppointments);
router.get("/:id", authorizeRoles("PATIENT", "DOCTOR", "ADMIN"), getAppointmentById);
router.patch("/:id/cancel", authorizeRoles("PATIENT", "ADMIN"), cancelAppointment);
router.patch("/:id/status", authorizeRoles("DOCTOR", "ADMIN"), updateAppointmentStatus);

module.exports = router;
