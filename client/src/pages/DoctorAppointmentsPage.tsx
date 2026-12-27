import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertBanner } from "../components/AlertBanner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DoctorAppointmentDetailsModal } from "../components/DoctorAppointmentDetailsModal";
import { DoctorLayout } from "../components/DoctorLayout";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, appointmentApi } from "../services/api";
import type { Appointment, AppointmentStatus } from "../types";
import { formatAppointmentDate } from "../utils/date";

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

export const DoctorAppointmentsPage: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusActionTarget | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await appointmentApi.getAll();
      setAppointments(res.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load your assigned appointments."
      );
    } finally {
      setLoading(false);
    }
  }, []);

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
      const patientPhone = appt.patient?.phone?.toLowerCase() || "";
      const reason = appt.reason?.toLowerCase() || "";
      const timeSlot = appt.timeSlot?.toLowerCase() || "";
      const formattedDate = formatAppointmentDate(appt.appointmentDate).toLowerCase();

      return (
        patientName.includes(query) ||
        patientEmail.includes(query) ||
        patientPhone.includes(query) ||
        reason.includes(query) ||
        timeSlot.includes(query) ||
        formattedDate.includes(query)
      );
    });
  }, [appointments, statusFilter, searchTerm]);

  const handleConfirmStatusChange = async (inputText: string) => {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    setError("");
    setSuccess("");

    const { appointment, nextStatus } = statusTarget;
    try {
      await appointmentApi.updateStatus(appointment._id, {
        status: nextStatus,
        ...(nextStatus === "CANCELLED"
          ? { cancellationReason: inputText || undefined }
          : { notes: inputText || undefined }),
      });
      setStatusTarget(null);
      setSelectedApptId(null);
      setSuccess(
        `Appointment with ${appointment.patient?.name || "patient"} updated to ${nextStatus}.`
      );
      await loadAppointments();
    } catch (err) {
      setStatusTarget(null);
      setError(
        err instanceof ApiError ? err.message : "Failed to update appointment status."
      );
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

    const patientName = target.appointment.patient?.name || "this patient";
    const when = `${formatAppointmentDate(target.appointment.appointmentDate)} at ${target.appointment.timeSlot}`;

    if (target.nextStatus === "CONFIRMED") {
      return {
        title: "Confirm Appointment",
        message: `Confirm the appointment with ${patientName} on ${when}?`,
        confirmLabel: "Confirm Appointment",
        confirmVariant: "primary" as const,
        inputLabel: "Consultation Notes (Optional)",
        inputPlaceholder: "e.g. Please arrive 10 minutes early",
      };
    }

    if (target.nextStatus === "COMPLETED") {
      return {
        title: "Mark Appointment Completed",
        message: `Mark the appointment with ${patientName} on ${when} as COMPLETED?`,
        confirmLabel: "Mark Completed",
        confirmVariant: "primary" as const,
        inputLabel: "Completion Notes (Optional)",
        inputPlaceholder: "e.g. Follow-up advised in 2 weeks",
      };
    }

    return {
      title: "Cancel Appointment",
      message: `Cancel the appointment with ${patientName} on ${when}? This action will release the time slot.`,
      confirmLabel: "Yes, Cancel Appointment",
      confirmVariant: "danger" as const,
      inputLabel: "Cancellation Reason (Optional)",
      inputPlaceholder: "e.g. Schedule unavailable",
    };
  };

  const dialogProps = getDialogProps(statusTarget);

  return (
    <DoctorLayout
      title="My Appointments"
      subtitle="View and manage only the patient appointments assigned to you."
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="card filter-bar">
        <div className="filter-form">
          <div className="form-field filter-grow">
            <label htmlFor="doc-appt-search">Search Assigned Appointments</label>
            <input
              id="doc-appt-search"
              type="text"
              placeholder="Search by patient name, email, phone, reason, or time..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {searchTerm && (
            <div className="filter-buttons">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setSearchTerm("")}
              >
                Clear Search
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="filter-tabs" role="tablist" aria-label="Filter assigned appointments by status">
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
            <span>Loading assigned appointments...</span>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="empty-state">
            <p>
              {appointments.length === 0
                ? "No appointments are currently assigned to you."
                : "No assigned appointments match the selected filter or search."}
            </p>
            {(statusFilter !== "ALL" || searchTerm) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setStatusFilter("ALL");
                  setSearchTerm("");
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Date</th>
                  <th>Time</th>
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
                      <div className="table-sub">
                        {appt.patient?.phone || appt.patient?.email || "—"}
                      </div>
                    </td>
                    <td>{formatAppointmentDate(appt.appointmentDate)}</td>
                    <td>{appt.timeSlot}</td>
                    <td className="reason-cell">{appt.reason}</td>
                    <td>
                      <StatusBadge status={appt.status} />
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setSelectedApptId(appt._id)}
                        >
                          View Details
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

      <DoctorAppointmentDetailsModal
        appointmentId={selectedApptId}
        onClose={() => setSelectedApptId(null)}
        onRequestStatusChange={(appt, nextStatus) =>
          setStatusTarget({ appointment: appt, nextStatus })
        }
      />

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
    </DoctorLayout>
  );
};
