import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertBanner } from "../components/AlertBanner";
import { AppointmentDetailsModal } from "../components/AppointmentDetailsModal";
import { BookAppointmentModal } from "../components/BookAppointmentModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PatientLayout } from "../components/PatientLayout";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, appointmentApi, doctorApi } from "../services/api";
import type { Appointment, AppointmentStatus, Doctor } from "../types";
import { formatAppointmentDate } from "../utils/date";

type StatusFilter = "ALL" | AppointmentStatus;

const STATUS_TABS: { label: string; value: StatusFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Confirmed", value: "CONFIRMED" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Cancelled", value: "CANCELLED" },
];

export const PatientAppointmentsPage: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedApptId, setSelectedApptId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);

  const loadAppointments = useCallback(async () => {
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
      setError(err instanceof ApiError ? err.message : "Failed to load your appointments.");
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
    if (statusFilter === "ALL") return appointments;
    return appointments.filter((appt) => appt.status === statusFilter);
  }, [appointments, statusFilter]);

  const handleCancelConfirm = async (reasonText: string) => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError("");
    setSuccess("");

    try {
      await appointmentApi.cancel(cancelTarget._id, reasonText || undefined);
      setCancelTarget(null);
      setSelectedApptId(null);
      setSuccess("Appointment cancelled successfully. The time slot has been released.");
      await loadAppointments();
    } catch (err) {
      setCancelTarget(null);
      setError(err instanceof ApiError ? err.message : "Unable to cancel appointment.");
    } finally {
      setCancelling(false);
    }
  };

  const handleBooked = async (created: Appointment) => {
    setBookingOpen(false);
    setSuccess(
      `Appointment booked for ${formatAppointmentDate(created.appointmentDate)} at ${created.timeSlot}. Status: ${created.status}.`
    );
    await loadAppointments();
  };

  return (
    <PatientLayout
      title="My Appointments"
      subtitle="View your scheduled consultations, inspect full details, or cancel eligible bookings."
      actions={
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setBookingOpen(true)}
          disabled={loading || doctors.length === 0}
        >
          Book Appointment
        </button>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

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
            <p>
              {statusFilter === "ALL"
                ? "You do not have any appointments yet."
                : `You have no ${statusFilter.toLowerCase()} appointments.`}
            </p>
            {statusFilter !== "ALL" && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setStatusFilter("ALL")}
              >
                Show All Appointments
              </button>
            )}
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
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.map((appt) => {
                  const canCancel = appt.status === "PENDING" || appt.status === "CONFIRMED";
                  return (
                    <tr key={appt._id}>
                      <td>
                        <strong>{appt.doctor?.user?.name || "Doctor"}</strong>
                        <div className="table-sub">{appt.doctor?.specialization}</div>
                      </td>
                      <td>{appt.department?.name || "—"}</td>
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
                          {canCancel && (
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
            ? `Cancel your appointment with ${cancelTarget.doctor?.user?.name || "the doctor"} on ${formatAppointmentDate(cancelTarget.appointmentDate)} at ${cancelTarget.timeSlot}?`
            : ""
        }
        confirmLabel="Yes, Cancel Appointment"
        confirmVariant="danger"
        isSubmitting={cancelling}
        inputLabel="Cancellation Reason (Optional)"
        inputPlaceholder="e.g. Unable to attend"
        onConfirm={handleCancelConfirm}
        onCancel={() => setCancelTarget(null)}
      />

      <BookAppointmentModal
        isOpen={bookingOpen}
        doctors={doctors}
        onClose={() => setBookingOpen(false)}
        onBooked={handleBooked}
      />
    </PatientLayout>
  );
};
