import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { StatusBadge } from "./StatusBadge";

interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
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

      <nav className="subnav" aria-label="Admin Console Navigation">
        <NavLink
          to="/admin"
          end
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Overview
        </NavLink>
        <NavLink
          to="/admin/doctors"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Doctors
        </NavLink>
        <NavLink
          to="/admin/departments"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Departments
        </NavLink>
        <NavLink
          to="/admin/patients"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Patients
        </NavLink>
        <NavLink
          to="/admin/appointments"
          className={({ isActive }) => `subnav-link ${isActive ? "active" : ""}`}
        >
          Appointments
        </NavLink>
        <button type="button" className="subnav-link subnav-logout" onClick={handleLogout}>
          Logout
        </button>
      </nav>

      {children}
    </div>
  );
};
