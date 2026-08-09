import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import RideStatusTracker from "./RideStatusTracker.jsx";
import DriverSafetyProfile from "./DriverSafetyProfile.jsx";
import Chat from "./Chat.jsx";
import RideMap from "./RideMap.jsx";
import EmergencyBanner from "./EmergencyBanner.jsx";

export default function ParentView({ drivers }) {
  const [children, setChildren] = useState([]);
  const [selectedChildId, setSelectedChildId] = useState("");
  const [newChildName, setNewChildName] = useState("");
  const [justCreatedCode, setJustCreatedCode] = useState(null);
  const [rides, setRides] = useState([]);
  const [pickup, setPickup] = useState("Home — 12 Maple St");
  const [dropoff, setDropoff] = useState("Riverside Middle School");
  const [scheduledTime, setScheduledTime] = useState("4:30 PM");
  const [error, setError] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [newContactName, setNewContactName] = useState("");
  const [newContactRelationship, setNewContactRelationship] = useState("");
  const [justInvited, setJustInvited] = useState(null);

  async function refreshChildren() {
    try {
      const data = await api.listMyChildren();
      setChildren(data);
      if (!selectedChildId && data.length > 0) setSelectedChildId(data[0].id);
    } catch (e) {
      setError(e.message);
    }
  }

  async function refreshRides() {
    try {
      const data = await api.listRides();
      setRides(data);
    } catch (e) {
      setError(e.message);
    }
  }

  async function refreshContacts() {
    try {
      const data = await api.listTrustedContacts();
      setContacts(data);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    refreshChildren();
    refreshRides();
    refreshContacts();
    const t = setInterval(refreshRides, 2000);
    const tc = setInterval(refreshContacts, 2000);
    return () => {
      clearInterval(t);
      clearInterval(tc);
    };
  }, []);

  async function addChild(e) {
    e.preventDefault();
    setError(null);
    try {
      const child = await api.addChild(newChildName);
      setNewChildName("");
      setJustCreatedCode({ name: child.name, code: child.accessCode });
      refreshChildren();
    } catch (e) {
      setError(e.message);
    }
  }

  async function bookRide(e) {
    e.preventDefault();
    setError(null);
    if (!selectedChildId) {
      setError("Add a child profile first.");
      return;
    }
    try {
      await api.bookRide({ childId: selectedChildId, pickup, dropoff, scheduledTime });
      refreshRides();
    } catch (e) {
      setError(e.message);
    }
  }

  async function approve(id) {
    try {
      await api.parentApprove(id);
      refreshRides();
    } catch (e) {
      setError(e.message);
    }
  }

  async function resolveEmergency(id) {
    try {
      await api.resolveEmergency(id);
      refreshRides();
    } catch (e) {
      setError(e.message);
    }
  }

  async function inviteContact(e) {
    e.preventDefault();
    setError(null);
    try {
      const contact = await api.inviteTrustedContact(newContactName, newContactRelationship);
      setNewContactName("");
      setNewContactRelationship("");
      setJustInvited({ name: contact.name, code: contact.inviteCode });
      refreshContacts();
    } catch (e) {
      setError(e.message);
    }
  }

  async function removeContact(id) {
    try {
      await api.removeTrustedContact(id);
      refreshContacts();
      refreshRides();
    } catch (e) {
      setError(e.message);
    }
  }

  async function toggleShare(rideId, contactId, currentlyShared) {
    try {
      if (currentlyShared) await api.unshareRide(rideId, contactId);
      else await api.shareRide(rideId, contactId);
      refreshRides();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="view">
      <section className="panel">
        <h2>Children on your account</h2>
        {children.length === 0 && (
          <p className="muted">No children added yet — add one below to get started.</p>
        )}
        {children.map((c) => (
          <div className="child-row" key={c.id}>
            <span>{c.name}</span>
            <span className="access-code">{c.accessCode}</span>
          </div>
        ))}

        <form className="form" onSubmit={addChild} style={{ marginTop: 14 }}>
          <label>
            Child's name
            <input
              value={newChildName}
              onChange={(e) => setNewChildName(e.target.value)}
              required
            />
          </label>
          <button type="submit">Add child</button>
        </form>

        {justCreatedCode && (
          <div className="callout">
            Give <strong>{justCreatedCode.name}</strong> this access code to log in on their
            own device: <span className="access-code">{justCreatedCode.code}</span>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Request a ride</h2>
        <form className="form" onSubmit={bookRide}>
          <label>
            Child
            <select value={selectedChildId} onChange={(e) => setSelectedChildId(e.target.value)}>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pickup
            <input value={pickup} onChange={(e) => setPickup(e.target.value)} />
          </label>
          <label>
            Drop-off
            <input value={dropoff} onChange={(e) => setDropoff(e.target.value)} />
          </label>
          <label>
            Time
            <input value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} />
          </label>
          <button type="submit">Request ride</button>
        </form>
        {error && <div className="error">{error}</div>}
      </section>

      <section className="panel">
        <h2>Trusted Circle</h2>
        <p className="muted" style={{ marginBottom: 12 }}>
          Invite people you trust — grandparents, another guardian — to view specific rides,
          get notified, and message you. They can't approve or change anything.
        </p>
        {contacts.length === 0 && <p className="muted">No trusted contacts yet.</p>}
        {contacts.map((c) => (
          <div className="child-row" key={c.id}>
            <span>
              {c.name} <span className="muted">({c.relationship})</span>
            </span>
            {c.status === "invited" ? (
              <span className="access-code">{c.inviteCode}</span>
            ) : (
              <span className="muted" style={{ fontSize: 12 }}>
                Active
              </span>
            )}
            <button className="link-button" onClick={() => removeContact(c.id)}>
              Remove
            </button>
          </div>
        ))}

        <form className="form" onSubmit={inviteContact} style={{ marginTop: 14 }}>
          <label>
            Name
            <input value={newContactName} onChange={(e) => setNewContactName(e.target.value)} required />
          </label>
          <label>
            Relationship
            <input
              value={newContactRelationship}
              onChange={(e) => setNewContactRelationship(e.target.value)}
              placeholder="e.g. Grandma"
            />
          </label>
          <button type="submit">Invite</button>
        </form>

        {justInvited && (
          <div className="callout">
            Give <strong>{justInvited.name}</strong> this invite code to set up their account:{" "}
            <span className="access-code">{justInvited.code}</span>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Your rides</h2>
        {rides.length === 0 && <p className="muted">No rides yet — request one above.</p>}
        {rides.map((ride) => {
          const driver = drivers.find((d) => d.id === ride.driverId);
          const child = children.find((c) => c.id === ride.childId);
          return (
            <div className="ride-card" key={ride.id}>
              <EmergencyBanner ride={ride} canResolve={true} onResolve={resolveEmergency} />
              <div className="ride-card-header">
                <div>
                  <strong>{ride.pickup}</strong> → <strong>{ride.dropoff}</strong>
                  <div className="muted">
                    {child ? `${child.name} · ` : ""}
                    {ride.scheduledTime}
                  </div>
                </div>
                {ride.status === "CHILD_CONFIRMED" && (
                  <button onClick={() => approve(ride.id)}>Approve ride</button>
                )}
              </div>
              <RideStatusTracker status={ride.status} />
              <RideMap
                pickupCoords={ride.pickupCoords}
                dropoffCoords={ride.dropoffCoords}
                driverLocation={ride.driverLocation}
              />
              <div className="chat-row">
                <Chat rideId={ride.id} channel="parent_child" title={`Chat with ${child ? child.name : "child"}`} />
                {ride.driverId && (
                  <Chat rideId={ride.id} channel="parent_driver" title={driver ? `Chat with ${driver.name}` : "Chat with driver"} />
                )}
                {contacts
                  .filter((c) => c.status === "active" && ride.sharedWith.includes(c.id))
                  .map((c) => (
                    <Chat key={c.id} rideId={ride.id} channel={`trusted:${c.id}`} title={`Chat with ${c.name}`} />
                  ))}
              </div>
              {contacts.filter((c) => c.status === "active").length > 0 && (
                <div className="share-row">
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    Share this ride:
                  </span>
                  {contacts
                    .filter((c) => c.status === "active")
                    .map((c) => {
                      const shared = ride.sharedWith.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          className={`share-chip ${shared ? "share-chip-active" : ""}`}
                          onClick={() => toggleShare(ride.id, c.id, shared)}
                        >
                          {shared ? "✓ " : ""}
                          {c.name}
                        </button>
                      );
                    })}
                </div>
              )}
              {driver && <DriverSafetyProfile driver={driver} />}
            </div>
          );
        })}
      </section>
    </div>
  );
}
