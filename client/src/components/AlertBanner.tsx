import React from "react";

interface AlertBannerProps {
  type: "error" | "success" | "info";
  message: string;
  details?: string[];
  onClose?: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({ type, message, details, onClose }) => {
  if (!message) return null;

  return (
    <div className={`alert alert-${type}`} role={type === "error" ? "alert" : "status"}>
      <div className="alert-body">
        <p className="alert-message">{message}</p>
        {details && details.length > 0 && (
          <ul className="alert-details">
            {details.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          className="alert-close"
          onClick={onClose}
          aria-label="Dismiss message"
        >
          &times;
        </button>
      )}
    </div>
  );
};
