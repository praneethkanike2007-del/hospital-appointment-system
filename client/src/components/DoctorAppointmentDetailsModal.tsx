import React, { useEffect, useState } from "react";
import { ApiError, appointmentApi } from "../services/api";
import type { Appointment, AppointmentStatus } from "../types";
import { formatAppointmentDate, formatTimestamp } from "../utils/date";
import { AlertBanner } from "./AlertBanner";
import { StatusBadge } from "./StatusBadge";

interface DoctorAppointmentDetailsModalProps {
  appointmentId: string | null;
  onClose: () => void;
  onRequestStatusChange?: (appointment: Appointment, nextStatus: AppointmentStatus) => void;
}

export const DoctorAppointmentDetailsModal: React.FC<DoctorAppointmentDetailsModalProps> = ({
  appointmentId,
  onClose,
  onRequestStatusChange,
}) => {
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!appointmentId) {
      setAppointment(null);
      return;
    }

    let active = true;
    const loadDetails = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await appointmentApi.getById(appointmentId);
        if (active) {
          setAppointment(res.data);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load appointment details."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDetails();
    return () => {
      active = false;
    };
  }, [appointmentId]);

  if (!appointmentId) return null;

  const isPending = appointment?.status === "PENDING";
  const isConfirmed = appointment?.status === "CONFIRMED";

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-appt-detail-title"
    >
      <div className="card modal-card modal-card-lg">
        <div className="modal-header">
          <div>
            <h2 id="doc-appt-detail-title">Assigned Appointment Details</h2>
            <p className="muted">Live appointment record retrieved from server</p>
          </div>
          <button
            type="button"
            className="alert-close"
            onClick={onClose}
            aria-label="Close appointment details"
          >
            &times;
          </button>
        </div>

        {loading && (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading appointment details...</span>
          </div>
        )}

        {error && <AlertBanner type="error" message={error} />}

        {!loading && appointment && (
          <>
            <dl className="detail-list">
              <div className="detail-row">
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={appointment.status} />
                </dd>
              </div>
              <div className="detail-row">
                <dt>Patient Name</dt>
                <dd>{appointment.patient?.name || "Patient"}</dd>
              </div>
              <div className="detail-row">
                <dt>Patient Email</dt>
                <dd>{appointment.patient?.email || "—"}</dd>
              </div>
              <div className="detail-row">
                <dt>Patient Phone</dt>
                <dd>{appointment.patient?.phone || "Not provided"}</dd>
              </div>
              <div className="detail-row">
                <dt>Department</dt>
                <dd>
                  {appointment.department?.name || "—"}
                  {appointment.department?.location ? ` (${appointment.department.location})` : ""}
                </dd>
              </div>
              <div className="detail-row">
                <dt>Appointment Date</dt>
                <dd>{formatAppointmentDate(appointment.appointmentDate)}</dd>
              </div>
              <div className="detail-row">
                <dt>Time Slot</dt>
                <dd>{appointment.timeSlot}</dd>
              </div>
              <div className="detail-row">
                <dt>Reason for Visit</dt>
                <dd>{appointment.reason}</dd>
              </div>
              <div className="detail-row">
                <dt>Notes</dt>
                <dd>{appointment.notes || "—"}</dd>
              </div>
              {appointment.status === "CANCELLED" && (
                <>
                  <div className="detail-row">
                    <dt>Cancellation Reason</dt>
                    <dd>{appointment.cancellationReason || "No reason provided"}</dd>
                  </div>
                  <div className="detail-row">
                    <dt>Cancelled By</dt>
                    <dd>
                      {appointment.cancelledBy
                        ? `${appointment.cancelledBy.name} (${appointment.cancelledBy.role})`
                        : "—"}
                    </dd>
                  </div>
                </>
              )}
              <div className="detail-row">
                <dt>Booked On</dt>
                <dd>{formatTimestamp(appointment.createdAt)}</dd>
              </div>
            </dl>

            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Close
              </button>
              {isPending && onRequestStatusChange && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onRequestStatusChange(appointment, "CONFIRMED")}
                >
                  Confirm Appointment
                </button>
              )}
              {isConfirmed && onRequestStatusChange && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onRequestStatusChange(appointment, "COMPLETED")}
                >
                  Mark Completed
                </button>
              )}
              {(isPending || isConfirmed) && onRequestStatusChange && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => onRequestStatusChange(appointment, "CANCELLED")}
                >
                  Cancel Appointment
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
