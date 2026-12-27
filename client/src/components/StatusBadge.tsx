import React from "react";
import type { AppointmentStatus, UserRole } from "../types";

interface StatusBadgeProps {
  status: AppointmentStatus | "ACTIVE" | "INACTIVE" | UserRole;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = status.toLowerCase();
  return <span className={`badge badge-${normalized}`}>{status}</span>;
};
