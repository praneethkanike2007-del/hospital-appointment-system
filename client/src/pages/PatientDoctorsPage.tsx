import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertBanner } from "../components/AlertBanner";
import { BookAppointmentModal } from "../components/BookAppointmentModal";
import { PatientLayout } from "../components/PatientLayout";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, departmentApi, doctorApi } from "../services/api";
import type { Appointment, Department, Doctor } from "../types";
import { formatAppointmentDate } from "../utils/date";

export const PatientDoctorsPage: React.FC = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bookedAppointment, setBookedAppointment] = useState<Appointment | null>(null);
  const [bookingDoctorId, setBookingDoctorId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadDepartments = async () => {
      try {
        const res = await departmentApi.getAll({ isActive: true });
        if (active) setDepartments(res.data);
      } catch {
        // Handled when loading doctors
      }
    };
    void loadDepartments();
    return () => {
      active = false;
    };
  }, []);

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await doctorApi.getAll({
        isAvailable: true,
        department: selectedDepartment || undefined,
        search: appliedSearch || undefined,
      });

      const activeDoctors = res.data.filter(
        (doc) =>
          doc.isAvailable &&
          doc.user?.isActive !== false &&
          doc.department?.isActive !== false
      );
      setDoctors(activeDoctors);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load available doctors.");
    } finally {
      setLoading(false);
    }
  }, [selectedDepartment, appliedSearch]);

  useEffect(() => {
    void loadDoctors();
  }, [loadDoctors]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchTerm.trim());
  };

  const handleResetFilters = () => {
    setSelectedDepartment("");
    setSearchTerm("");
    setAppliedSearch("");
  };

  const handleBooked = (appointment: Appointment) => {
    setBookingDoctorId(null);
    setBookedAppointment(appointment);
  };

  return (
    <PatientLayout
      title="Browse Doctors"
      subtitle="Explore active specialists, schedules, consultation fees, and book an appointment."
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}

      {bookedAppointment && (
        <div className="alert alert-success" role="status">
          <div className="alert-body">
            <p className="alert-message">
              Appointment booked with {bookedAppointment.doctor?.user?.name} for{" "}
              {formatAppointmentDate(bookedAppointment.appointmentDate)} at{" "}
              {bookedAppointment.timeSlot}. Status: <strong>{bookedAppointment.status}</strong>.
            </p>
            <div className="alert-inline-actions">
              <Link to="/patient/appointments" className="btn btn-primary btn-sm">
                View in My Appointments
              </Link>
            </div>
          </div>
          <button
            type="button"
            className="alert-close"
            onClick={() => setBookedAppointment(null)}
            aria-label="Dismiss success message"
          >
            &times;
          </button>
        </div>
      )}

      <div className="card filter-bar">
        <form onSubmit={handleSearchSubmit} className="filter-form">
          <div className="form-field filter-grow">
            <label htmlFor="doctor-search">Search Doctors</label>
            <input
              id="doctor-search"
              type="text"
              placeholder="Search by doctor name, specialization, or department..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="form-field filter-select">
            <label htmlFor="doctor-department">Department</label>
            <select
              id="doctor-department"
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
            >
              <option value="">All Departments</option>
              {departments.map((dept) => (
                <option key={dept._id} value={dept._id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-buttons">
            <button type="submit" className="btn btn-primary">
              Search
            </button>
            {(selectedDepartment || appliedSearch || searchTerm) && (
              <button type="button" className="btn btn-outline" onClick={handleResetFilters}>
                Clear
              </button>
            )}
          </div>
        </form>
      </div>

      {loading ? (
        <div className="card inline-loading">
          <div className="spinner" aria-hidden="true" />
          <span>Loading available doctors...</span>
        </div>
      ) : doctors.length === 0 ? (
        <div className="card empty-state">
          <p>No active, available doctors match your current search or department filter.</p>
          {(selectedDepartment || appliedSearch) && (
            <button type="button" className="btn btn-outline btn-sm" onClick={handleResetFilters}>
              Show All Available Doctors
            </button>
          )}
        </div>
      ) : (
        <div className="card-grid">
          {doctors.map((doc) => (
            <article key={doc._id} className="card doctor-card">
              <div className="card-top">
                <div>
                  <h3>{doc.user.name}</h3>
                  <p className="muted">{doc.specialization}</p>
                </div>
                <StatusBadge status={doc.isAvailable ? "ACTIVE" : "INACTIVE"} />
              </div>

              <div className="meta-stack">
                <p>
                  <strong>Department:</strong> {doc.department.name}
                </p>
                <p>
                  <strong>Qualification:</strong> {doc.qualification || "Not specified"}
                </p>
                <p>
                  <strong>Experience:</strong> {doc.experienceYears}{" "}
                  {doc.experienceYears === 1 ? "year" : "years"}
                </p>
                <p>
                  <strong>Consultation Fee:</strong> ${doc.consultationFee}
                </p>
                <p>
                  <strong>Available Days:</strong>{" "}
                  {doc.availableDays.length > 0 ? doc.availableDays.join(", ") : "Any day"}
                </p>
                <p>
                  <strong>Time Slots:</strong>{" "}
                  {doc.availableSlots.length > 0
                    ? doc.availableSlots.join(", ")
                    : "Flexible (24h HH:MM)"}
                </p>
                {doc.bio && <p className="doctor-bio">{doc.bio}</p>}
              </div>

              <div className="card-footer-action">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() => setBookingDoctorId(doc._id)}
                >
                  Book Appointment
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <BookAppointmentModal
        isOpen={Boolean(bookingDoctorId)}
        doctors={doctors}
        initialDoctorId={bookingDoctorId || undefined}
        onClose={() => setBookingDoctorId(null)}
        onBooked={handleBooked}
      />
    </PatientLayout>
  );
};
