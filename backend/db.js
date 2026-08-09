// Postgres-backed data layer for Family Ride.
//
// Every exported function here is async and talks to Postgres via the
// pool in db/pool.js. Row shapes from Postgres (snake_case) are mapped to
// the same camelCase JS object shapes the rest of the app (routes,
// frontend) has always expected, so nothing outside this file needed to
// change its data model — only add `await`.
//
// Setup: see README.md "Moving to Postgres" — in short, `npm run migrate`
// then `npm run seed` before starting the server.

import bcrypt from "bcryptjs";
import { pool } from "./db/pool.js";

export const RIDE_STATUSES = [
  "REQUESTED",
  "CHILD_CONFIRMED",
  "PARENT_APPROVED",
  "DRIVER_ASSIGNED",
  "DRIVER_EN_ROUTE",
  "DRIVER_ARRIVED",
  "CHILD_PICKED_UP",
  "RIDE_IN_PROGRESS",
  "CHILD_DROPPED_OFF",
  "RIDE_COMPLETED",
];

// The map center for this demo — pick a real point on the map when you
// deploy this for a real area. Pickup/drop-off coordinates below are
// generated deterministically from the address text (not real geocoding,
// since that needs a paid API key) so the map still looks sensible and
// consistent every time you reload.
const DEMO_MAP_CENTER = { lat: 37.7749, lng: -122.4194 }; // San Francisco, arbitrary

function hashToOffset(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  const latOffset = ((hash % 1000) / 1000 - 0.5) * 0.06;
  const lngOffset = (((hash >> 8) % 1000) / 1000 - 0.5) * 0.06;
  return { lat: DEMO_MAP_CENTER.lat + latOffset, lng: DEMO_MAP_CENTER.lng + lngOffset };
}

// ---- Row -> JS object mappers -------------------------------------------

function mapParent(row) {
  if (!row) return null;
  return { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash };
}

function mapChild(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    accessCode: row.access_code,
    role: "child",
  };
}

function mapDriver(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : 5.0,
    vehicle: {
      make: row.vehicle_make || "",
      model: row.vehicle_model || "",
      year: row.vehicle_year || "",
      plate: row.vehicle_plate || "",
    },
    safetyProfile: {
      identity: {
        govIdVerified: !!row.gov_id_verified,
        identityVerified: !!row.identity_verified,
      },
      driving: {
        licenseVerified: !!row.license_verified,
        drivingHistoryReviewed: !!row.driving_history_reviewed,
        insuranceVerified: !!row.insurance_verified,
      },
      safety: {
        criminalRecordCheck: row.criminal_record_check || "Pending",
        vulnerableSectorScreening: row.vulnerable_sector_screening || "Pending",
        childSafetyTraining: row.child_safety_training || "Pending",
      },
      vehicle: {
        registrationVerified: !!row.vehicle_registration_verified,
        inspectionCompleted: !!row.vehicle_inspection_completed,
      },
    },
  };
}

function mapTrustedContact(row) {
  if (!row) return null;
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    relationship: row.relationship,
    inviteCode: row.invite_code,
    email: row.email,
    passwordHash: row.password_hash,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapRide(row, sharedWith = []) {
  if (!row) return null;
  return {
    id: row.id,
    parentId: row.parent_id,
    childId: row.child_id,
    driverId: row.driver_id,
    pickup: row.pickup,
    dropoff: row.dropoff,
    // pickup_coords / dropoff_coords / driver_location / emergency are
    // JSONB columns — node-postgres parses these into JS objects already.
    pickupCoords: row.pickup_coords,
    dropoffCoords: row.dropoff_coords,
    driverLocation: row.driver_location,
    scheduledTime: row.scheduled_time,
    status: row.status,
    emergency: row.emergency,
    sharedWith,
    createdAt: row.created_at,
  };
}

function mapMessage(row) {
  return {
    id: row.id,
    rideId: row.ride_id,
    channel: row.channel,
    senderRole: row.sender_role,
    senderId: row.sender_id,
    body: row.body,
    sentAt: row.sent_at,
  };
}

function mapNotification(row) {
  return {
    id: row.id,
    userId: row.user_id,
    role: row.user_role,
    type: row.type,
    title: row.title,
    body: row.body,
    rideId: row.ride_id,
    read: row.read,
    createdAt: row.created_at,
  };
}

function mapEmergencyEvent(row) {
  return {
    id: row.id,
    rideId: row.ride_id,
    action: row.action,
    byRole: row.by_role,
    byId: row.by_id,
    notes: row.notes,
    at: row.at,
  };
}

const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";
// Postgres throws this when a value can't be cast to the column's type —
// most commonly here, a URL param like "/rides/not-a-real-id" being
// compared against a UUID column. The old in-memory version just returned
// undefined for any unknown key, i.e. a 404, not a 500 — so every
// id-lookup function below treats this error the same way: "not found",
// not a server error. This one helper keeps that behavior consistent
// everywhere instead of repeating the try/catch in every function.
const INVALID_TEXT_REPRESENTATION = "22P02";

function isInvalidId(e) {
  return e.code === INVALID_TEXT_REPRESENTATION;
}

// ---- Rides ---------------------------------------------------------------

async function fetchSharedWith(rideId) {
  const { rows } = await pool.query(
    `SELECT trusted_contact_id FROM ride_shares WHERE ride_id = $1`,
    [rideId]
  );
  return rows.map((r) => r.trusted_contact_id);
}

async function hydrateRides(rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const { rows: shareRows } = await pool.query(
    `SELECT ride_id, trusted_contact_id FROM ride_shares WHERE ride_id = ANY($1::uuid[])`,
    [ids]
  );
  const sharedMap = {};
  for (const s of shareRows) {
    (sharedMap[s.ride_id] ||= []).push(s.trusted_contact_id);
  }
  return rows
    .map((r) => mapRide(r, sharedMap[r.id] || []))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getRideById(id) {
  try {
    const { rows } = await pool.query(`SELECT * FROM rides WHERE id = $1`, [id]);
    if (!rows[0]) return null;
    const sharedWith = await fetchSharedWith(id);
    return mapRide(rows[0], sharedWith);
  } catch (e) {
    if (isInvalidId(e)) return null;
    throw e;
  }
}

export async function listRidesForParent(parentId) {
  const { rows } = await pool.query(`SELECT * FROM rides WHERE parent_id = $1`, [parentId]);
  return hydrateRides(rows);
}

export async function listRidesForChild(childId) {
  const { rows } = await pool.query(`SELECT * FROM rides WHERE child_id = $1`, [childId]);
  return hydrateRides(rows);
}

export async function listRidesForDriver(driverId) {
  const { rows } = await pool.query(`SELECT * FROM rides WHERE driver_id = $1`, [driverId]);
  return hydrateRides(rows);
}

export async function listRidesForTrusted(contactId) {
  const { rows } = await pool.query(
    `SELECT r.* FROM rides r
     JOIN ride_shares s ON s.ride_id = r.id
     WHERE s.trusted_contact_id = $1`,
    [contactId]
  );
  return hydrateRides(rows);
}

export async function listAvailableRides() {
  const { rows } = await pool.query(
    `SELECT * FROM rides WHERE status = 'PARENT_APPROVED' AND driver_id IS NULL`
  );
  return hydrateRides(rows);
}

export async function createRide({ parentId, childId, pickup, dropoff, scheduledTime }) {
  const pickupCoords = hashToOffset(pickup);
  const dropoffCoords = hashToOffset(dropoff);
  const { rows } = await pool.query(
    `INSERT INTO rides (parent_id, child_id, pickup, dropoff, pickup_coords, dropoff_coords, scheduled_time, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'REQUESTED')
     RETURNING *`,
    [
      parentId,
      childId,
      pickup,
      dropoff,
      JSON.stringify(pickupCoords),
      JSON.stringify(dropoffCoords),
      scheduledTime || null,
    ]
  );
  const row = rows[0];
  await pool.query(`INSERT INTO ride_status_history (ride_id, status) VALUES ($1, 'REQUESTED')`, [
    row.id,
  ]);
  const ride = mapRide(row, []);
  await notifyForStatusChange(ride, "REQUESTED");
  return ride;
}

export async function setRideStatus(rideId, status) {
  const { rows } = await pool.query(`UPDATE rides SET status = $2 WHERE id = $1 RETURNING *`, [
    rideId,
    status,
  ]);
  await pool.query(`INSERT INTO ride_status_history (ride_id, status) VALUES ($1, $2)`, [
    rideId,
    status,
  ]);
  const sharedWith = await fetchSharedWith(rideId);
  const ride = mapRide(rows[0], sharedWith);
  await notifyForStatusChange(ride, status);
  return ride;
}

// Sets driver_id AND advances status to DRIVER_ASSIGNED in one call —
// matches the single "accept ride" action a driver takes.
export async function assignDriver(rideId, driverId) {
  await pool.query(`UPDATE rides SET driver_id = $2 WHERE id = $1`, [rideId, driverId]);
  return setRideStatus(rideId, "DRIVER_ASSIGNED");
}

export async function setDriverLocation(rideId, lat, lng) {
  const loc = { lat, lng, updatedAt: new Date().toISOString() };
  const { rows } = await pool.query(
    `UPDATE rides SET driver_location = $2 WHERE id = $1 RETURNING *`,
    [rideId, JSON.stringify(loc)]
  );
  const sharedWith = await fetchSharedWith(rideId);
  return mapRide(rows[0], sharedWith);
}

export async function shareRideWithContact(rideId, contactId) {
  await pool.query(
    `INSERT INTO ride_shares (ride_id, trusted_contact_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [rideId, contactId]
  );
  return getRideById(rideId);
}

export async function unshareRideWithContact(rideId, contactId) {
  await pool.query(`DELETE FROM ride_shares WHERE ride_id = $1 AND trusted_contact_id = $2`, [
    rideId,
    contactId,
  ]);
  return getRideById(rideId);
}

// ---- Notifications -------------------------------------------------------
// In-app only for this MVP (no push yet — see README "Suggested next
// steps"). Generated automatically at the moments your original doc called
// out per role, rather than left for the frontend to guess when to alert
// someone.

async function createNotification({ userId, role, type, title, body, rideId }) {
  const { rows } = await pool.query(
    `INSERT INTO notifications (user_id, user_role, ride_id, type, title, body)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [userId, role, rideId || null, type, title, body]
  );
  return mapNotification(rows[0]);
}

export async function listNotifications(userId, role) {
  const { rows } = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 AND user_role = $2
     ORDER BY created_at DESC LIMIT 50`,
    [userId, role]
  );
  return rows.map(mapNotification);
}

export async function markNotificationRead(id, userId, role) {
  try {
    const { rows } = await pool.query(
      `UPDATE notifications SET read = TRUE
       WHERE id = $1 AND user_id = $2 AND user_role = $3
       RETURNING *`,
      [id, userId, role]
    );
    return rows[0] ? mapNotification(rows[0]) : null;
  } catch (e) {
    if (isInvalidId(e)) return null;
    throw e;
  }
}

export async function markAllNotificationsRead(userId, role) {
  const { rowCount } = await pool.query(
    `UPDATE notifications SET read = TRUE WHERE user_id = $1 AND user_role = $2 AND read = FALSE`,
    [userId, role]
  );
  return rowCount;
}

async function notifyForStatusChange(ride, status) {
  const child = await getChildById(ride.childId);
  const driver = ride.driverId ? await getDriverById(ride.driverId) : null;
  const childFirst = child ? child.name.split(" ")[0] : "your child";
  const driverName = driver ? driver.name : "Your driver";

  const notify = (userId, role, fields) =>
    createNotification({ userId, role, rideId: ride.id, type: "ride", ...fields });

  // Trusted contacts who've been given access to this specific ride get
  // the same status notifications a parent would, so "receive
  // notifications" from the original design actually means something.
  const notifyTrustedCircle = async (fields) => {
    for (const contactId of ride.sharedWith) {
      await notify(contactId, "trusted", fields);
    }
  };

  switch (status) {
    case "REQUESTED":
      await notify(ride.childId, "child", {
        title: "Ride requested",
        body: `Your parent requested a ride for you${ride.scheduledTime ? ` at ${ride.scheduledTime}` : ""}.`,
      });
      break;
    case "CHILD_CONFIRMED":
      await notify(ride.parentId, "parent", {
        title: "Ride confirmed",
        body: `${childFirst} confirmed they need the requested ride.`,
      });
      break;
    case "PARENT_APPROVED":
      await notify(ride.childId, "child", {
        title: "Ride approved",
        body: "Your ride was approved and is now looking for a driver.",
      });
      break;
    case "DRIVER_ASSIGNED":
      await notify(ride.parentId, "parent", {
        title: "Driver assigned",
        body: `${driverName} will be driving ${childFirst}.`,
      });
      await notify(ride.childId, "child", {
        title: "Driver assigned",
        body: `Your driver is ${driverName}.`,
      });
      await notifyTrustedCircle({
        title: "Driver assigned",
        body: `${driverName} will be driving ${childFirst}.`,
      });
      break;
    case "DRIVER_EN_ROUTE":
      await notify(ride.parentId, "parent", {
        title: "Driver on the way",
        body: `${driverName} is heading to pickup.`,
      });
      await notifyTrustedCircle({
        title: "Driver on the way",
        body: `${driverName} is heading to pickup ${childFirst}.`,
      });
      break;
    case "DRIVER_ARRIVED":
      await notify(ride.parentId, "parent", {
        title: "Driver has arrived",
        body: `${driverName} has arrived at pickup.`,
      });
      await notify(ride.childId, "child", {
        title: "Your driver has arrived",
        body: "Head outside when you're ready.",
      });
      break;
    case "CHILD_PICKED_UP":
      await notify(ride.parentId, "parent", {
        title: "Pickup confirmed",
        body: `${childFirst} has been picked up.`,
      });
      await notifyTrustedCircle({
        title: "Pickup confirmed",
        body: `${childFirst} has been picked up.`,
      });
      break;
    case "CHILD_DROPPED_OFF":
      await notify(ride.parentId, "parent", {
        title: "Arrived safely",
        body: `${childFirst} has arrived at the destination.`,
      });
      await notify(ride.childId, "child", {
        title: "You've arrived",
        body: "You have arrived at your destination.",
      });
      await notifyTrustedCircle({
        title: "Arrived safely",
        body: `${childFirst} has arrived at the destination.`,
      });
      break;
    case "RIDE_COMPLETED":
      if (ride.driverId) {
        await notify(ride.driverId, "driver", {
          title: "Ride completed",
          body: "This ride is now complete.",
        });
      }
      break;
    default:
      break;
  }
}

const ROLE_FIRST_NAME = {
  parent: "the parent",
  child: "the child",
  driver: "the driver",
  trusted: "the trusted contact",
};

export async function notifyNewMessage({ ride, channel, senderRole, body }) {
  let sender;
  if (senderRole === "parent") sender = await getParentById(ride.parentId);
  else if (senderRole === "child") sender = await getChildById(ride.childId);
  else if (senderRole === "driver") sender = await getDriverById(ride.driverId);
  else if (senderRole === "trusted") {
    const contactId = channel.slice("trusted:".length);
    sender = await getTrustedContactById(contactId);
  }
  const senderFirst = sender ? sender.name.split(" ")[0] : ROLE_FIRST_NAME[senderRole];

  const recipients = [];
  if (channel === "parent_child") {
    recipients.push(
      senderRole === "parent" ? { id: ride.childId, role: "child" } : { id: ride.parentId, role: "parent" }
    );
  } else if (channel === "parent_driver") {
    recipients.push(
      senderRole === "parent" ? { id: ride.driverId, role: "driver" } : { id: ride.parentId, role: "parent" }
    );
  } else if (channel.startsWith("trusted:")) {
    const contactId = channel.slice("trusted:".length);
    recipients.push(
      senderRole === "parent" ? { id: contactId, role: "trusted" } : { id: ride.parentId, role: "parent" }
    );
  }

  for (const r of recipients) {
    if (!r.id) continue;
    await createNotification({
      userId: r.id,
      role: r.role,
      rideId: ride.id,
      type: "message",
      title: `New message from ${senderFirst}`,
      body: body.length > 80 ? body.slice(0, 77) + "…" : body,
    });
  }
}

// ---- Emergency / SOS ---------------------------------------------------
// A deliberately separate flag from ride.status rather than a status value
// itself — an emergency can happen at any checkpoint (before pickup, mid-
// ride, anywhere), and we don't want to lose track of where the ride was
// in its normal lifecycle when it's cleared. Every trigger/resolve is also
// logged to emergency_events as a permanent audit trail.

export async function triggerEmergency({ rideId, byRole, byId, notes }) {
  const emergency = {
    active: true,
    triggeredByRole: byRole,
    triggeredById: byId,
    notes: notes || null,
    triggeredAt: new Date().toISOString(),
  };
  const { rows } = await pool.query(`UPDATE rides SET emergency = $2 WHERE id = $1 RETURNING *`, [
    rideId,
    JSON.stringify(emergency),
  ]);
  await pool.query(
    `INSERT INTO emergency_events (ride_id, action, by_role, by_id, notes) VALUES ($1, 'triggered', $2, $3, $4)`,
    [rideId, byRole, byId, notes || null]
  );
  const sharedWith = await fetchSharedWith(rideId);
  const ride = mapRide(rows[0], sharedWith);
  await notifyEmergency(ride, byRole, notes);
  return ride;
}

async function notifyEmergency(ride, triggeredByRole, notes) {
  const recipients = [
    { id: ride.parentId, role: "parent" },
    { id: ride.childId, role: "child" },
    { id: ride.driverId, role: "driver" },
    ...ride.sharedWith.map((contactId) => ({ id: contactId, role: "trusted" })),
  ].filter((r) => r.id && r.role !== triggeredByRole);

  for (const r of recipients) {
    await createNotification({
      userId: r.id,
      role: r.role,
      rideId: ride.id,
      type: "emergency",
      title: `🆘 Emergency reported by ${ROLE_FIRST_NAME[triggeredByRole]}`,
      body: notes || "No additional details provided.",
    });
  }
}

export async function resolveEmergency({ rideId, byRole, byId }) {
  const { rows } = await pool.query(`UPDATE rides SET emergency = NULL WHERE id = $1 RETURNING *`, [
    rideId,
  ]);
  await pool.query(
    `INSERT INTO emergency_events (ride_id, action, by_role, by_id) VALUES ($1, 'resolved', $2, $3)`,
    [rideId, byRole, byId]
  );
  const sharedWith = await fetchSharedWith(rideId);
  const ride = mapRide(rows[0], sharedWith);

  const recipients = [
    { id: ride.childId, role: "child" },
    { id: ride.driverId, role: "driver" },
  ].filter((r) => r.id);
  for (const r of recipients) {
    await createNotification({
      userId: r.id,
      role: r.role,
      rideId: ride.id,
      type: "emergency",
      title: "Emergency resolved",
      body: "The parent has marked this emergency as resolved.",
    });
  }
  return ride;
}

export async function listEmergencyEvents(rideId) {
  const { rows } = await pool.query(`SELECT * FROM emergency_events WHERE ride_id = $1 ORDER BY at ASC`, [
    rideId,
  ]);
  return rows.map(mapEmergencyEvent);
}

// ---- Messages ----------------------------------------------------------
// Two fixed channels per ride (parent_child, parent_driver) plus one
// dynamic channel per trusted contact ("trusted:<contactId>"), matching
// the doc's design: a child and driver never share a channel, and each
// trusted contact gets a private thread with the parent, not a shared one.

export async function createMessage({ rideId, channel, senderRole, senderId, body }) {
  const { rows } = await pool.query(
    `INSERT INTO messages (ride_id, channel, sender_role, sender_id, body)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [rideId, channel, senderRole, senderId, body]
  );
  return mapMessage(rows[0]);
}

export async function listMessages({ rideId, channel }) {
  const { rows } = await pool.query(
    `SELECT * FROM messages WHERE ride_id = $1 AND channel = $2 ORDER BY sent_at ASC`,
    [rideId, channel]
  );
  return rows.map(mapMessage);
}

// ---- Account helpers -------------------------------------------------

export async function findParentByEmail(email) {
  const { rows } = await pool.query(`SELECT * FROM parents WHERE lower(email) = lower($1)`, [email]);
  return mapParent(rows[0]);
}

export async function getParentById(id) {
  try {
    const { rows } = await pool.query(`SELECT * FROM parents WHERE id = $1`, [id]);
    return mapParent(rows[0]);
  } catch (e) {
    if (isInvalidId(e)) return null;
    throw e;
  }
}

const DRIVER_SELECT = `
  SELECT d.*, s.gov_id_verified, s.identity_verified, s.license_verified, s.driving_history_reviewed,
         s.insurance_verified, s.criminal_record_check, s.vulnerable_sector_screening,
         s.child_safety_training, s.vehicle_registration_verified, s.vehicle_inspection_completed
  FROM drivers d LEFT JOIN driver_safety_profiles s ON s.driver_id = d.id
`;

export async function findDriverByEmail(email) {
  const { rows } = await pool.query(`${DRIVER_SELECT} WHERE lower(d.email) = lower($1)`, [email]);
  return mapDriver(rows[0]);
}

export async function getDriverById(id) {
  try {
    const { rows } = await pool.query(`${DRIVER_SELECT} WHERE d.id = $1`, [id]);
    return mapDriver(rows[0]);
  } catch (e) {
    if (isInvalidId(e)) return null;
    throw e;
  }
}

export async function listDrivers() {
  const { rows } = await pool.query(DRIVER_SELECT);
  return rows.map(mapDriver);
}

export async function createParent({ name, email, password }) {
  const existing = await findParentByEmail(email);
  if (existing) throw new Error("An account with that email already exists");
  const passwordHash = bcrypt.hashSync(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO parents (name, email, password_hash) VALUES ($1, $2, $3) RETURNING *`,
      [name, email, passwordHash]
    );
    return mapParent(rows[0]);
  } catch (e) {
    if (e.code === UNIQUE_VIOLATION) throw new Error("An account with that email already exists");
    throw e;
  }
}

export async function createDriver({ name, email, password }) {
  const existing = await findDriverByEmail(email);
  if (existing) throw new Error("An account with that email already exists");
  const passwordHash = bcrypt.hashSync(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO drivers (name, email, password_hash, rating, vehicle_make, vehicle_model, vehicle_year, vehicle_plate)
       VALUES ($1, $2, $3, 5.0, '', '', '', '') RETURNING id`,
      [name, email, passwordHash]
    );
    const driverId = rows[0].id;
    // New drivers start pending, unlike the seeded demo drivers (see db/seed.js).
    await pool.query(`INSERT INTO driver_safety_profiles (driver_id) VALUES ($1)`, [driverId]);
    return getDriverById(driverId);
  } catch (e) {
    if (e.code === UNIQUE_VIOLATION) throw new Error("An account with that email already exists");
    throw e;
  }
}

export function checkPassword(user, password) {
  return bcrypt.compareSync(password, user.passwordHash);
}

// Children don't have email/password accounts — a parent creates the
// profile and gets a short access code back (shown once) to hand to the
// child, who uses it to "log in" on their own device. This mirrors how
// family-safety apps like Life360 link a kid's device, rather than making
// a 10-year-old manage a password.
function generateAccessCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function addChild({ parentId, name }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateAccessCode();
    try {
      const { rows } = await pool.query(
        `INSERT INTO children (parent_id, name, access_code) VALUES ($1, $2, $3) RETURNING *`,
        [parentId, name, code]
      );
      return mapChild(rows[0]);
    } catch (e) {
      if (e.code === UNIQUE_VIOLATION) continue; // access-code collision, vanishingly rare — retry
      if (e.code === FOREIGN_KEY_VIOLATION) throw new Error("Unknown parentId");
      throw e;
    }
  }
  throw new Error("Could not generate a unique access code, please try again");
}

export async function findChildByCode(code) {
  const { rows } = await pool.query(`SELECT * FROM children WHERE access_code = $1`, [
    String(code).toUpperCase(),
  ]);
  return mapChild(rows[0]);
}

export async function getChildById(id) {
  try {
    const { rows } = await pool.query(`SELECT * FROM children WHERE id = $1`, [id]);
    return mapChild(rows[0]);
  } catch (e) {
    if (isInvalidId(e)) return null;
    throw e;
  }
}

export async function listChildrenForParent(parentId) {
  const { rows } = await pool.query(`SELECT * FROM children WHERE parent_id = $1`, [parentId]);
  return rows.map(mapChild);
}

// ---- Trusted Circle -----------------------------------------------------
// A parent can invite a trusted adult (grandparent, another guardian,
// emergency contact) who gets their own real account, but zero access to
// anything by default. The parent has to explicitly share individual rides
// with them — matching the doc's "if something happens, the parent can
// authorize a trusted adult" design, rather than blanket access.

function generateInviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function inviteTrustedContact({ parentId, name, relationship }) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    try {
      const { rows } = await pool.query(
        `INSERT INTO trusted_contacts (parent_id, name, relationship, invite_code)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [parentId, name, relationship || "Trusted contact", code]
      );
      return mapTrustedContact(rows[0]);
    } catch (e) {
      if (e.code === UNIQUE_VIOLATION) continue; // invite-code collision, retry
      if (e.code === FOREIGN_KEY_VIOLATION) throw new Error("Unknown parentId");
      throw e;
    }
  }
  throw new Error("Could not generate a unique invite code, please try again");
}

export async function findTrustedContactByInviteCode(code) {
  const { rows } = await pool.query(
    `SELECT * FROM trusted_contacts WHERE invite_code = $1 AND status = 'invited'`,
    [String(code).toUpperCase()]
  );
  return mapTrustedContact(rows[0]);
}

export async function findTrustedContactByEmail(email) {
  const { rows } = await pool.query(`SELECT * FROM trusted_contacts WHERE lower(email) = lower($1)`, [
    email,
  ]);
  return mapTrustedContact(rows[0]);
}

export async function getTrustedContactById(id) {
  try {
    const { rows } = await pool.query(`SELECT * FROM trusted_contacts WHERE id = $1`, [id]);
    return mapTrustedContact(rows[0]);
  } catch (e) {
    if (isInvalidId(e)) return null;
    throw e;
  }
}

// The trusted contact's one-time "claim" — turns an invite into a real
// account with their own email/password, same trust model as parent/driver
// signup, just gated behind having the invite code first.
export async function claimTrustedContact({ inviteCode, email, password }) {
  const contact = await findTrustedContactByInviteCode(inviteCode);
  if (!contact) throw new Error("Invalid or already-used invite code");
  const existingByEmail = await findTrustedContactByEmail(email);
  if (existingByEmail) throw new Error("An account with that email already exists");
  const passwordHash = bcrypt.hashSync(password, 10);
  try {
    const { rows } = await pool.query(
      `UPDATE trusted_contacts SET email = $2, password_hash = $3, status = 'active'
       WHERE id = $1 RETURNING *`,
      [contact.id, email, passwordHash]
    );
    return mapTrustedContact(rows[0]);
  } catch (e) {
    if (e.code === UNIQUE_VIOLATION) throw new Error("An account with that email already exists");
    throw e;
  }
}

export async function listTrustedContactsForParent(parentId) {
  const { rows } = await pool.query(
    `SELECT * FROM trusted_contacts WHERE parent_id = $1 ORDER BY created_at ASC`,
    [parentId]
  );
  return rows.map(mapTrustedContact);
}

export async function removeTrustedContact(contactId, parentId) {
  try {
    // ride_shares rows for this contact cascade-delete automatically via
    // their FK (ON DELETE CASCADE) — no manual cleanup needed here, unlike
    // the old in-memory version.
    const { rowCount } = await pool.query(
      `DELETE FROM trusted_contacts WHERE id = $1 AND parent_id = $2`,
      [contactId, parentId]
    );
    return rowCount > 0;
  } catch (e) {
    if (isInvalidId(e)) return false;
    throw e;
  }
}

export function publicUser(user, role) {
  const { passwordHash, ...rest } = user;
  return { ...rest, role };
}
