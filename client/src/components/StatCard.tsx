import React from "react";

interface StatCardProps {
  label: string;
  value: number | string;
  tone?: "default" | "warning" | "success" | "danger" | "info";
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, tone = "default" }) => {
  return (
    <div className={`card stat-card stat-card-${tone}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
    </div>
  );
};
