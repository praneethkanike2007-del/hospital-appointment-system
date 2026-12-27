import React, { useEffect, useState } from "react";
import { AlertBanner } from "../components/AlertBanner";
import { PatientLayout } from "../components/PatientLayout";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { ApiError, authApi } from "../services/api";
import { formatTimestamp } from "../utils/date";

export const PatientProfilePage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<string[] | undefined>(undefined);
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone || "");
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setErrorDetails(undefined);
    setSuccess("");

    if (name.trim().length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    if (phone.trim().length > 20) {
      setError("Phone number cannot exceed 20 characters.");
      return;
    }

    setSaving(true);
    try {
      await authApi.updateMe({
        name: name.trim(),
        phone: phone.trim(),
      });
      await refreshProfile();
      setSuccess("Your profile information has been updated.");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorDetails(err.errors);
      } else {
        setError("Failed to update profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <PatientLayout
      title="My Profile"
      subtitle="View your patient account details and update your permitted contact information."
    >
      <div className="profile-grid">
        <section className="card">
          <h2>Edit Contact Information</h2>
          <p className="muted">Only your display name and phone number can be modified here.</p>

          {error && (
            <AlertBanner
              type="error"
              message={error}
              details={errorDetails}
              onClose={() => setError("")}
            />
          )}
          {success && (
            <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />
          )}

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            <div className="form-field">
              <label htmlFor="profile-name">Full Name</label>
              <input
                id="profile-name"
                type="text"
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="profile-phone">Phone Number</label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={20}
                placeholder="e.g. 555-0199"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="profile-email">Email Address (Read-only)</label>
              <input id="profile-email" type="email" value={user?.email || ""} disabled />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving Changes..." : "Save Profile"}
            </button>
          </form>
        </section>

        <section className="card">
          <h2>Account Information</h2>
          <p className="muted">Account role and status are managed by system policy.</p>

          <dl className="detail-list">
            <div className="detail-row">
              <dt>Role</dt>
              <dd>{user && <StatusBadge status={user.role} />}</dd>
            </div>
            <div className="detail-row">
              <dt>Account Status</dt>
              <dd>
                <StatusBadge status={user?.isActive ? "ACTIVE" : "INACTIVE"} />
              </dd>
            </div>
            <div className="detail-row">
              <dt>Email</dt>
              <dd>{user?.email || "—"}</dd>
            </div>
            <div className="detail-row">
              <dt>Member Since</dt>
              <dd>{user?.createdAt ? formatTimestamp(user.createdAt) : "—"}</dd>
            </div>
          </dl>
        </section>
      </div>
    </PatientLayout>
  );
};
