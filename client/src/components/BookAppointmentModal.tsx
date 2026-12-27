import React, { useEffect, useMemo, useState } from "react";
import { ApiError, appointmentApi } from "../services/api";
import type { Appointment, Doctor } from "../types";
import { AlertBanner } from "./AlertBanner";

interface BookAppointmentModalProps {
  isOpen: boolean;
  doctors: Doctor[];
  initialDoctorId?: string;
  onClose: () => void;
  onBooked: (appointment: Appointment) => void;
}

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const DEFAULT_SLOTS = [
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "16:00",
];

const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const getTodayLocalYMD = (): string => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const getWeekdayFromYMD = (ymd: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return "";
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return DAY_NAMES[utcDate.getUTCDay()] || "";
};

export const BookAppointmentModal: React.FC<BookAppointmentModalProps> = ({
  isOpen,
  doctors,
  initialDoctorId,
  onClose,
  onBooked,
}) => {
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<string[] | undefined>(undefined);

  const todayYMD = getTodayLocalYMD();

  useEffect(() => {
    if (!isOpen) return;
    setSelectedDoctorId(initialDoctorId || doctors[0]?._id || "");
    setAppointmentDate("");
    setTimeSlot("");
    setReason("");
    setNotes("");
    setStep("edit");
    setError("");
    setErrorDetails(undefined);
  }, [isOpen, initialDoctorId, doctors]);

  const selectedDoctor = useMemo(
    () => doctors.find((doc) => doc._id === selectedDoctorId) || null,
    [doctors, selectedDoctorId]
  );

  const slotOptions = useMemo(() => {
    if (selectedDoctor && selectedDoctor.availableSlots.length > 0) {
      return selectedDoctor.availableSlots;
    }
    return DEFAULT_SLOTS;
  }, [selectedDoctor]);

  const selectedWeekday = useMemo(
    () => (appointmentDate ? getWeekdayFromYMD(appointmentDate) : ""),
    [appointmentDate]
  );

  const handleDoctorChange = (doctorId: string) => {
    setSelectedDoctorId(doctorId);
    setTimeSlot("");
    setError("");
  };

  const validateForm = (): string | null => {
    if (!selectedDoctor) {
      return "Please select an available doctor.";
    }
    if (!appointmentDate) {
      return "Please select an appointment date.";
    }
    if (appointmentDate < todayYMD) {
      return "Appointment date cannot be in the past.";
    }
    if (
      selectedDoctor.availableDays.length > 0 &&
      selectedWeekday &&
      !selectedDoctor.availableDays.includes(selectedWeekday)
    ) {
      return `Dr. ${selectedDoctor.user.name} is not available on ${selectedWeekday}. Available days: ${selectedDoctor.availableDays.join(", ")}.`;
    }
    if (!TIME_SLOT_REGEX.test(timeSlot.trim())) {
      return "Please select or enter a valid time slot in 24-hour HH:MM format.";
    }
    if (appointmentDate === todayYMD) {
      const [hours, mins] = timeSlot.split(":").map(Number);
      const now = new Date();
      if (hours * 60 + mins <= now.getHours() * 60 + now.getMinutes()) {
        return "Appointment time slot cannot be in the past.";
      }
    }
    if (reason.trim().length < 3) {
      return "Please enter a reason for your visit (at least 3 characters).";
    }
    return null;
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setErrorDetails(undefined);
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    setStep("review");
  };

  const handleConfirmBooking = async () => {
    if (!selectedDoctor) return;
    setError("");
    setErrorDetails(undefined);
    setSubmitting(true);

    try {
      const res = await appointmentApi.book({
        doctor: selectedDoctor._id,
        appointmentDate,
        timeSlot: timeSlot.trim(),
        reason: reason.trim(),
        notes: notes.trim() || undefined,
      });
      onBooked(res.data);
    } catch (err) {
      setStep("edit");
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorDetails(err.errors);
      } else {
        setError("Failed to book appointment. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="booking-title">
      <div className="card modal-card modal-card-lg">
        <div className="modal-header">
          <div>
            <h2 id="booking-title">
              {step === "edit" ? "Book an Appointment" : "Review & Confirm Booking"}
            </h2>
            <p className="muted">
              {step === "edit"
                ? "Choose a date, available time slot, and reason for your consultation."
                : "Please review your appointment details before submitting."}
            </p>
          </div>
          <button
            type="button"
            className="alert-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close booking dialog"
          >
            &times;
          </button>
        </div>

        {error && (
          <AlertBanner
            type="error"
            message={error}
            details={errorDetails}
            onClose={() => setError("")}
          />
        )}

        {doctors.length === 0 ? (
          <div className="empty-state">
            <p>No active, available doctors are currently available for booking.</p>
          </div>
        ) : step === "edit" ? (
          <form onSubmit={handleProceedToReview} className="form-stack" noValidate>
            <div className="form-field">
              <label htmlFor="book-doctor">Select Doctor</label>
              <select
                id="book-doctor"
                value={selectedDoctorId}
                onChange={(e) => handleDoctorChange(e.target.value)}
                required
              >
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.user.name} — {doc.department.name} ({doc.specialization})
                  </option>
                ))}
              </select>
            </div>

            {selectedDoctor && (
              <div className="booking-doctor-summary">
                <div>
                  <span className="muted">Department</span>
                  <strong>{selectedDoctor.department.name}</strong>
                </div>
                <div>
                  <span className="muted">Consultation Fee</span>
                  <strong>${selectedDoctor.consultationFee}</strong>
                </div>
                <div>
                  <span className="muted">Available Days</span>
                  <strong>
                    {selectedDoctor.availableDays.length > 0
                      ? selectedDoctor.availableDays.join(", ")
                      : "Any day"}
                  </strong>
                </div>
              </div>
            )}

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="book-date">Appointment Date</label>
                <input
                  id="book-date"
                  type="date"
                  min={todayYMD}
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  required
                />
                {selectedWeekday && (
                  <span className="field-hint">Selected day: {selectedWeekday}</span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="book-slot">Time Slot (24h HH:MM)</label>
                {selectedDoctor && selectedDoctor.availableSlots.length > 0 ? (
                  <select
                    id="book-slot"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    required
                  >
                    <option value="">Choose a time slot</option>
                    {slotOptions.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="slot-input-group">
                    <div className="slot-chips">
                      {slotOptions.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          className={`slot-chip ${timeSlot === slot ? "active" : ""}`}
                          onClick={() => setTimeSlot(slot)}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                    <input
                      id="book-slot"
                      type="text"
                      placeholder="Or enter HH:MM (e.g. 10:30)"
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="book-reason">Reason for Appointment</label>
              <input
                id="book-reason"
                type="text"
                minLength={3}
                maxLength={500}
                placeholder="e.g. Routine checkup or follow-up consultation"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="book-notes">Additional Notes (Optional)</label>
              <textarea
                id="book-notes"
                rows={3}
                maxLength={1000}
                placeholder="Any symptoms or context for the doctor"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Review Booking
              </button>
            </div>
          </form>
        ) : (
          <div className="review-box">
            <dl className="detail-list">
              <div className="detail-row">
                <dt>Doctor</dt>
                <dd>{selectedDoctor?.user.name}</dd>
              </div>
              <div className="detail-row">
                <dt>Department</dt>
                <dd>{selectedDoctor?.department.name}</dd>
              </div>
              <div className="detail-row">
                <dt>Consultation Fee</dt>
                <dd>${selectedDoctor?.consultationFee}</dd>
              </div>
              <div className="detail-row">
                <dt>Date</dt>
                <dd>
                  {appointmentDate} ({selectedWeekday})
                </dd>
              </div>
              <div className="detail-row">
                <dt>Time Slot</dt>
                <dd>{timeSlot}</dd>
              </div>
              <div className="detail-row">
                <dt>Reason</dt>
                <dd>{reason.trim()}</dd>
              </div>
              {notes.trim() && (
                <div className="detail-row">
                  <dt>Notes</dt>
                  <dd>{notes.trim()}</dd>
                </div>
              )}
            </dl>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setStep("edit")}
                disabled={submitting}
              >
                Edit Details
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmBooking}
                disabled={submitting}
              >
                {submitting ? "Booking..." : "Confirm Appointment"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
