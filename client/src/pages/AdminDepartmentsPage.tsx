import React, { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../components/AdminLayout";
import { AlertBanner } from "../components/AlertBanner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";
import { ApiError, departmentApi } from "../services/api";
import type { Department, Doctor } from "../types";
import { formatTimestamp } from "../utils/date";

export const AdminDepartmentsPage: React.FC = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // View details modal state
  const [detailData, setDetailData] = useState<{
    department: Department;
    doctors: Doctor[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await departmentApi.getAll({
        search: appliedSearch || undefined,
        isActive: activeFilter === "" ? undefined : activeFilter === "true",
      });
      setDepartments(res.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load departments.");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, activeFilter]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const openCreateModal = () => {
    setEditingDept(null);
    setName("");
    setDescription("");
    setLocation("");
    setIsActive(true);
    setFormError("");
    setFormOpen(true);
  };

  const openEditModal = (dept: Department) => {
    setEditingDept(dept);
    setName(dept.name);
    setDescription(dept.description || "");
    setLocation(dept.location || "");
    setIsActive(dept.isActive);
    setFormError("");
    setFormOpen(true);
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setError("");
    setSuccess("");

    if (name.trim().length < 2) {
      setFormError("Department name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      if (editingDept) {
        await departmentApi.update(editingDept._id, {
          name: name.trim(),
          description: description.trim(),
          location: location.trim(),
          isActive,
        });
        setSuccess(`Department "${name.trim()}" updated successfully.`);
      } else {
        await departmentApi.create({
          name: name.trim(),
          description: description.trim(),
          location: location.trim(),
          isActive,
        });
        setSuccess(`Department "${name.trim()}" created successfully.`);
      }
      setFormOpen(false);
      await loadDepartments();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Unable to save department.");
    } finally {
      setSaving(false);
    }
  };

  const handleViewDetails = async (deptId: string) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailData(null);
    setError("");
    try {
      const res = await departmentApi.getById(deptId);
      setDetailData(res.data);
    } catch (err) {
      setDetailOpen(false);
      setError(err instanceof ApiError ? err.message : "Unable to load department details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    setSuccess("");
    try {
      await departmentApi.remove(deleteTarget._id);
      setSuccess(`Department "${deleteTarget.name}" deleted successfully.`);
      setDeleteTarget(null);
      await loadDepartments();
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof ApiError ? err.message : "Unable to delete department.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="Department Management"
      subtitle="Create, inspect, update, and safely remove hospital departments."
      actions={
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          + Add Department
        </button>
      }
    >
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="card filter-bar">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchInput.trim());
          }}
          className="filter-form"
        >
          <div className="form-field filter-grow">
            <label htmlFor="dept-search">Search Departments</label>
            <input
              id="dept-search"
              type="text"
              placeholder="Search by department name or description..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="form-field filter-select">
            <label htmlFor="dept-status-filter">Status</label>
            <select
              id="dept-status-filter"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as "" | "true" | "false")}
            >
              <option value="">All Statuses</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
          </div>

          <div className="filter-buttons">
            <button type="submit" className="btn btn-primary">
              Search
            </button>
            {(appliedSearch || searchInput || activeFilter) && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearchInput("");
                  setAppliedSearch("");
                  setActiveFilter("");
                }}
              >
                Clear
              </button>
            )}
          </div>
        </form>
      </div>

      <section className="card">
        {loading ? (
          <div className="inline-loading">
            <div className="spinner" aria-hidden="true" />
            <span>Loading departments...</span>
          </div>
        ) : departments.length === 0 ? (
          <div className="empty-state">
            <p>No departments match your current filter.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((dept) => (
                  <tr key={dept._id}>
                    <td>
                      <strong>{dept.name}</strong>
                    </td>
                    <td className="reason-cell">{dept.description || "—"}</td>
                    <td>{dept.location || "—"}</td>
                    <td>
                      <StatusBadge status={dept.isActive ? "ACTIVE" : "INACTIVE"} />
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => void handleViewDetails(dept._id)}
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openEditModal(dept)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => setDeleteTarget(dept)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="dept-form-title">
          <div className="card modal-card">
            <div className="modal-header">
              <div>
                <h2 id="dept-form-title">
                  {editingDept ? "Edit Department" : "Create Department"}
                </h2>
                <p className="muted">Department names must be unique across the hospital.</p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setFormOpen(false)}
                disabled={saving}
                aria-label="Close department dialog"
              >
                &times;
              </button>
            </div>

            {formError && (
              <AlertBanner type="error" message={formError} onClose={() => setFormError("")} />
            )}

            <form onSubmit={handleSaveDepartment} className="form-stack" noValidate>
              <div className="form-field">
                <label htmlFor="dept-name">Department Name</label>
                <input
                  id="dept-name"
                  type="text"
                  minLength={2}
                  maxLength={100}
                  placeholder="e.g. Cardiology"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="dept-location">Location (Optional)</label>
                <input
                  id="dept-location"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Building A, Floor 2"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="dept-desc">Description (Optional)</label>
                <textarea
                  id="dept-desc"
                  rows={3}
                  maxLength={500}
                  placeholder="Brief overview of services provided"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Department is Active</span>
              </label>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setFormOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : editingDept ? "Save Changes" : "Create Department"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="dept-detail-title">
          <div className="card modal-card modal-card-lg">
            <div className="modal-header">
              <div>
                <h2 id="dept-detail-title">Department Details</h2>
                <p className="muted">Department profile and assigned specialists</p>
              </div>
              <button
                type="button"
                className="alert-close"
                onClick={() => setDetailOpen(false)}
                aria-label="Close department details"
              >
                &times;
              </button>
            </div>

            {loadingDetail ? (
              <div className="inline-loading">
                <div className="spinner" aria-hidden="true" />
                <span>Loading department details...</span>
              </div>
            ) : (
              detailData && (
                <>
                  <dl className="detail-list">
                    <div className="detail-row">
                      <dt>Name</dt>
                      <dd>{detailData.department.name}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Status</dt>
                      <dd>
                        <StatusBadge
                          status={detailData.department.isActive ? "ACTIVE" : "INACTIVE"}
                        />
                      </dd>
                    </div>
                    <div className="detail-row">
                      <dt>Location</dt>
                      <dd>{detailData.department.location || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Description</dt>
                      <dd>{detailData.department.description || "—"}</dd>
                    </div>
                    <div className="detail-row">
                      <dt>Created On</dt>
                      <dd>{formatTimestamp(detailData.department.createdAt)}</dd>
                    </div>
                  </dl>

                  <div className="detail-subsection">
                    <h3>Assigned Doctors ({detailData.doctors.length})</h3>
                    {detailData.doctors.length === 0 ? (
                      <p className="muted">No doctors are currently assigned to this department.</p>
                    ) : (
                      <ul className="simple-list">
                        {detailData.doctors.map((doc) => (
                          <li key={doc._id}>
                            <strong>{doc.user?.name || "Doctor"}</strong> — {doc.specialization} (
                            {doc.user?.email})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="modal-actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setDetailOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Department"
        message={
          deleteTarget
            ? `Delete department "${deleteTarget.name}"? Note: Backend rules block deletion if doctors are still assigned to it.`
            : ""
        }
        confirmLabel="Yes, Delete Department"
        confirmVariant="danger"
        isSubmitting={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
};
