const mongoose = require("mongoose");
const Department = require("../models/Department");
const Doctor = require("../models/Doctor");
const { AppError } = require("../middleware/errorMiddleware");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// @desc    Create a new department
// @route   POST /api/departments
// @access  Private (ADMIN)
const createDepartment = async (req, res, next) => {
  try {
    const { name, description, location, isActive } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return next(new AppError("Department name is required", 400));
    }

    const trimmedName = name.trim();
    const existingDepartment = await Department.findOne({
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, "i"),
    });

    if (existingDepartment) {
      return next(new AppError("A department with this name already exists", 409));
    }

    const department = await Department.create({
      name: trimmedName,
      description: typeof description === "string" ? description.trim() : "",
      location: typeof location === "string" ? location.trim() : "",
      isActive: typeof isActive === "boolean" ? isActive : true,
    });

    res.status(201).json({
      success: true,
      message: "Department created successfully",
      data: department,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all departments
// @route   GET /api/departments
// @access  Public
const getAllDepartments = async (req, res, next) => {
  try {
    const { isActive, search } = req.query;
    const filter = {};

    if (isActive === "true") {
      filter.isActive = true;
    } else if (isActive === "false") {
      filter.isActive = false;
    }

    if (search && typeof search === "string" && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ name: regex }, { description: regex }];
    }

    const departments = await Department.find(filter).sort({ name: 1 });

    res.status(200).json({
      success: true,
      count: departments.length,
      data: departments,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single department by ID
// @route   GET /api/departments/:id
// @access  Public
const getDepartmentById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid department ID", 400));
    }

    const department = await Department.findById(id);
    if (!department) {
      return next(new AppError("Department not found", 404));
    }

    const doctors = await Doctor.find({ department: id })
      .populate("user", "name email phone isActive")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: {
        department,
        doctors,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a department
// @route   PUT /api/departments/:id
// @access  Private (ADMIN)
const updateDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid department ID", 400));
    }

    const department = await Department.findById(id);
    if (!department) {
      return next(new AppError("Department not found", 404));
    }

    const { name, description, location, isActive } = req.body;

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return next(new AppError("Department name cannot be empty", 400));
      }

      const trimmedName = name.trim();
      const duplicate = await Department.findOne({
        _id: { $ne: id },
        name: new RegExp(`^${escapeRegex(trimmedName)}$`, "i"),
      });

      if (duplicate) {
        return next(new AppError("Another department with this name already exists", 409));
      }

      department.name = trimmedName;
    }

    if (description !== undefined) {
      department.description = typeof description === "string" ? description.trim() : "";
    }

    if (location !== undefined) {
      department.location = typeof location === "string" ? location.trim() : "";
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return next(new AppError("isActive must be a boolean", 400));
      }
      department.isActive = isActive;
    }

    await department.save();

    res.status(200).json({
      success: true,
      message: "Department updated successfully",
      data: department,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a department
// @route   DELETE /api/departments/:id
// @access  Private (ADMIN)
const deleteDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return next(new AppError("Invalid department ID", 400));
    }

    const department = await Department.findById(id);
    if (!department) {
      return next(new AppError("Department not found", 404));
    }

    const assignedDoctorExists = await Doctor.exists({ department: id });
    if (assignedDoctorExists) {
      return next(
        new AppError(
          "Cannot delete department while doctors are assigned to it. Reassign or remove doctors first.",
          409
        )
      );
    }

    await department.deleteOne();

    res.status(200).json({
      success: true,
      message: "Department deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDepartment,
  getAllDepartments,
  getDepartmentById,
  updateDepartment,
  deleteDepartment,
};
