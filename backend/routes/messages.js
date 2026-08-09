import { Router } from "express";
import { getRideById, createMessage, listMessages, notifyNewMessage } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

// mergeParams so this router can read :rideId from the parent mount in server.js
export const messagesRouter = Router({ mergeParams: true });

// Is this logged-in user allowed to read/write this channel on this ride?
// Deliberately strict: a child and driver are never both allowed on the
// same channel, so neither can see or join the other's conversation with
// the parent. A trusted-contact channel is scoped to one specific contact
// (channel key "trusted:<contactId>") so multiple trusted contacts on the
// same ride each get a private thread with the parent, not a shared one.
function canAccessChannel(ride, user, channel) {
  if (channel === "parent_child") {
    return (
      (user.role === "parent" && ride.parentId === user.id) ||
      (user.role === "child" && ride.childId === user.id)
    );
  }
  if (channel === "parent_driver") {
    return (
      (user.role === "parent" && ride.parentId === user.id) ||
      (user.role === "driver" && ride.driverId === user.id)
    );
  }
  if (channel && channel.startsWith("trusted:")) {
    const contactId = channel.slice("trusted:".length);
    if (!ride.sharedWith.includes(contactId)) return false;
    return (
      (user.role === "parent" && ride.parentId === user.id) ||
      (user.role === "trusted" && user.id === contactId)
    );
  }
  return false;
}

async function loadRideOr404(req, res) {
  const ride = await getRideById(req.params.rideId);
  if (!ride) {
    res.status(404).json({ error: "Ride not found" });
    return null;
  }
  return ride;
}

messagesRouter.get("/", requireAuth(), async (req, res, next) => {
  try {
    const ride = await loadRideOr404(req, res);
    if (!ride) return;

    const { channel } = req.query;
    if (!canAccessChannel(ride, req.user, channel)) {
      return res.status(403).json({ error: "You don't have access to this conversation" });
    }

    res.json(await listMessages({ rideId: ride.id, channel }));
  } catch (e) {
    next(e);
  }
});

messagesRouter.post("/", requireAuth(), async (req, res, next) => {
  try {
    const ride = await loadRideOr404(req, res);
    if (!ride) return;

    const { channel, body } = req.body;
    if (!body || !body.trim()) {
      return res.status(400).json({ error: "Message body is required" });
    }
    if (!canAccessChannel(ride, req.user, channel)) {
      return res.status(403).json({ error: "You don't have access to this conversation" });
    }

    const message = await createMessage({
      rideId: ride.id,
      channel,
      senderRole: req.user.role,
      senderId: req.user.id,
      body: body.trim(),
    });
    await notifyNewMessage({ ride, channel, senderRole: req.user.role, body: body.trim() });
    res.status(201).json(message);
  } catch (e) {
    next(e);
  }
});
