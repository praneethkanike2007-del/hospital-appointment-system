import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { getDashboardPath, useAuth } from "../context/AuthContext";
import { StatusBadge } from "./StatusBadge";

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate("/login", { replace: true });
  };

  const dashboardPath = user ? getDashboardPath(user.role) : "/";

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark" aria-hidden="true">
            +
          </span>
          <span className="brand-text">
            MedCare <span className="brand-sub">Hospital</span>
          </span>
        </Link>

        <button
          type="button"
          className="nav-toggle"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? "Close" : "Menu"}
        </button>

        <nav className={`nav-links ${menuOpen ? "nav-links-open" : ""}`} aria-label="Main">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            onClick={() => setMenuOpen(false)}
          >
            Home
          </NavLink>

          {isAuthenticated && user ? (
            <>
              <NavLink
                to={dashboardPath}
                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                {user.role === "PATIENT" && "Patient Portal"}
                {user.role === "DOCTOR" && "Doctor Portal"}
                {user.role === "ADMIN" && "Admin Console"}
              </NavLink>

              <div className="nav-user">
                <span className="nav-user-name">{user.name}</span>
                <StatusBadge status={user.role} />
                <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Sign In
              </NavLink>
              <Link
                to="/register"
                className="btn btn-primary btn-sm"
                onClick={() => setMenuOpen(false)}
              >
                Patient Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};
