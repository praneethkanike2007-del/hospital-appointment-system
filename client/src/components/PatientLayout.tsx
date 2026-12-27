import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { StatusBadge } from "./StatusBadge";

interface PatientLayoutProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const PatientLayout: React.FC<PatientLayoutProps> = ({
  title,
  subtitle,
  actions,
  children,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="container section">
      <div className="dashboard-header">
        <div>
          <div className="portal-title-row">
            <h1>{title}</h1>
            {user && <StatusBadge status={user.role} />}
          </div>
          {subtitle && <p className="muted portal-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="portal-actions">{actions}</div>}
      </div>

      <nav className="subnav" aria-label="Patient Portal Navigation">
        <NavLink
          to="/patient"
          end
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Dashboard
        </NavLink>
        <NavLink
          to="/patient/doctors"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Browse Doctors
        </NavLink>
        <NavLink
          to="/patient/appointments"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          My Appointments
        </NavLink>
        <NavLink
          to="/patient/profile"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          My Profile
        </NavLink>
        <button type="button" className="subnav-link subnav-logout" onClick={handleLogout}>
          Logout
        </button>
      </nav>

      {children}
    </div>
  );
};
