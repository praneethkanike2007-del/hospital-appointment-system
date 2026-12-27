import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertBanner } from "../components/AlertBanner";
import { StatusBadge } from "../components/StatusBadge";
import { getDashboardPath, useAuth } from "../context/AuthContext";
import { departmentApi, doctorApi, healthApi } from "../services/api";
import type { Department, Doctor, HealthResponse } from "../types";

export const HomePage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    let active = true;

    const loadOverview = async () => {
      setLoading(true);
      setError("");
      try {
        const [healthRes, deptRes, docRes] = await Promise.all([
          healthApi.check(),
          departmentApi.getAll({ isActive: true }),
          doctorApi.getAll({ isAvailable: true }),
        ]);

        if (!active) return;
        setHealth(healthRes);
        setDepartments(deptRes.data);
        setDoctors(docRes.data.filter((doc) => doc.user?.isActive !== false));
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : "Unable to load hospital directory right now.";
        setError(message);
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadOverview();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="home-page">
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-content">
            <span className="hero-eyebrow">Hospital Appointment Management System</span>
            <h1>Coordinated care, transparent scheduling, and zero double-bookings.</h1>
            <p className="hero-subtitle">
              Browse active medical departments, review doctor availability, and book verified
              appointment slots with real-time conflict protection.
            </p>
            <div className="hero-actions">
              {isAuthenticated && user ? (
                <Link to={getDashboardPath(user.role)} className="btn btn-primary">
                  Open {user.role.charAt(0) + user.role.slice(1).toLowerCase()} Portal
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary">
                    Register as Patient
                  </Link>
                  <Link to="/login" className="btn btn-outline">
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="card hero-status-card">
            <h2>Live System Overview</h2>
            <div className="status-rows">
              <div className="status-row">
                <span>API Server</span>
                <StatusBadge status={health?.success ? "ACTIVE" : "INACTIVE"} />
              </div>
              <div className="status-row">
                <span>Database</span>
                <strong>{health ? health.database : loading ? "Checking..." : "Unavailable"}</strong>
              </div>
              <div className="status-row">
                <span>Active Departments</span>
                <strong>{loading ? "..." : departments.length}</strong>
              </div>
              <div className="status-row">
                <span>Available Doctors</span>
                <strong>{loading ? "..." : doctors.length}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container section">
        {error && <AlertBanner type="error" message={error} />}

        <div className="section-header">
          <div>
            <h2>Medical Departments</h2>
            <p className="muted">Live active departments registered in the hospital database.</p>
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading departments...</p>
        ) : departments.length === 0 ? (
          <div className="card empty-state">
            <p>No active departments have been added yet. An Admin can create departments after signing in.</p>
          </div>
        ) : (
          <div className="card-grid">
            {departments.map((dept) => (
              <article key={dept._id} className="card">
                <div className="card-top">
                  <h3>{dept.name}</h3>
                  <StatusBadge status={dept.isActive ? "ACTIVE" : "INACTIVE"} />
                </div>
                <p className="muted">{dept.description || "General specialist services"}</p>
                {dept.location && <p className="meta-line">Location: {dept.location}</p>}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="container section">
        <div className="section-header">
          <div>
            <h2>Available Doctors</h2>
            <p className="muted">Verified specialists available for patient consultations.</p>
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading doctors...</p>
        ) : doctors.length === 0 ? (
          <div className="card empty-state">
            <p>No available doctors are currently listed. Admin can add doctors from the Admin Console.</p>
          </div>
        ) : (
          <div className="card-grid">
            {doctors.map((doc) => (
              <article key={doc._id} className="card">
                <div className="card-top">
                  <div>
                    <h3>{doc.user?.name || "Doctor"}</h3>
                    <p className="muted">{doc.specialization}</p>
                  </div>
                  <StatusBadge status={doc.isAvailable ? "ACTIVE" : "INACTIVE"} />
                </div>
                <div className="meta-stack">
                  <p>
                    <strong>Department:</strong> {doc.department?.name || "Unassigned"}
                  </p>
                  {doc.qualification && (
                    <p>
                      <strong>Qualification:</strong> {doc.qualification}
                    </p>
                  )}
                  <p>
                    <strong>Consultation Fee:</strong> ${doc.consultationFee}
                  </p>
                  <p>
                    <strong>Schedule:</strong>{" "}
                    {doc.availableDays.length > 0 ? doc.availableDays.join(", ") : "Flexible"}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
