import { Router } from "express";
import { listNotifications, markNotificationRead, markAllNotificationsRead } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

export const notificationsRouter = Router();

notificationsRouter.get("/", requireAuth(), async (req, res, next) => {
  try {
    res.json(await listNotifications(req.user.id, req.user.role));
  } catch (e) {
    next(e);
  }
});

notificationsRouter.post("/:id/read", requireAuth(), async (req, res, next) => {
  try {
    const n = await markNotificationRead(req.params.id, req.user.id, req.user.role);
    if (!n) return res.status(404).json({ error: "Notification not found" });
    res.json(n);
  } catch (e) {
    next(e);
  }
});

notificationsRouter.post("/read-all", requireAuth(), async (req, res, next) => {
  try {
    const count = await markAllNotificationsRead(req.user.id, req.user.role);
    res.json({ markedRead: count });
  } catch (e) {
    next(e);
  }
});
