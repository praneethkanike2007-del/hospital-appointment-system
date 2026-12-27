const express = require("express");
const {
  createDepartment,
  getAllDepartments,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
} = require("../controllers/departmentController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.get("/", getAllDepartments);
router.get("/:id", getDepartmentById);

router.post("/", protect, authorizeRoles("ADMIN"), createDepartment);
router.put("/:id", protect, authorizeRoles("ADMIN"), updateDepartment);
router.delete("/:id", protect, authorizeRoles("ADMIN"), deleteDepartment);

module.exports = router;
