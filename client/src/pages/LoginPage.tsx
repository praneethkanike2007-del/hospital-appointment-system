import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertBanner } from "../components/AlertBanner";
import { getDashboardPath, useAuth } from "../context/AuthContext";
import { ApiError } from "../services/api";

export const LoginPage: React.FC = () => {
  const { login, isAuthenticated, isLoading, user, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<string[] | undefined>(undefined);

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      navigate(getDashboardPath(user.role), { replace: true });
    }
  }, [isLoading, isAuthenticated, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setErrorDetails(undefined);
    clearSessionNotice();

    if (!email.trim() || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      const loggedInUser = await login(email.trim(), password);
      navigate(getDashboardPath(loggedInUser.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorDetails(err.errors);
      } else {
        setError("Unable to sign in. Please check your connection and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container auth-page">
      <div className="card auth-card">
        <div className="auth-header">
          <h1>Sign In</h1>
          <p className="muted">
            Common login for Patients, Doctors, and Administrators. You will be redirected to your
            role portal automatically.
          </p>
        </div>

        {sessionNotice && (
          <AlertBanner type="info" message={sessionNotice} onClose={clearSessionNotice} />
        )}
        {error && (
          <AlertBanner
            type="error"
            message={error}
            details={errorDetails}
            onClose={() => setError("")}
          />
        )}

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div className="form-field">
            <label htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <p className="auth-footer">
          New patient? <Link to="/register">Create a patient account</Link>
        </p>
      </div>
    </div>
  );
};
