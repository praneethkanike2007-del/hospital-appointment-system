const express = require("express");
const {
  createDoctor,
  getAllDoctors,
  getMyDoctorProfile,
  updateMyDoctorProfile,
  getDoctorById,
  updateDoctor,
  deleteDoctor,
} = require("../controllers/doctorController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.get("/", getAllDoctors);
router.get("/me", protect, authorizeRoles("DOCTOR"), getMyDoctorProfile);
router.put("/me", protect, authorizeRoles("DOCTOR"), updateMyDoctorProfile);
router.get("/:id", getDoctorById);

router.post("/", protect, authorizeRoles("ADMIN"), createDoctor);
router.put("/:id", protect, authorizeRoles("ADMIN"), updateDoctor);
router.delete("/:id", protect, authorizeRoles("ADMIN"), deleteDoctor);

module.exports = router;
