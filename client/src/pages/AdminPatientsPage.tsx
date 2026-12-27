import React, { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { AlertBanner } from "../components/AlertBanner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, patientApi } from "../services/api";
import type { Appointment, PatientWithStats, User } from "../types";
import { formatAppointmentDate, formatTimestamp } from "../utils/date";

export const AdminPatientsPage: React.FC = () => {
  const [patients, setPatients] = useState<PatientWithStats[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<PatientWithStats | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formErrorDetails, setFormErrorDetails] = useState<string[] | undefined>(undefined);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailData, setDetailData] = useState<{
    patient: User;
    appointments: Appointment[];
  } | null>(null);

  // Confirm dialog for Activate/Deactivate or Delete
  const [confirmAction, setConfirmAction] = useState<{
    type: "toggleActive" | "delete";
    patient: PatientWithStats;
  } | null>(null);
  const [processingAction, setProcessingAction] = useState(false);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await patientApi.getAll({
        search: appliedSearch || undefined,
        isActive: activeFilter === "" ? undefined : activeFilter === "true",
      });
      setPatients(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load patients.");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, activeFilter]);

  useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  const openCreateModal = () => {
    setEditingPatient(null);
    setName("");
    setEmail("");
    setPassword("");
    setPhone("");
    setIsActive(true);
    setFormError("");
    setFormErrorDetails(undefined);
    setFormOpen(true);
  };

  const openEditModal = (patient: PatientWithStats) => {
    setEditingPatient(patient);
    setName(patient.name);
    setEmail(patient.email);
    setPassword("");
    setPhone(patient.phone || "");
    setIsActive(patient.isActive);
    setFormError("");
    setFormErrorDetails(undefined);
    setFormOpen(true);
  };

  const handleSavePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormErrorDetails(undefined);
    setError("");
    setSuccess("");

    if (name.trim().length < 2) {
      setFormError("Patient name must be at least 2 characters.");
      return;
    }
    if (!email.trim()) {
      setFormError("Patient email is required.");
      return;
    }
    if (!editingPatient && password.length < 6) {
      setFormError("Password must be at least 6 characters.");
      return;
    }

    setSaving(true);
    try {
      if (editingPatient) {
        await patientApi.update(editingPatient._id, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          isActive,
        });
        setSuccess(`Patient "${name.trim()}" updated successfully.`);
      } else {
        await patientApi.create({
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
          isActive,
        });
        setSuccess(`Patient "${name.trim()}" created successfully.`);
      }
      setFormOpen(false);
      await loadPatients();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFormErrorDetails(err.errors);
      } else {
        setFormError("Unable to save patient.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleViewDetails = async (patientId: string) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailData(null);
    setError("");
    try {
      const res = await patientApi.getById(patientId);
      setDetailData(res.data);
    } catch (err) {
      setDetailOpen(false);
      setError(err instanceof ApiError ? err.message : "Unable to load patient details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setProcessingAction(true);
    setError("");
    setSuccess("");

    const { type, patient } = confirmAction;
    try {
      if (type === "toggleActive") {
        const nextActive = !patient.isActive;
        await patientApi.update(patient._id, { isActive: nextActive });
        setSuccess(
          `Patient "${patient.name}" has been ${nextActive ? "activated" : "deactivated"}.`
        );
      } else {
        await patientApi.remove(patient._id);
        setSuccess(`Patient "${patient.name}" deleted successfully.`);
      }
      setConfirmAction(null);
      await loadPatients();
    } catch (err) {
      setConfirmAction(null);
      setError(err instanceof ApiError ? err.message : "Operation failed.");
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <AdminLayout
      title="Patient Management"
      subtitle="View, create, update, safely deactivate, or remove patients without appointment history."
      actions={
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          + Add Patient
        </button>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="card filter-bar">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchInput.trim());
          }}
          className="filter-form"
        >
          <div className="form-field filter-grow">
            <label htmlFor="admin-pat-search">Search Patients</label>
            <input
              id="admin-pat-search"
              type="text"
              placeholder="Search by patient name, email, or phone..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="form-field filter-select">
            <label htmlFor="admin-pat-status">Account Status</label>
            <select
              id="admin-pat-status"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as "" | "true" | "false")}
            >
              <option value="">All Patients</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
          </div>

          <div className="filter-buttons">
            <button type="submit" className="btn btn-primary">
              Search
            </button>
            {(searchInput || appliedSearch || activeFilter) && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearchInput("");
                  setAppliedSearch("");
                  setActiveFilter("");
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
            <span>Loading patients...</span>
          </div>
        ) : patients.length === 0 ? (
          <div className="empty-state">
            <p>No patients match your current search or status filter.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Phone</th>
                  <th>Appointments</th>
                  <th>Status</th>
                  <th>Registered</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((pat) => {
                  const hasHistory = pat.appointmentCount > 0;
                  return (
                    <tr key={pat._id}>
                      <td>
                        <strong>{pat.name}</strong>
                        <div className="table-sub">{pat.email}</div>
                      </td>
                      <td>{pat.phone || "—"}</td>
                      <td>{pat.appointmentCount}</td>
                      <td>
                        <StatusBadge status={pat.isActive ? "ACTIVE" : "INACTIVE"} />
                      </td>
                      <td>{formatTimestamp(pat.createdAt)}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => void handleViewDetails(pat._id)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(pat)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() =>
                              setConfirmAction({ type: "toggleActive", patient: pat })
                            }
                          >
                            {pat.isActive ? "Deactivate" : "Activate"}
                          </button>
                          {!hasHistory && (
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => setConfirmAction({ type: "delete", patient: pat })}
                            >
                              Delete
                            </button>
                          )}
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
          aria-labelledby="admin-pat-form-title"
        >
          <div className="card modal-card">
            <div className="modal-header">
              <div>
                <h2 id="admin-pat-form-title">
                  {editingPatient ? "Edit Patient" : "Add Patient"}
                </h2>
                <p className="muted">
                  Role is always enforced as PATIENT by the backend. Passwords are never shown.
                </p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setFormOpen(false)}
                disabled={saving}
                aria-label="Close patient form"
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

            <form onSubmit={handleSavePatient} className="form-stack" noValidate>
              <div className="form-field">
                <label htmlFor="admin-pat-name">Full Name</label>
                <input
                  id="admin-pat-name"
                  type="text"
                  minLength={2}
                  maxLength={100}
                  placeholder="Jane Doe"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="admin-pat-email">Email Address</label>
                <input
                  id="admin-pat-email"
                  type="email"
                  placeholder="patient@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {!editingPatient && (
                <div className="form-field">
                  <label htmlFor="admin-pat-password">Initial Password (min 6 chars)</label>
                  <input
                    id="admin-pat-password"
                    type="password"
                    minLength={6}
                    placeholder="Enter initial password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="form-field">
                <label htmlFor="admin-pat-phone">Phone Number (Optional)</label>
                <input
                  id="admin-pat-phone"
                  type="tel"
                  maxLength={20}
                  placeholder="555-0190"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Patient Account Active</span>
              </label>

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
                  {saving ? "Saving..." : editingPatient ? "Save Patient" : "Create Patient"}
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
          aria-labelledby="admin-pat-detail-title"
        >
          <div className="card modal-card modal-card-lg">
            <div className="modal-header">
              <div>
                <h2 id="admin-pat-detail-title">Patient Details &amp; History</h2>
                <p className="muted">Live patient account and appointment history</p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setDetailOpen(false)}
                aria-label="Close patient details"
              >
                &times;
              </button>
            </div>

            {loadingDetail ? (
              <div className="inline-loading">
                <div className="spinner" aria-hidden="true" />
                <span>Loading patient details...</span>
              </div>
            ) : (
              detailData && (
                <>
                  <dl className="detail-list">
                    <div className="detail-row">
                      <dt>Name</dt>
                      <dd>{detailData.patient.name}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Email</dt>
                      <dd>{detailData.patient.email}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Phone</dt>
                      <dd>{detailData.patient.phone || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Role</dt>
                      <dd>
                        <StatusBadge status={detailData.patient.role} />
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Account Status</dt>
                      <dd>
                        <StatusBadge
                          status={detailData.patient.isActive ? "ACTIVE" : "INACTIVE"}
                        />
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Registered On</dt>
                      <dd>{formatTimestamp(detailData.patient.createdAt)}</dd>
                    </div>
                  </dl>

                  <div className="detail-subsection">
                    <h3>Appointment History ({detailData.appointments.length})</h3>
                    {detailData.appointments.length === 0 ? (
                      <p className="muted">This patient has no appointment history.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Doctor</th>
                              <th>Department</th>
                              <th>Date</th>
                              <th>Time</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailData.appointments.map((appt) => (
                              <tr key={appt._id}>
                                <td>{appt.doctor?.user?.name || "Doctor"}</td>
                                <td>{appt.department?.name || "—"}</td>
                                <td>{formatAppointmentDate(appt.appointmentDate)}</td>
                                <td>{appt.timeSlot}</td>
                                <td>
                                  <StatusBadge status={appt.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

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
            ? "Delete Patient Account"
            : confirmAction?.patient.isActive
            ? "Deactivate Patient Account"
            : "Activate Patient Account"
        }
        message={
          confirmAction?.type === "delete"
            ? `Permanently delete patient "${confirmAction.patient.name}"? This is only permitted because the patient has zero appointment history.`
            : confirmAction
            ? `${
                confirmAction.patient.isActive ? "Deactivate" : "Reactivate"
              } patient "${confirmAction.patient.name}"? Deactivating preserves all appointment history while blocking login.`
            : ""
        }
        confirmLabel={
          confirmAction?.type === "delete"
            ? "Yes, Delete Patient"
            : confirmAction?.patient.isActive
            ? "Yes, Deactivate"
            : "Yes, Activate"
        }
        confirmVariant={
          confirmAction?.type === "delete" || confirmAction?.patient.isActive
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
