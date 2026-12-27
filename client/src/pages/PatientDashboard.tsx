import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertBanner } from "../components/AlertBanner";
import { AppointmentDetailsModal } from "../components/AppointmentDetailsModal";
import { BookAppointmentModal } from "../components/BookAppointmentModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PatientLayout } from "../components/PatientLayout";
import { StatCard } from "../components/StatCard";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { ApiError, appointmentApi, doctorApi } from "../services/api";
import type { Appointment, Doctor } from "../types";
import { formatAppointmentDate } from "../utils/date";

export const PatientDashboard: React.FC = () => {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [apptRes, docRes] = await Promise.all([
        appointmentApi.getAll(),
        doctorApi.getAll({ isAvailable: true }),
      ]);
      setAppointments(apptRes.data);
      setDoctors(
        docRes.data.filter(
          (doc) => doc.isAvailable && doc.user?.isActive !== false && doc.department?.isActive !== false
        )
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load your dashboard information."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const stats = useMemo(() => {
    return {
      total: appointments.length,
      pending: appointments.filter((a) => a.status === "PENDING").length,
      confirmed: appointments.filter((a) => a.status === "CONFIRMED").length,
      completed: appointments.filter((a) => a.status === "COMPLETED").length,
      cancelled: appointments.filter((a) => a.status === "CANCELLED").length,
    };
  }, [appointments]);

  const latestAppointments = useMemo(() => {
    return [...appointments]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  }, [appointments]);

  const handleBooked = async (created: Appointment) => {
    setBookingOpen(false);
    setSuccess(
      `Appointment booked successfully for ${formatAppointmentDate(created.appointmentDate)} at ${created.timeSlot}. Current status: ${created.status}.`
    );
    await loadDashboardData();
  };

  const handleCancelConfirm = async (reasonText: string) => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError("");
    try {
      await appointmentApi.cancel(cancelTarget._id, reasonText || undefined);
      setCancelTarget(null);
      setSelectedApptId(null);
      setSuccess("Appointment cancelled successfully.");
      await loadDashboardData();
    } catch (err) {
      setCancelTarget(null);
      setError(err instanceof ApiError ? err.message : "Failed to cancel appointment.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <PatientLayout
      title={`Welcome, ${user?.name || "Patient"}`}
      subtitle="Overview of your appointments and quick access to available doctors."
      actions={
        <>
          <Link to="/patient/doctors" className="btn btn-outline">
            Browse Doctors
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setBookingOpen(true)}
            disabled={loading || doctors.length === 0}
          >
            Book Appointment
          </button>
        </>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="stats-grid">
        <StatCard label="Total Appointments" value={loading ? "..." : stats.total} tone="info" />
        <StatCard label="Pending" value={loading ? "..." : stats.pending} tone="warning" />
        <StatCard label="Confirmed" value={loading ? "..." : stats.confirmed} tone="success" />
        <StatCard label="Completed" value={loading ? "..." : stats.completed} tone="success" />
        <StatCard label="Cancelled" value={loading ? "..." : stats.cancelled} tone="danger" />
      </div>

      <section className="card section-card">
        <div className="card-section-header">
          <div>
            <h2>Latest Appointments</h2>
            <p className="muted">Your 5 most recently created appointments.</p>
          </div>
          <Link to="/patient/appointments" className="btn btn-outline btn-sm">
            View All Appointments
          </Link>
        </div>

        {loading ? (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading your appointments...</span>
          </div>
        ) : latestAppointments.length === 0 ? (
          <div className="empty-state">
            <p>You have not booked any appointments yet.</p>
            <Link to="/patient/doctors" className="btn btn-primary btn-sm">
              Find a Doctor &amp; Book
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th>Date</th>
                  <th>Time Slot</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {latestAppointments.map((appt) => (
                  <tr key={appt._id}>
                    <td>
                      <strong>{appt.doctor?.user?.name || "Doctor"}</strong>
                      <div className="table-sub">{appt.doctor?.specialization}</div>
                    </td>
                    <td>{appt.department?.name || "—"}</td>
                    <td>{formatAppointmentDate(appt.appointmentDate)}</td>
                    <td>{appt.timeSlot}</td>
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
                        {(appt.status === "PENDING" || appt.status === "CONFIRMED") && (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => setCancelTarget(appt)}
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

      <BookAppointmentModal
        isOpen={bookingOpen}
        doctors={doctors}
        onClose={() => setBookingOpen(false)}
        onBooked={handleBooked}
      />

      <AppointmentDetailsModal
        appointmentId={selectedApptId}
        onClose={() => setSelectedApptId(null)}
        onRequestCancel={(appt) => setCancelTarget(appt)}
      />

      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        title="Cancel Appointment"
        message={
          cancelTarget
            ? `Are you sure you want to cancel your appointment with ${cancelTarget.doctor?.user?.name || "the doctor"} on ${formatAppointmentDate(cancelTarget.appointmentDate)} at ${cancelTarget.timeSlot}?`
            : ""
        }
        confirmLabel="Yes, Cancel Appointment"
        confirmVariant="danger"
        isSubmitting={cancelling}
        inputLabel="Cancellation Reason (Optional)"
        inputPlaceholder="e.g. Schedule conflict"
        onConfirm={handleCancelConfirm}
        onCancel={() => setCancelTarget(null)}
      />
    </PatientLayout>
  );
};
