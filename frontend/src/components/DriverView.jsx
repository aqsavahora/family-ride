import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import RideStatusTracker from "./RideStatusTracker.jsx";
import Chat from "./Chat.jsx";
import RideMap from "./RideMap.jsx";
import EmergencyBanner from "./EmergencyBanner.jsx";
import SosButton from "./SosButton.jsx";

const NEXT_ACTION_LABEL = {
  DRIVER_ASSIGNED: "Start heading to pickup",
  DRIVER_EN_ROUTE: "Mark arrived",
  DRIVER_ARRIVED: "Confirm child picked up",
  CHILD_PICKED_UP: "Start ride",
  RIDE_IN_PROGRESS: "Confirm drop-off",
  CHILD_DROPPED_OFF: "Complete ride",
};

// Real driver apps read the phone's GPS. This is a desktop demo, so instead
// we simulate movement: step the reported location along a straight line
// from pickup to drop-off, posting each step like a real GPS ping would.
const SIMULATION_STEPS = 14;
const SIMULATION_STEP_MS = 700;

function useSimulatedDrive(rideId, pickupCoords, dropoffCoords, onTick) {
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);

  async function start() {
    if (!pickupCoords || !dropoffCoords || running) return;
    setRunning(true);
    cancelRef.current = false;

    for (let i = 1; i <= SIMULATION_STEPS; i++) {
      if (cancelRef.current) break;
      const t = i / SIMULATION_STEPS;
      const lat = pickupCoords.lat + (dropoffCoords.lat - pickupCoords.lat) * t;
      const lng = pickupCoords.lng + (dropoffCoords.lng - pickupCoords.lng) * t;
      try {
        await api.updateLocation(rideId, lat, lng);
        onTick();
      } catch {
        break;
      }
      await new Promise((r) => setTimeout(r, SIMULATION_STEP_MS));
    }
    setRunning(false);
  }

  function stop() {
    cancelRef.current = true;
    setRunning(false);
  }

  return { running, start, stop };
}

function RideCard({ ride, onAdvance }) {
  const { running, start, stop } = useSimulatedDrive(
    ride.id,
    ride.pickupCoords,
    ride.dropoffCoords,
    () => {} // ride list refreshes on its own 2s poll; no need to force one here
  );

  return (
    <div className="ride-card">
      <EmergencyBanner ride={ride} canResolve={false} />
      <div className="ride-card-header">
        <div>
          <strong>{ride.pickup}</strong> → <strong>{ride.dropoff}</strong>
        </div>
        {NEXT_ACTION_LABEL[ride.status] && (
          <button onClick={() => onAdvance(ride.id)}>{NEXT_ACTION_LABEL[ride.status]}</button>
        )}
      </div>
      <RideStatusTracker status={ride.status} />
      <RideMap
        pickupCoords={ride.pickupCoords}
        dropoffCoords={ride.dropoffCoords}
        driverLocation={ride.driverLocation}
      />
      <div className="drive-sim-row">
        {running ? (
          <button className="sim-button sim-stop" onClick={stop}>
            ⏸ Stop simulated GPS
          </button>
        ) : (
          <button className="sim-button" onClick={start}>
            ▶ Simulate driving
          </button>
        )}
        <span className="muted">
          {ride.driverLocation
            ? `Last ping: ${new Date(ride.driverLocation.updatedAt).toLocaleTimeString()}`
            : "No location reported yet"}
        </span>
      </div>
      <div className="chat-row">
        <Chat rideId={ride.id} channel="parent_driver" title="Chat with parent" />
      </div>
      <div style={{ marginTop: 12 }}>
        <SosButton rideId={ride.id} label="🆘 Report emergency" onTriggered={() => {}} />
      </div>
    </div>
  );
}

export default function DriverView() {
  const [available, setAvailable] = useState([]);
  const [mine, setMine] = useState([]);
  const [error, setError] = useState(null);

  async function refresh() {
    try {
      const [avail, myRides] = await Promise.all([
        api.listAvailableRides(),
        api.listRides(),
      ]);
      setAvailable(avail);
      setMine(myRides.filter((r) => r.status !== "RIDE_COMPLETED"));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, []);

  async function accept(id) {
    try {
      await api.assignDriver(id);
      refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  async function advance(id) {
    try {
      await api.advance(id);
      refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="view">
      <section className="panel">
        <h2>Approved rides awaiting a driver</h2>
        {error && <div className="error">{error}</div>}
        {available.length === 0 && <p className="muted">Nothing waiting right now.</p>}
        {available.map((ride) => (
          <div className="ride-card" key={ride.id}>
            <div className="ride-card-header">
              <div>
                <strong>{ride.pickup}</strong> → <strong>{ride.dropoff}</strong>
                <div className="muted">{ride.scheduledTime}</div>
              </div>
              <button onClick={() => accept(ride.id)}>Accept ride</button>
            </div>
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>Your active rides</h2>
        {mine.length === 0 && <p className="muted">No active rides.</p>}
        {mine.map((ride) => (
          <RideCard key={ride.id} ride={ride} onAdvance={advance} />
        ))}
      </section>
    </div>
  );
}
