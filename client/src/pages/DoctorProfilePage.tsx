import React, { useCallback, useEffect, useState } from "react";
import { AlertBanner } from "../components/AlertBanner";
import { DoctorLayout } from "../components/DoctorLayout";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { ApiError, doctorApi } from "../services/api";
import type { Doctor } from "../types";
import { formatTimestamp } from "../utils/date";

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const DoctorProfilePage: React.FC = () => {
  const { refreshProfile } = useAuth();

  const [profile, setProfile] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState<string[] | undefined>(undefined);
  const [success, setSuccess] = useState("");

  // Editable fields permitted by PUT /api/doctors/me
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [qualification, setQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState("0");
  const [consultationFee, setConsultationFee] = useState("0");
  const [availableDays, setAvailableDays] = useState<string[]>([]);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [newSlot, setNewSlot] = useState("");
  const [bio, setBio] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);

  const hydrateForm = (doc: Doctor) => {
    setProfile(doc);
    setName(doc.user?.name || "");
    setPhone(doc.user?.phone || "");
    setQualification(doc.qualification || "");
    setExperienceYears(String(doc.experienceYears ?? 0));
    setConsultationFee(String(doc.consultationFee ?? 0));
    setAvailableDays(Array.isArray(doc.availableDays) ? doc.availableDays : []);
    setAvailableSlots(Array.isArray(doc.availableSlots) ? doc.availableSlots : []);
    setBio(doc.bio || "");
    setIsAvailable(Boolean(doc.isAvailable));
  };

  const loadMyProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await doctorApi.getMe();
      hydrateForm(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load doctor profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMyProfile();
  }, [loadMyProfile]);

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day]
    );
  };

  const handleAddSlot = () => {
    setError("");
    const trimmed = newSlot.trim();
    if (!TIME_SLOT_REGEX.test(trimmed)) {
      setError("Time slot must be in 24-hour HH:MM format (e.g. 09:30 or 14:00).");
      return;
    }
    if (availableSlots.includes(trimmed)) {
      setError(`Time slot ${trimmed} is already added.`);
      return;
    }
    setAvailableSlots((prev) => [...prev, trimmed].sort());
    setNewSlot("");
  };

  const handleRemoveSlot = (slot: string) => {
    setAvailableSlots((prev) => prev.filter((s) => s !== slot));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setErrorDetails(undefined);
    setSuccess("");

    if (name.trim().length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    const expNum = Number(experienceYears);
    if (Number.isNaN(expNum) || expNum < 0 || expNum > 70) {
      setError("Experience years must be between 0 and 70.");
      return;
    }
    const feeNum = Number(consultationFee);
    if (Number.isNaN(feeNum) || feeNum < 0) {
      setError("Consultation fee cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      const res = await doctorApi.updateMe({
        name: name.trim(),
        phone: phone.trim(),
        qualification: qualification.trim(),
        experienceYears: expNum,
        consultationFee: feeNum,
        availableDays,
        availableSlots,
        bio: bio.trim(),
        isAvailable,
      });
      hydrateForm(res.data);
      await refreshProfile();
      setSuccess("Your doctor profile has been updated.");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorDetails(err.errors);
      } else {
        setError("Unable to update doctor profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <DoctorLayout
      title="My Profile"
      subtitle="View your hospital profile and update fields permitted by PUT /api/doctors/me."
    >
      {loading ? (
        <div className="card inline-loading">
          <div className="spinner" aria-hidden="true" />
          <span>Loading your doctor profile...</span>
        </div>
      ) : (
        <div className="profile-grid">
          <section className="card">
            <h2>Edit Profile &amp; Availability</h2>
            <p className="muted">
              Update your contact details, consultation settings, and working schedule.
            </p>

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
              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="doc-name">Full Name</label>
                  <input
                    id="doc-name"
                    type="text"
                    minLength={2}
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="doc-phone">Phone Number</label>
                  <input
                    id="doc-phone"
                    type="tel"
                    maxLength={20}
                    placeholder="e.g. 555-0201"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="doc-qualification">Qualification</label>
                <input
                  id="doc-qualification"
                  type="text"
                  maxLength={200}
                  placeholder="e.g. MD, FACC"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                />
              </div>

              <div className="form-row-2">
                <div className="form-field">
                  <label htmlFor="doc-exp">Experience (Years)</label>
                  <input
                    id="doc-exp"
                    type="number"
                    min={0}
                    max={70}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="doc-fee">Consultation Fee ($)</label>
                  <input
                    id="doc-fee"
                    type="number"
                    min={0}
                    step="1"
                    value={consultationFee}
                    onChange={(e) => setConsultationFee(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-field">
                <label>Available Days (leave empty for any day)</label>
                <div className="day-chips">
                  {DAYS_OF_WEEK.map((day) => {
                    const checked = availableDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        className={`slot-chip ${checked ? "active" : ""}`}
                        onClick={() => toggleDay(day)}
                        aria-pressed={checked}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="doc-new-slot">Available Time Slots (24-hour HH:MM)</label>
                <div className="slot-add-row">
                  <input
                    id="doc-new-slot"
                    type="text"
                    placeholder="e.g. 09:30"
                    value={newSlot}
                    onChange={(e) => setNewSlot(e.target.value)}
                  />
                  <button type="button" className="btn btn-outline" onClick={handleAddSlot}>
                    Add Slot
                  </button>
                </div>
                {availableSlots.length > 0 ? (
                  <div className="day-chips">
                    {availableSlots.map((slot) => (
                      <span key={slot} className="slot-tag">
                        {slot}
                        <button
                          type="button"
                          className="slot-tag-remove"
                          onClick={() => handleRemoveSlot(slot)}
                          aria-label={`Remove slot ${slot}`}
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="muted table-sub">
                    No fixed slots set (patients can request any valid HH:MM time).
                  </span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="doc-bio">Bio</label>
                <textarea
                  id="doc-bio"
                  rows={3}
                  maxLength={1000}
                  placeholder="Short professional summary"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                />
                <span>Accepting new appointments (Profile Available)</span>
              </label>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving Profile..." : "Save Profile Changes"}
              </button>
            </form>
          </section>

          <section className="card">
            <h2>Hospital Assignment &amp; Account</h2>
            <p className="muted">
              Role, department, specialization, and account status are managed by Admins.
            </p>

            <dl className="detail-list">
              <div className="detail-row">
                <dt>Role</dt>
                <dd>{profile?.user && <StatusBadge status={profile.user.role} />}</dd>
              </div>
              <div className="detail-row">
                <dt>Account Status</dt>
                <dd>
                  <StatusBadge status={profile?.user?.isActive ? "ACTIVE" : "INACTIVE"} />
                </dd>
              </div>
              <div className="detail-row">
                <dt>Email</dt>
                <dd>{profile?.user?.email || "—"}</dd>
              </div>
              <div className="detail-row">
                <dt>Department</dt>
                <dd>
                  {profile?.department?.name || "—"}
                  {profile?.department?.location ? ` (${profile.department.location})` : ""}
                </dd>
              </div>
              <div className="detail-row">
                <dt>Specialization</dt>
                <dd>{profile?.specialization || "—"}</dd>
              </div>
              <div className="detail-row">
                <dt>Profile Availability</dt>
                <dd>
                  <StatusBadge status={profile?.isAvailable ? "ACTIVE" : "INACTIVE"} />
                </dd>
              </div>
              <div className="detail-row">
                <dt>Created On</dt>
                <dd>{profile?.createdAt ? formatTimestamp(profile.createdAt) : "—"}</dd>
              </div>
            </dl>
          </section>
        </div>
      )}
    </DoctorLayout>
  );
};
