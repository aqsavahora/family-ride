import React, { useState } from "react";
import { api } from "../api.js";

// Deliberately requires a second tap to confirm — a bare button that fires
// instantly is too easy to hit by accident, and an accidental SOS still
// alerts a parent, which is its own kind of harm.
export default function SosButton({ rideId, onTriggered, label = "🆘 EMERGENCY" }) {
  const [confirming, setConfirming] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function confirmSend() {
    setBusy(true);
    setError(null);
    try {
      await api.triggerEmergency(rideId, notes.trim() || undefined);
      setConfirming(false);
      setNotes("");
      onTriggered?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button className="sos-button" onClick={() => setConfirming(true)}>
        {label}
      </button>
    );
  }

  return (
    <div className="sos-confirm">
      <div className="sos-confirm-title">Send an emergency alert now?</div>
      <p className="muted">This immediately notifies the parent on this ride.</p>
      <input
        placeholder="Optional: what's happening? (optional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      {error && <div className="error">{error}</div>}
      <div className="sos-confirm-actions">
        <button className="sos-button" onClick={confirmSend} disabled={busy}>
          {busy ? "Sending…" : "Yes, send SOS"}
        </button>
        <button className="link-button" onClick={() => setConfirming(false)} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}
