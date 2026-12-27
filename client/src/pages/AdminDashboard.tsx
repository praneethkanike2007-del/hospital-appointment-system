import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "../components/AdminLayout";
import { AlertBanner } from "../components/AlertBanner";
import { StatCard } from "../components/StatCard";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  appointmentApi,
  departmentApi,
  doctorApi,
  patientApi,
} from "../services/api";
import type { Appointment } from "../types";
import { formatAppointmentDate } from "../utils/date";

interface OverviewCounts {
  patients: number;
  doctors: number;
  departments: number;
  totalAppointments: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
}

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [counts, setCounts] = useState<OverviewCounts>({
    patients: 0,
    doctors: 0,
    departments: 0,
    totalAppointments: 0,
    pending: 0,
    confirmed: 0,
    completed: 0,
    cancelled: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [patientsRes, doctorsRes, departmentsRes, appointmentsRes] = await Promise.all([
        patientApi.getAll(),
        doctorApi.getAll(),
        departmentApi.getAll(),
        appointmentApi.getAll(),
      ]);

      const appts = appointmentsRes.data;
      setAppointments(appts);
      setCounts({
        patients: patientsRes.data.length,
        doctors: doctorsRes.data.length,
        departments: departmentsRes.data.length,
        totalAppointments: appts.length,
        pending: appts.filter((a) => a.status === "PENDING").length,
        confirmed: appts.filter((a) => a.status === "CONFIRMED").length,
        completed: appts.filter((a) => a.status === "COMPLETED").length,
        cancelled: appts.filter((a) => a.status === "CANCELLED").length,
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to load hospital summary statistics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const recentAppointments = useMemo(() => {
    return [...appointments]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);
  }, [appointments]);

  return (
    <AdminLayout
      title={`Welcome, ${user?.name || "System Admin"}`}
      subtitle="Hospital-wide overview of patients, doctors, departments, and appointments."
      actions={
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => void loadOverview()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh Stats"}
        </button>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}

      <div className="stats-grid">
        <StatCard label="Total Patients" value={loading ? "..." : counts.patients} tone="info" />
        <StatCard label="Total Doctors" value={loading ? "..." : counts.doctors} tone="info" />
        <StatCard
          label="Total Departments"
          value={loading ? "..." : counts.departments}
          tone="info"
        />
        <StatCard
          label="Total Appointments"
          value={loading ? "..." : counts.totalAppointments}
          tone="default"
        />
        <StatCard label="Pending" value={loading ? "..." : counts.pending} tone="warning" />
        <StatCard label="Confirmed" value={loading ? "..." : counts.confirmed} tone="success" />
        <StatCard label="Completed" value={loading ? "..." : counts.completed} tone="success" />
        <StatCard label="Cancelled" value={loading ? "..." : counts.cancelled} tone="danger" />
      </div>

      <section className="card section-card">
        <div className="card-section-header">
          <div>
            <h2>Quick Management</h2>
            <p className="muted">Jump directly to any hospital management module.</p>
          </div>
        </div>
        <div className="portal-actions">
          <Link to="/admin/doctors" className="btn btn-primary btn-sm">
            Manage Doctors
          </Link>
          <Link to="/admin/departments" className="btn btn-outline btn-sm">
            Manage Departments
          </Link>
          <Link to="/admin/patients" className="btn btn-outline btn-sm">
            Manage Patients
          </Link>
          <Link to="/admin/appointments" className="btn btn-outline btn-sm">
            Manage Appointments
          </Link>
        </div>
      </section>

      <section className="card section-card">
        <div className="card-section-header">
          <div>
            <h2>Recent Appointments</h2>
            <p className="muted">Latest consultations booked across the hospital.</p>
          </div>
          <Link to="/admin/appointments" className="btn btn-outline btn-sm">
            View All Appointments
          </Link>
        </div>

        {loading ? (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading recent appointments...</span>
          </div>
        ) : recentAppointments.length === 0 ? (
          <div className="empty-state">
            <p>No appointments have been booked in the system yet.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentAppointments.map((appt) => (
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
      </section>
    </AdminLayout>
  );
};
