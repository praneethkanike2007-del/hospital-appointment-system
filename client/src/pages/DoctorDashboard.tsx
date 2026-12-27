import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertBanner } from "../components/AlertBanner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DoctorAppointmentDetailsModal } from "../components/DoctorAppointmentDetailsModal";
import { DoctorLayout } from "../components/DoctorLayout";
import { StatCard } from "../components/StatCard";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { ApiError, appointmentApi } from "../services/api";
import type { Appointment, AppointmentStatus } from "../types";
import { formatAppointmentDate } from "../utils/date";

interface StatusActionTarget {
  appointment: Appointment;
  nextStatus: AppointmentStatus;
}

export const DoctorDashboard: React.FC = () => {
  const { user, doctorProfile } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusActionTarget | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadAssignedAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await appointmentApi.getAll();
      setAppointments(res.data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load your assigned appointments."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssignedAppointments();
  }, [loadAssignedAppointments]);

  const stats = useMemo(() => {
    return {
      total: appointments.length,
      pending: appointments.filter((a) => a.status === "PENDING").length,
      confirmed: appointments.filter((a) => a.status === "CONFIRMED").length,
      completed: appointments.filter((a) => a.status === "COMPLETED").length,
      cancelled: appointments.filter((a) => a.status === "CANCELLED").length,
    };
  }, [appointments]);

  const recentAppointments = useMemo(() => {
    return [...appointments]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  }, [appointments]);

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
      await loadAssignedAppointments();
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
        inputPlaceholder: "e.g. Please bring previous test reports",
      };
    }

    if (target.nextStatus === "COMPLETED") {
      return {
        title: "Mark Appointment Completed",
        message: `Mark the appointment with ${patientName} on ${when} as COMPLETED?`,
        confirmLabel: "Mark Completed",
        confirmVariant: "primary" as const,
        inputLabel: "Completion Notes (Optional)",
        inputPlaceholder: "e.g. Consultation completed and prescription issued",
      };
    }

    return {
      title: "Cancel Appointment",
      message: `Cancel the appointment with ${patientName} on ${when}? This will release the time slot.`,
      confirmLabel: "Yes, Cancel Appointment",
      confirmVariant: "danger" as const,
      inputLabel: "Cancellation Reason (Optional)",
      inputPlaceholder: "e.g. Doctor unavailable due to emergency",
    };
  };

  const dialogProps = getDialogProps(statusTarget);

  const subtitle = doctorProfile
    ? `${doctorProfile.specialization} — ${doctorProfile.department?.name || "Department"}`
    : "Overview of your assigned patient consultations.";

  return (
    <DoctorLayout
      title={`Welcome, ${user?.name || "Doctor"}`}
      subtitle={subtitle}
      actions={
        <>
          <Link to="/doctor/appointments" className="btn btn-primary">
            Manage Appointments
          </Link>
          <Link to="/doctor/profile" className="btn btn-outline">
            My Profile
          </Link>
        </>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="stats-grid">
        <StatCard
          label="Total Assigned"
          value={loading ? "..." : stats.total}
          tone="info"
        />
        <StatCard label="Pending" value={loading ? "..." : stats.pending} tone="warning" />
        <StatCard label="Confirmed" value={loading ? "..." : stats.confirmed} tone="success" />
        <StatCard label="Completed" value={loading ? "..." : stats.completed} tone="success" />
        <StatCard label="Cancelled" value={loading ? "..." : stats.cancelled} tone="danger" />
      </div>

      <section className="card section-card">
        <div className="card-section-header">
          <div>
            <h2>Recent Assigned Appointments</h2>
            <p className="muted">Your 5 most recently booked assigned consultations.</p>
          </div>
          <Link to="/doctor/appointments" className="btn btn-outline btn-sm">
            View All Assigned
          </Link>
        </div>

        {loading ? (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading assigned appointments...</span>
          </div>
        ) : recentAppointments.length === 0 ? (
          <div className="empty-state">
            <p>No appointments have been assigned to you yet.</p>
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
                {recentAppointments.map((appt) => (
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
