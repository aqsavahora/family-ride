import React from "react";

const ROLE_LABEL = { child: "the child", parent: "the parent", driver: "the driver" };

export default function EmergencyBanner({ ride, canResolve, onResolve }) {
  if (!ride.emergency?.active) return null;
  const { triggeredByRole, notes, triggeredAt } = ride.emergency;

  return (
    <div className="emergency-banner">
      <div className="emergency-banner-title">🆘 Emergency reported by {ROLE_LABEL[triggeredByRole]}</div>
      {notes && <div className="emergency-banner-notes">"{notes}"</div>}
      <div className="emergency-banner-time">{new Date(triggeredAt).toLocaleTimeString()}</div>
      {canResolve && (
        <button className="emergency-resolve-button" onClick={() => onResolve(ride.id)}>
          Mark resolved
        </button>
      )}
    </div>
  );
}
