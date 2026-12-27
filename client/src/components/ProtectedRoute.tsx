import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { getDashboardPath, useAuth } from "../context/AuthContext";
import { getStoredToken } from "../services/api";
import type { UserRole } from "../types";

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const hasToken = Boolean(getStoredToken());

  if (isLoading) {
    return (
      <div className="page-center">
        <div className="card loading-card">
          <div className="spinner" aria-hidden="true" />
          <p>Verifying your session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user || !hasToken) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const portalPath = getDashboardPath(user.role);
    return (
      <div className="container auth-page">
        <div className="card auth-card">
          <h1>Access Denied (403)</h1>
          <p className="muted">
            You are currently signed in as <strong>{user.role}</strong> ({user.email}). This area
            requires {allowedRoles.join(" or ")} access.
          </p>
          <div className="hero-actions">
            <Link to={portalPath} className="btn btn-primary">
              Go to My Portal
            </Link>
            <Link to="/" className="btn btn-outline">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
