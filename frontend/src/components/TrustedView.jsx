import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import RideStatusTracker from "./RideStatusTracker.jsx";
import RideMap from "./RideMap.jsx";
import Chat from "./Chat.jsx";
import DriverSafetyProfile from "./DriverSafetyProfile.jsx";
import EmergencyBanner from "./EmergencyBanner.jsx";

export default function TrustedView({ drivers }) {
  const { session } = useAuth();
  const [rides, setRides] = useState([]);
  const [error, setError] = useState(null);

  async function refresh() {
    try {
      const data = await api.listRides();
      setRides(data);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="view">
      <section className="panel">
        <h2>
          Rides shared with you {session.user.relationship ? `(${session.user.relationship})` : ""}
        </h2>
        <p className="muted" style={{ marginBottom: 14 }}>
          You have read-only access — you can see status, location, and chat with the parent,
          but can't approve or change anything.
        </p>
        {error && <div className="error">{error}</div>}
        {rides.length === 0 && (
          <p className="muted">No rides have been shared with you yet.</p>
        )}
        {rides.map((ride) => {
          const driver = drivers.find((d) => d.id === ride.driverId);
          return (
            <div className="ride-card" key={ride.id}>
              <EmergencyBanner ride={ride} canResolve={false} />
              <div className="ride-card-header">
                <div>
                  <strong>{ride.pickup}</strong> → <strong>{ride.dropoff}</strong>
                  <div className="muted">{ride.scheduledTime}</div>
                </div>
              </div>
              <RideStatusTracker status={ride.status} />
              <RideMap
                pickupCoords={ride.pickupCoords}
                dropoffCoords={ride.dropoffCoords}
                driverLocation={ride.driverLocation}
              />
              <div className="chat-row">
                <Chat rideId={ride.id} channel={`trusted:${session.user.id}`} title="Chat with parent" />
              </div>
              {driver && <DriverSafetyProfile driver={driver} />}
            </div>
          );
        })}
      </section>
    </div>
  );
}
