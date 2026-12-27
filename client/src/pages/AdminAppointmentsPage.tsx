import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { AlertBanner } from "../components/AlertBanner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, appointmentApi, doctorApi, patientApi } from "../services/api";
import type { Appointment, AppointmentStatus, Doctor, PatientWithStats } from "../types";
import { formatAppointmentDate, formatTimestamp } from "../utils/date";

type StatusFilter = "ALL" | AppointmentStatus;

const STATUS_TABS: { label: string; value: StatusFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Confirmed", value: "CONFIRMED" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Cancelled", value: "CANCELLED" },
];

interface StatusActionTarget {
  appointment: Appointment;
  nextStatus: AppointmentStatus;
}

export const AdminAppointmentsPage: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<PatientWithStats[]>([]);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [doctorFilter, setDoctorFilter] = useState("");
  const [patientFilter, setPatientFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Details modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailAppt, setDetailAppt] = useState<Appointment | null>(null);

  // Confirm status update
  const [statusTarget, setStatusTarget] = useState<StatusActionTarget | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    let active = true;
    const loadFilters = async () => {
      try {
        const [docRes, patRes] = await Promise.all([
          doctorApi.getAll(),
          patientApi.getAll(),
        ]);
        if (!active) return;
        setDoctors(docRes.data);
        setPatients(patRes.data);
      } catch {
        // Surfaced if appointments fail to load
      }
    };
    void loadFilters();
    return () => {
      active = false;
    };
  }, []);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await appointmentApi.getAll({
        doctor: doctorFilter || undefined,
        patient: patientFilter || undefined,
        date: dateFilter || undefined,
      });
      setAppointments(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load appointments.");
    } finally {
      setLoading(false);
    }
  }, [doctorFilter, patientFilter, dateFilter]);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const counts = useMemo(() => {
    return {
      ALL: appointments.length,
      PENDING: appointments.filter((a) => a.status === "PENDING").length,
      CONFIRMED: appointments.filter((a) => a.status === "CONFIRMED").length,
      COMPLETED: appointments.filter((a) => a.status === "COMPLETED").length,
      CANCELLED: appointments.filter((a) => a.status === "CANCELLED").length,
    };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (statusFilter !== "ALL" && appt.status !== statusFilter) {
        return false;
      }
      if (!query) return true;

      const patientName = appt.patient?.name?.toLowerCase() || "";
      const patientEmail = appt.patient?.email?.toLowerCase() || "";
      const doctorName = appt.doctor?.user?.name?.toLowerCase() || "";
      const deptName = appt.department?.name?.toLowerCase() || "";
      const reason = appt.reason?.toLowerCase() || "";
      const timeSlot = appt.timeSlot?.toLowerCase() || "";

      return (
        patientName.includes(query) ||
        patientEmail.includes(query) ||
        doctorName.includes(query) ||
        deptName.includes(query) ||
        reason.includes(query) ||
        timeSlot.includes(query)
      );
    });
  }, [appointments, statusFilter, searchTerm]);

  const handleViewDetails = async (id: string) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailAppt(null);
    setError("");
    try {
      const res = await appointmentApi.getById(id);
      setDetailAppt(res.data);
    } catch (err) {
      setDetailOpen(false);
      setError(err instanceof ApiError ? err.message : "Unable to load appointment details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleConfirmStatusChange = async (inputText: string) => {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    setError("");
    setSuccess("");

    const { appointment, nextStatus } = statusTarget;
    try {
      if (nextStatus === "CANCELLED") {
        await appointmentApi.cancel(appointment._id, inputText || undefined);
      } else {
        await appointmentApi.updateStatus(appointment._id, {
          status: nextStatus,
          notes: inputText || undefined,
        });
      }
      setStatusTarget(null);
      setDetailOpen(false);
      setSuccess(`Appointment status updated to ${nextStatus}.`);
      await loadAppointments();
    } catch (err) {
      setStatusTarget(null);
      setError(err instanceof ApiError ? err.message : "Unable to update appointment status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const getDialogProps = (target: StatusActionTarget | null) => {
    if (!target) {
      return {
        title: "",
        message: "",
        confirmLabel: "Confirm",
        confirmVariant: "primary" as const,
        inputLabel: undefined,
        inputPlaceholder: undefined,
      };
    }

    const summary = `${target.appointment.patient?.name || "Patient"} with ${
      target.appointment.doctor?.user?.name || "Doctor"
    } on ${formatAppointmentDate(target.appointment.appointmentDate)} at ${
      target.appointment.timeSlot
    }`;

    if (target.nextStatus === "CONFIRMED") {
      return {
        title: "Confirm Appointment",
        message: `Mark appointment (${summary}) as CONFIRMED?`,
        confirmLabel: "Confirm Appointment",
        confirmVariant: "primary" as const,
        inputLabel: "Admin / Consultation Notes (Optional)",
        inputPlaceholder: "Optional notes",
      };
    }

    if (target.nextStatus === "COMPLETED") {
      return {
        title: "Complete Appointment",
        message: `Mark appointment (${summary}) as COMPLETED?`,
        confirmLabel: "Mark Completed",
        confirmVariant: "primary" as const,
        inputLabel: "Completion Notes (Optional)",
        inputPlaceholder: "Optional completion notes",
      };
    }

    return {
      title: "Cancel Appointment",
      message: `Cancel appointment (${summary})? This frees the doctor's time slot.`,
      confirmLabel: "Yes, Cancel Appointment",
      confirmVariant: "danger" as const,
      inputLabel: "Cancellation Reason (Optional)",
      inputPlaceholder: "e.g. Administrative rescheduling",
    };
  };

  const dialogProps = getDialogProps(statusTarget);

  return (
    <AdminLayout
      title="Appointment Management"
      subtitle="Search, inspect, confirm, complete, or cancel appointments across the hospital."
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="card filter-bar">
        <div className="filter-form">
          <div className="form-field filter-grow">
            <label htmlFor="admin-appt-search">Search</label>
            <input
              id="admin-appt-search"
              type="text"
              placeholder="Search patient, doctor, department, reason, or time..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="form-field filter-select">
            <label htmlFor="admin-appt-patient">Patient</label>
            <select
              id="admin-appt-patient"
              value={patientFilter}
              onChange={(e) => setPatientFilter(e.target.value)}
            >
              <option value="">All Patients</option>
              {patients.map((pat) => (
                <option key={pat._id} value={pat._id}>
                  {pat.name} ({pat.email})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field filter-select">
            <label htmlFor="admin-appt-doctor">Doctor</label>
            <select
              id="admin-appt-doctor"
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
            >
              <option value="">All Doctors</option>
              {doctors.map((doc) => (
                <option key={doc._id} value={doc._id}>
                  {doc.user?.name || "Doctor"} ({doc.department?.name || "Dept"})
                </option>
              ))}
            </select>
          </div>

          <div className="form-field filter-select">
            <label htmlFor="admin-appt-date">Date</label>
            <input
              id="admin-appt-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>

          {(searchTerm || doctorFilter || patientFilter || dateFilter || statusFilter !== "ALL") && (
            <div className="filter-buttons">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearchTerm("");
                  setDoctorFilter("");
                  setPatientFilter("");
                  setDateFilter("");
                  setStatusFilter("ALL");
                }}
              >
                Reset
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="filter-tabs" role="tablist" aria-label="Filter appointments by status">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.value}
            className={`filter-tab ${statusFilter === tab.value ? "active" : ""}`}
            onClick={() => setStatusFilter(tab.value)}
          >
            {tab.label} ({counts[tab.value]})
          </button>
        ))}
      </div>

      <section className="card">
        {loading ? (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading appointments...</span>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="empty-state">
            <p>No appointments match your current filters.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th>Date &amp; Time</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.map((appt) => (
                  <tr key={appt._id}>
                    <td>
                      <strong>{appt.patient?.name || "Patient"}</strong>
                      <div className="table-sub">{appt.patient?.email || "—"}</div>
                    </td>
                    <td>
                      <strong>{appt.doctor?.user?.name || "Doctor"}</strong>
                      <div className="table-sub">{appt.doctor?.specialization}</div>
                    </td>
                    <td>{appt.department?.name || "—"}</td>
                    <td>
                      {formatAppointmentDate(appt.appointmentDate)}
                      <div className="table-sub">{appt.timeSlot}</div>
                    </td>
                    <td className="reason-cell">{appt.reason}</td>
                    <td>
                      <StatusBadge status={appt.status} />
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => void handleViewDetails(appt._id)}
                        >
                          Details
                        </button>
                        {appt.status === "PENDING" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() =>
                              setStatusTarget({ appointment: appt, nextStatus: "CONFIRMED" })
                            }
                          >
                            Confirm
                          </button>
                        )}
                        {appt.status === "CONFIRMED" && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() =>
                              setStatusTarget({ appointment: appt, nextStatus: "COMPLETED" })
                            }
                          >
                            Complete
                          </button>
                        )}
                        {(appt.status === "PENDING" || appt.status === "CONFIRMED") && (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() =>
                              setStatusTarget({ appointment: appt, nextStatus: "CANCELLED" })
                            }
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detailOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-appt-detail-title"
        >
          <div className="card modal-card modal-card-lg">
            <div className="modal-header">
              <div>
                <h2 id="admin-appt-detail-title">Appointment Details</h2>
                <p className="muted">Complete live appointment record</p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setDetailOpen(false)}
                aria-label="Close appointment details"
              >
                &times;
              </button>
            </div>

            {loadingDetail ? (
              <div className="inline-loading">
                <div className="spinner" aria-hidden="true" />
                <span>Loading appointment details...</span>
              </div>
            ) : (
              detailAppt && (
                <>
                  <dl className="detail-list">
                    <div className="detail-row">
                      <dt>Status</dt>
                      <dd>
                        <StatusBadge status={detailAppt.status} />
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Patient</dt>
                      <dd>
                        {detailAppt.patient?.name} ({detailAppt.patient?.email})
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Patient Phone</dt>
                      <dd>{detailAppt.patient?.phone || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Doctor</dt>
                      <dd>
                        {detailAppt.doctor?.user?.name} ({detailAppt.doctor?.specialization})
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Department</dt>
                      <dd>{detailAppt.department?.name || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Date &amp; Time</dt>
                      <dd>
                        {formatAppointmentDate(detailAppt.appointmentDate)} at {detailAppt.timeSlot}
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Reason</dt>
                      <dd>{detailAppt.reason}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Notes</dt>
                      <dd>{detailAppt.notes || "—"}</dd>
                    </div>
                    {detailAppt.status === "CANCELLED" && (
                      <>
                        <div className="detail-row">
                          <dt>Cancellation Reason</dt>
                          <dd>{detailAppt.cancellationReason || "—"}</dd>
                        </div>
                        <div className="detail-row">
                          <dt>Cancelled By</dt>
                          <dd>
                            {detailAppt.cancelledBy
                              ? `${detailAppt.cancelledBy.name} (${detailAppt.cancelledBy.role})`
                              : "—"}
                          </dd>
                        </div>
                      </>
                    )}
                    <div className="detail-row">
                      <dt>Booked On</dt>
                      <dd>{formatTimestamp(detailAppt.createdAt)}</dd>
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
                    {detailAppt.status === "PENDING" && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          setStatusTarget({ appointment: detailAppt, nextStatus: "CONFIRMED" })
                        }
                      >
                        Confirm
                      </button>
                    )}
                    {detailAppt.status === "CONFIRMED" && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          setStatusTarget({ appointment: detailAppt, nextStatus: "COMPLETED" })
                        }
                      >
                        Complete
                      </button>
                    )}
                    {(detailAppt.status === "PENDING" || detailAppt.status === "CONFIRMED") && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() =>
                          setStatusTarget({ appointment: detailAppt, nextStatus: "CANCELLED" })
                        }
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        title={dialogProps.title}
        message={dialogProps.message}
        confirmLabel={dialogProps.confirmLabel}
        confirmVariant={dialogProps.confirmVariant}
        isSubmitting={updatingStatus}
        inputLabel={dialogProps.inputLabel}
        inputPlaceholder={dialogProps.inputPlaceholder}
        onConfirm={handleConfirmStatusChange}
        onCancel={() => setStatusTarget(null)}
      />
    </AdminLayout>
  );
};
