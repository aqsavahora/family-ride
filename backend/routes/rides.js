import { Router } from "express";
import {
  getRideById,
  listRidesForParent,
  listRidesForChild,
  listRidesForDriver,
  listRidesForTrusted,
  listAvailableRides,
  createRide,
  setRideStatus,
  assignDriver,
  setDriverLocation,
  shareRideWithContact,
  unshareRideWithContact,
  getChildById,
  getTrustedContactById,
  RIDE_STATUSES,
} from "../db.js";
import { requireAuth } from "../middleware/auth.js";

export const ridesRouter = Router();

function rideNotFound(res) {
  return res.status(404).json({ error: "Ride not found" });
}

// List rides. Scoped to the logged-in session — a parent only ever sees
// their own rides, a child only theirs, a driver only theirs. Drivers can
// additionally ask for the pool of rides awaiting a driver.
//   ?scope=mine       (default) — rides tied to your account
//   ?scope=available  — driver only — approved rides with no driver yet
ridesRouter.get("/", requireAuth(), async (req, res, next) => {
  try {
    const { role, id } = req.user;
    const scope = req.query.scope || "mine";

    let rides;
    if (scope === "available") {
      if (role !== "driver") {
        return res.status(403).json({ error: "Only drivers can view available rides" });
      }
      rides = await listAvailableRides();
    } else if (role === "parent") {
      rides = await listRidesForParent(id);
    } else if (role === "child") {
      rides = await listRidesForChild(id);
    } else if (role === "driver") {
      rides = await listRidesForDriver(id);
    } else if (role === "trusted") {
      rides = await listRidesForTrusted(id);
    } else {
      rides = [];
    }

    res.json(rides);
  } catch (e) {
    next(e);
  }
});

ridesRouter.get("/:id", requireAuth(), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    const { role, id } = req.user;
    const isParticipant =
      (role === "parent" && ride.parentId === id) ||
      (role === "child" && ride.childId === id) ||
      (role === "driver" && ride.driverId === id) ||
      (role === "trusted" && ride.sharedWith.includes(id));
    if (!isParticipant) {
      return res.status(403).json({ error: "You don't have access to this ride" });
    }
    res.json(ride);
  } catch (e) {
    next(e);
  }
});

// Parent books a ride -> status REQUESTED
// parentId comes from the logged-in session, never from the request body,
// so a parent can only ever book rides under their own account.
ridesRouter.post("/", requireAuth("parent"), async (req, res, next) => {
  try {
    const { childId, pickup, dropoff, scheduledTime } = req.body;
    const parentId = req.user.id;
    if (!childId || !pickup || !dropoff) {
      return res.status(400).json({ error: "childId, pickup, dropoff are required" });
    }
    const child = await getChildById(childId);
    if (!child) return res.status(400).json({ error: "Unknown childId" });
    if (child.parentId !== parentId) {
      return res.status(403).json({ error: "That child is not linked to your account" });
    }

    const ride = await createRide({ parentId, childId, pickup, dropoff, scheduledTime });
    res.status(201).json(ride);
  } catch (e) {
    next(e);
  }
});

// Child confirms they need the ride -> CHILD_CONFIRMED
// childId comes from the logged-in child session, not the request body.
ridesRouter.post("/:id/child-confirm", requireAuth("child"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.childId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride to confirm" });
    }
    if (ride.status !== "REQUESTED") {
      return res.status(409).json({ error: `Cannot confirm from status ${ride.status}` });
    }
    const updated = await setRideStatus(ride.id, "CHILD_CONFIRMED");
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Parent gives final approval -> PARENT_APPROVED
ridesRouter.post("/:id/parent-approve", requireAuth("parent"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.parentId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride to approve" });
    }
    if (ride.status !== "CHILD_CONFIRMED") {
      return res.status(409).json({ error: `Cannot approve from status ${ride.status}` });
    }
    const updated = await setRideStatus(ride.id, "PARENT_APPROVED");
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Driver accepts an approved ride -> DRIVER_ASSIGNED
// driverId comes from the logged-in session, not the request body.
ridesRouter.post("/:id/assign-driver", requireAuth("driver"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.status !== "PARENT_APPROVED") {
      return res.status(409).json({ error: `Cannot assign driver from status ${ride.status}` });
    }
    const updated = await assignDriver(ride.id, req.user.id);
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Driver's client reports its live location periodically. Only the driver
// assigned to this exact ride can update it — verified from the token,
// never trusted from the request body.
ridesRouter.post("/:id/location", requireAuth("driver"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.driverId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride" });
    }
    const { lat, lng } = req.body;
    if (typeof lat !== "number" || typeof lng !== "number") {
      return res.status(400).json({ error: "lat and lng must be numbers" });
    }
    const updated = await setDriverLocation(ride.id, lat, lng);
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Advance the ride to the next step in the lifecycle (driver-driven statuses)
const ADVANCEABLE_FROM = {
  DRIVER_ASSIGNED: "DRIVER_EN_ROUTE",
  DRIVER_EN_ROUTE: "DRIVER_ARRIVED",
  DRIVER_ARRIVED: "CHILD_PICKED_UP",
  CHILD_PICKED_UP: "RIDE_IN_PROGRESS",
  RIDE_IN_PROGRESS: "CHILD_DROPPED_OFF",
  CHILD_DROPPED_OFF: "RIDE_COMPLETED",
};

ridesRouter.post("/:id/advance", requireAuth("driver"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.driverId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride" });
    }
    const next_ = ADVANCEABLE_FROM[ride.status];
    if (!next_) {
      return res.status(409).json({ error: `No further status after ${ride.status}` });
    }
    const updated = await setRideStatus(ride.id, next_);
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

ridesRouter.get("/meta/statuses", (req, res) => {
  res.json(RIDE_STATUSES);
});

// Parent grants (or revokes) a trusted contact's access to one specific
// ride — deliberately per-ride rather than a blanket "this contact can see
// everything" toggle, matching the doc's "if something happens, the
// parent can authorize" framing.
ridesRouter.post("/:id/share", requireAuth("parent"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.parentId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride" });
    }
    const { contactId } = req.body;
    const contact = await getTrustedContactById(contactId);
    if (!contact || contact.parentId !== req.user.id) {
      return res.status(400).json({ error: "Unknown trusted contact" });
    }
    const updated = await shareRideWithContact(ride.id, contactId);
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

ridesRouter.post("/:id/unshare", requireAuth("parent"), async (req, res, next) => {
  try {
    const ride = await getRideById(req.params.id);
    if (!ride) return rideNotFound(res);
    if (ride.parentId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride" });
    }
    const { contactId } = req.body;
    const updated = await unshareRideWithContact(ride.id, contactId);
    res.json(updated);
  } catch (e) {
    next(e);
  }
});
