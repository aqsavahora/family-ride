import { Router } from "express";
import { getRideById, triggerEmergency, resolveEmergency, listEmergencyEvents } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

// mergeParams so this router can read :rideId from the parent mount in server.js
export const emergencyRouter = Router({ mergeParams: true });

function isParticipant(ride, user) {
  return (
    (user.role === "parent" && ride.parentId === user.id) ||
    (user.role === "child" && ride.childId === user.id) ||
    (user.role === "driver" && ride.driverId === user.id)
  );
}

async function loadRideOr404(req, res) {
  const ride = await getRideById(req.params.rideId);
  if (!ride) {
    res.status(404).json({ error: "Ride not found" });
    return null;
  }
  return ride;
}

// Any participant on the ride — child, parent, or driver — can trigger an
// SOS. This deliberately doesn't require the ride to be in any particular
// status: an emergency can happen at any point.
emergencyRouter.post("/", requireAuth(), async (req, res, next) => {
  try {
    const ride = await loadRideOr404(req, res);
    if (!ride) return;
    if (!isParticipant(ride, req.user)) {
      return res.status(403).json({ error: "You're not a participant on this ride" });
    }
    const { notes } = req.body;
    const updated = await triggerEmergency({
      rideId: ride.id,
      byRole: req.user.role,
      byId: req.user.id,
      notes,
    });
    res.status(201).json(updated);
  } catch (e) {
    next(e);
  }
});

// Only the parent can clear an active emergency — a child or driver
// marking it resolved themselves would defeat the point of the parent
// checkpoint model this whole app is built around.
emergencyRouter.post("/resolve", requireAuth("parent"), async (req, res, next) => {
  try {
    const ride = await loadRideOr404(req, res);
    if (!ride) return;
    if (ride.parentId !== req.user.id) {
      return res.status(403).json({ error: "This is not your ride" });
    }
    if (!ride.emergency?.active) {
      return res.status(409).json({ error: "No active emergency on this ride" });
    }
    const updated = await resolveEmergency({ rideId: ride.id, byRole: req.user.role, byId: req.user.id });
    res.json(updated);
  } catch (e) {
    next(e);
  }
});

emergencyRouter.get("/history", requireAuth(), async (req, res, next) => {
  try {
    const ride = await loadRideOr404(req, res);
    if (!ride) return;
    if (!isParticipant(ride, req.user)) {
      return res.status(403).json({ error: "You're not a participant on this ride" });
    }
    res.json(await listEmergencyEvents(ride.id));
  } catch (e) {
    next(e);
  }
});
