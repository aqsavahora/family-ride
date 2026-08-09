import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import RideStatusTracker from "./RideStatusTracker.jsx";
import Chat from "./Chat.jsx";
import RideMap from "./RideMap.jsx";
import EmergencyBanner from "./EmergencyBanner.jsx";
import SosButton from "./SosButton.jsx";

export default function ChildView() {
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

  async function confirm(id) {
    try {
      await api.childConfirm(id);
      refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  const activeRide = rides.find((r) => r.status !== "RIDE_COMPLETED");

  return (
    <div className="view">
      <section className="panel">
        <h2>Hi {session.user.name.split(" ")[0]} 👋</h2>
        {error && <div className="error">{error}</div>}
        {rides.length === 0 && <p className="muted">No ride requests right now.</p>}
        {rides.map((ride) => (
          <div className="ride-card" key={ride.id}>
            <EmergencyBanner ride={ride} canResolve={false} />
            <div className="ride-card-header">
              <div>
                Ride to <strong>{ride.dropoff}</strong>
                <div className="muted">{ride.scheduledTime}</div>
              </div>
              {ride.status === "REQUESTED" && (
                <button onClick={() => confirm(ride.id)}>Yes, I need this ride</button>
              )}
            </div>
            <RideStatusTracker status={ride.status} />
            <RideMap
              pickupCoords={ride.pickupCoords}
              dropoffCoords={ride.dropoffCoords}
              driverLocation={ride.driverLocation}
            />
            <div className="chat-row">
              <Chat rideId={ride.id} channel="parent_child" title="Chat with parent" />
            </div>
          </div>
        ))}

        {activeRide ? (
          <SosButton rideId={activeRide.id} onTriggered={refresh} />
        ) : (
          <p className="muted" style={{ marginTop: 16 }}>
            The emergency button appears once you have an active ride.
          </p>
        )}
      </section>
    </div>
  );
}
