import React, { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { AlertBanner } from "../components/AlertBanner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, departmentApi, doctorApi } from "../services/api";
import type { Department, Doctor } from "../types";
import { formatTimestamp } from "../utils/date";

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

export const AdminDoctorsPage: React.FC = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<"" | "true" | "false">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [qualification, setQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState("0");
  const [consultationFee, setConsultationFee] = useState("0");
  const [availableDays, setAvailableDays] = useState<string[]>([]);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [newSlot, setNewSlot] = useState("");
  const [bio, setBio] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formErrorDetails, setFormErrorDetails] = useState<string[] | undefined>(undefined);

  // Details modal
  const [detailDoctor, setDetailDoctor] = useState<Doctor | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Confirm dialog for Activate/Deactivate or Delete
  const [confirmAction, setConfirmAction] = useState<{
    type: "toggleActive" | "delete";
    doctor: Doctor;
  } | null>(null);
  const [processingAction, setProcessingAction] = useState(false);

  useEffect(() => {
    let active = true;
    const loadDepts = async () => {
      try {
        const res = await departmentApi.getAll();
        if (active) setDepartments(res.data);
      } catch {
        // Error surfaced when loading doctors
      }
    };
    void loadDepts();
    return () => {
      active = false;
    };
  }, []);

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await doctorApi.getAll({
        department: departmentFilter || undefined,
        isAvailable: availabilityFilter === "" ? undefined : availabilityFilter === "true",
        search: appliedSearch || undefined,
      });
      setDoctors(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load doctors.");
    } finally {
      setLoading(false);
    }
  }, [departmentFilter, availabilityFilter, appliedSearch]);

  useEffect(() => {
    void loadDoctors();
  }, [loadDoctors]);

  const activeDepartments = departments.filter((d) => d.isActive);

  const openCreateModal = () => {
    setEditingDoctor(null);
    setName("");
    setEmail("");
    setPassword("");
    setPhone("");
    setDepartment(activeDepartments[0]?._id || "");
    setSpecialization("");
    setQualification("");
    setExperienceYears("0");
    setConsultationFee("0");
    setAvailableDays(["Monday", "Wednesday", "Friday"]);
    setAvailableSlots(["09:00", "10:00", "11:00", "14:00"]);
    setNewSlot("");
    setBio("");
    setIsAvailable(true);
    setIsActive(true);
    setFormError("");
    setFormErrorDetails(undefined);
    setFormOpen(true);
  };

  const openEditModal = (doc: Doctor) => {
    setEditingDoctor(doc);
    setName(doc.user?.name || "");
    setEmail(doc.user?.email || "");
    setPassword("");
    setPhone(doc.user?.phone || "");
    setDepartment(doc.department?._id || "");
    setSpecialization(doc.specialization || "");
    setQualification(doc.qualification || "");
    setExperienceYears(String(doc.experienceYears ?? 0));
    setConsultationFee(String(doc.consultationFee ?? 0));
    setAvailableDays(Array.isArray(doc.availableDays) ? doc.availableDays : []);
    setAvailableSlots(Array.isArray(doc.availableSlots) ? doc.availableSlots : []);
    setNewSlot("");
    setBio(doc.bio || "");
    setIsAvailable(Boolean(doc.isAvailable));
    setIsActive(doc.user?.isActive !== false);
    setFormError("");
    setFormErrorDetails(undefined);
    setFormOpen(true);
  };

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day]
    );
  };

  const handleAddSlot = () => {
    setFormError("");
    const trimmed = newSlot.trim();
    if (!TIME_SLOT_REGEX.test(trimmed)) {
      setFormError("Time slot must be in 24-hour HH:MM format (e.g. 09:30).");
      return;
    }
    if (availableSlots.includes(trimmed)) {
      setFormError(`Time slot ${trimmed} is already added.`);
      return;
    }
    setAvailableSlots((prev) => [...prev, trimmed].sort());
    setNewSlot("");
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormErrorDetails(undefined);
    setError("");
    setSuccess("");

    if (name.trim().length < 2) {
      setFormError("Doctor name must be at least 2 characters.");
      return;
    }
    if (!editingDoctor) {
      if (!email.trim()) {
        setFormError("Doctor email is required.");
        return;
      }
      if (password.length < 6) {
        setFormError("Password must be at least 6 characters.");
        return;
      }
    }
    if (!department) {
      setFormError("Please select an active department.");
      return;
    }
    if (specialization.trim().length < 2) {
      setFormError("Specialization must be at least 2 characters.");
      return;
    }

    const expNum = Number(experienceYears);
    const feeNum = Number(consultationFee);
    if (Number.isNaN(expNum) || expNum < 0 || expNum > 70) {
      setFormError("Experience years must be between 0 and 70.");
      return;
    }
    if (Number.isNaN(feeNum) || feeNum < 0) {
      setFormError("Consultation fee cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      if (editingDoctor) {
        await doctorApi.update(editingDoctor._id, {
          name: name.trim(),
          phone: phone.trim(),
          isActive,
          department,
          specialization: specialization.trim(),
          qualification: qualification.trim(),
          experienceYears: expNum,
          consultationFee: feeNum,
          availableDays,
          availableSlots,
          bio: bio.trim(),
          isAvailable,
        });
        setSuccess(`Doctor "${name.trim()}" updated successfully.`);
      } else {
        await doctorApi.create({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          department,
          specialization: specialization.trim(),
          qualification: qualification.trim(),
          experienceYears: expNum,
          consultationFee: feeNum,
          availableDays,
          availableSlots,
          bio: bio.trim(),
          isAvailable,
        });
        setSuccess(`Doctor account "${name.trim()}" created successfully.`);
      }
      setFormOpen(false);
      await loadDoctors();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFormErrorDetails(err.errors);
      } else {
        setFormError("Unable to save doctor account.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleViewDetails = async (doctorId: string) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailDoctor(null);
    setError("");
    try {
      const res = await doctorApi.getById(doctorId);
      setDetailDoctor(res.data);
    } catch (err) {
      setDetailOpen(false);
      setError(err instanceof ApiError ? err.message : "Unable to load doctor details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setProcessingAction(true);
    setError("");
    setSuccess("");

    const { type, doctor } = confirmAction;
    try {
      if (type === "toggleActive") {
        const nextActive = !(doctor.user?.isActive !== false);
        await doctorApi.update(doctor._id, { isActive: nextActive });
        setSuccess(
          `Doctor "${doctor.user?.name || "Doctor"}" has been ${
            nextActive ? "activated" : "deactivated"
          }.`
        );
      } else {
        await doctorApi.remove(doctor._id);
        setSuccess(`Doctor "${doctor.user?.name || "Doctor"}" deleted successfully.`);
      }
      setConfirmAction(null);
      await loadDoctors();
    } catch (err) {
      setConfirmAction(null);
      setError(err instanceof ApiError ? err.message : "Operation failed.");
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <AdminLayout
      title="Doctor Management"
      subtitle="Create doctor accounts, update profiles, toggle account status, or safely remove doctors."
      actions={
        <button
          type="button"
          className="btn btn-primary"
          onClick={openCreateModal}
          disabled={activeDepartments.length === 0}
          title={
            activeDepartments.length === 0
              ? "Create an active department first"
              : "Create a new doctor account"
          }
        >
          + Add Doctor
        </button>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      {activeDepartments.length === 0 && (
        <AlertBanner
          type="info"
          message="Create at least one active department before adding new doctors."
        />
      )}

      <div className="card filter-bar">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchInput.trim());
          }}
          className="filter-form"
        >
          <div className="form-field filter-grow">
            <label htmlFor="admin-doc-search">Search Doctors</label>
            <input
              id="admin-doc-search"
              type="text"
              placeholder="Search by doctor name, specialization, or department..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="form-field filter-select">
            <label htmlFor="admin-doc-dept">Department</label>
            <select
              id="admin-doc-dept"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              <option value="">All Departments</option>
              {departments.map((dept) => (
                <option key={dept._id} value={dept._id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field filter-select">
            <label htmlFor="admin-doc-avail">Profile Availability</label>
            <select
              id="admin-doc-avail"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value as "" | "true" | "false")}
            >
              <option value="">All</option>
              <option value="true">Available</option>
              <option value="false">Unavailable</option>
            </select>
          </div>

          <div className="filter-buttons">
            <button type="submit" className="btn btn-primary">
              Search
            </button>
            {(searchInput || appliedSearch || departmentFilter || availabilityFilter) && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearchInput("");
                  setAppliedSearch("");
                  setDepartmentFilter("");
                  setAvailabilityFilter("");
                }}
              >
                Clear
              </button>
            )}
          </div>
        </form>
      </div>

      <section className="card">
        {loading ? (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading doctors...</span>
          </div>
        ) : doctors.length === 0 ? (
          <div className="empty-state">
            <p>No doctors match your current filter.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Department &amp; Specialization</th>
                  <th>Fee &amp; Exp</th>
                  <th>Account</th>
                  <th>Booking</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((doc) => {
                  const accountActive = doc.user?.isActive !== false;
                  return (
                    <tr key={doc._id}>
                      <td>
                        <strong>{doc.user?.name || "Doctor"}</strong>
                        <div className="table-sub">{doc.user?.email || "—"}</div>
                      </td>
                      <td>
                        <strong>{doc.department?.name || "—"}</strong>
                        <div className="table-sub">{doc.specialization}</div>
                      </td>
                      <td>
                        ${doc.consultationFee}
                        <div className="table-sub">{doc.experienceYears} yrs exp</div>
                      </td>
                      <td>
                        <StatusBadge status={accountActive ? "ACTIVE" : "INACTIVE"} />
                      </td>
                      <td>
                        <StatusBadge status={doc.isAvailable ? "ACTIVE" : "INACTIVE"} />
                      </td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => void handleViewDetails(doc._id)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(doc)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() =>
                              setConfirmAction({ type: "toggleActive", doctor: doc })
                            }
                          >
                            {accountActive ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => setConfirmAction({ type: "delete", doctor: doc })}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-doc-form-title"
        >
          <div className="card modal-card modal-card-lg">
            <div className="modal-header">
              <div>
                <h2 id="admin-doc-form-title">
                  {editingDoctor ? "Edit Doctor Account" : "Create Doctor Account"}
                </h2>
                <p className="muted">
                  {editingDoctor
                    ? "Update doctor profile, department, and account status."
                    : "Creates a User account (DOCTOR role) and linked Doctor profile."}
                </p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setFormOpen(false)}
                disabled={saving}
                aria-label="Close doctor form"
              >
                &times;
              </button>
            </div>

            {formError && (
              <AlertBanner
                type="error"
                message={formError}
                details={formErrorDetails}
                onClose={() => setFormError("")}
              />
            )}

            <form onSubmit={handleSaveDoctor} className="form-stack" noValidate>
              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="admin-doc-name">Full Name</label>
                  <input
                    id="admin-doc-name"
                    type="text"
                    minLength={2}
                    maxLength={100}
                    placeholder="Dr. John Smith"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="admin-doc-phone">Phone Number</label>
                  <input
                    id="admin-doc-phone"
                    type="tel"
                    maxLength={20}
                    placeholder="555-0201"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="admin-doc-email">
                    Email {editingDoctor ? "(Read-only)" : ""}
                  </label>
                  <input
                    id="admin-doc-email"
                    type="email"
                    placeholder="doctor@hospital.local"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={Boolean(editingDoctor)}
                    required={!editingDoctor}
                  />
                </div>

                {!editingDoctor && (
                  <div className="form-field">
                    <label htmlFor="admin-doc-password">Initial Password (min 6 chars)</label>
                    <input
                      id="admin-doc-password"
                      type="password"
                      minLength={6}
                      placeholder="Enter initial password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="admin-doc-department">Department</label>
                  <select
                    id="admin-doc-department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  >
                    <option value="">Select department</option>
                    {activeDepartments.map((dept) => (
                      <option key={dept._id} value={dept._id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="admin-doc-spec">Specialization</label>
                  <input
                    id="admin-doc-spec"
                    type="text"
                    placeholder="e.g. Interventional Cardiology"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="admin-doc-qual">Qualification</label>
                  <input
                    id="admin-doc-qual"
                    type="text"
                    placeholder="e.g. MD, FACC"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-field">
                    <label htmlFor="admin-doc-exp">Experience (yrs)</label>
                    <input
                      id="admin-doc-exp"
                      type="number"
                      min={0}
                      max={70}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="admin-doc-fee">Fee ($)</label>
                    <input
                      id="admin-doc-fee"
                      type="number"
                      min={0}
                      value={consultationFee}
                      onChange={(e) => setConsultationFee(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="form-field">
                <label>Available Days (leave empty for any day)</label>
                <div className="day-chips">
                  {DAYS_OF_WEEK.map((day) => {
                    const checked = availableDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        className={`slot-chip ${checked ? "active" : ""}`}
                        onClick={() => toggleDay(day)}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="admin-doc-new-slot">Available Time Slots (24h HH:MM)</label>
                <div className="slot-add-row">
                  <input
                    id="admin-doc-new-slot"
                    type="text"
                    placeholder="e.g. 15:30"
                    value={newSlot}
                    onChange={(e) => setNewSlot(e.target.value)}
                  />
                  <button type="button" className="btn btn-outline" onClick={handleAddSlot}>
                    Add Slot
                  </button>
                </div>
                {availableSlots.length > 0 && (
                  <div className="day-chips">
                    {availableSlots.map((slot) => (
                      <span key={slot} className="slot-tag">
                        {slot}
                        <button
                          type="button"
                          className="slot-tag-remove"
                          onClick={() =>
                            setAvailableSlots((prev) => prev.filter((s) => s !== slot))
                          }
                          aria-label={`Remove slot ${slot}`}
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="admin-doc-bio">Bio</label>
                <textarea
                  id="admin-doc-bio"
                  rows={2}
                  maxLength={1000}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>

              <div className="form-row-2">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                  />
                  <span>Profile Available for Booking</span>
                </label>

                {editingDoctor && (
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                    />
                    <span>User Account Active</span>
                  </label>
                )}
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setFormOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : editingDoctor ? "Save Doctor" : "Create Doctor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-doc-detail-title"
        >
          <div className="card modal-card modal-card-lg">
            <div className="modal-header">
              <div>
                <h2 id="admin-doc-detail-title">Doctor Profile Details</h2>
                <p className="muted">Live doctor record retrieved from server</p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setDetailOpen(false)}
                aria-label="Close doctor details"
              >
                &times;
              </button>
            </div>

            {loadingDetail ? (
              <div className="inline-loading">
                <div className="spinner" aria-hidden="true" />
                <span>Loading doctor details...</span>
              </div>
            ) : (
              detailDoctor && (
                <>
                  <dl className="detail-list">
                    <div className="detail-row">
                      <dt>Name</dt>
                      <dd>{detailDoctor.user?.name}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Email</dt>
                      <dd>{detailDoctor.user?.email}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Phone</dt>
                      <dd>{detailDoctor.user?.phone || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Account Status</dt>
                      <dd>
                        <StatusBadge
                          status={detailDoctor.user?.isActive !== false ? "ACTIVE" : "INACTIVE"}
                        />
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Booking Availability</dt>
                      <dd>
                        <StatusBadge status={detailDoctor.isAvailable ? "ACTIVE" : "INACTIVE"} />
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Department</dt>
                      <dd>{detailDoctor.department?.name || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Specialization</dt>
                      <dd>{detailDoctor.specialization}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Qualification</dt>
                      <dd>{detailDoctor.qualification || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Experience</dt>
                      <dd>{detailDoctor.experienceYears} years</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Consultation Fee</dt>
                      <dd>${detailDoctor.consultationFee}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Available Days</dt>
                      <dd>
                        {detailDoctor.availableDays.length > 0
                          ? detailDoctor.availableDays.join(", ")
                          : "Any day"}
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Time Slots</dt>
                      <dd>
                        {detailDoctor.availableSlots.length > 0
                          ? detailDoctor.availableSlots.join(", ")
                          : "Flexible"}
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Bio</dt>
                      <dd>{detailDoctor.bio || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Created On</dt>
                      <dd>{formatTimestamp(detailDoctor.createdAt)}</dd>
                    </div>
                  </dl>

                  <div className="modal-actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setDetailOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === "delete"
            ? "Delete Doctor Account"
            : confirmAction?.doctor.user?.isActive !== false
            ? "Deactivate Doctor Account"
            : "Activate Doctor Account"
        }
        message={
          confirmAction?.type === "delete"
            ? `Permanently delete "${confirmAction.doctor.user?.name}"? Backend rules block deletion if PENDING or CONFIRMED appointments exist — deactivate the account instead if appointments exist.`
            : confirmAction
            ? `${
                confirmAction.doctor.user?.isActive !== false ? "Deactivate" : "Activate"
              } login access for "${confirmAction.doctor.user?.name}"?`
            : ""
        }
        confirmLabel={
          confirmAction?.type === "delete"
            ? "Yes, Delete Doctor"
            : confirmAction?.doctor.user?.isActive !== false
            ? "Yes, Deactivate"
            : "Yes, Activate"
        }
        confirmVariant={
          confirmAction?.type === "delete" || confirmAction?.doctor.user?.isActive !== false
            ? "danger"
            : "primary"
        }
        isSubmitting={processingAction}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmAction(null)}
      />
    </AdminLayout>
  );
};
