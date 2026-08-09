import { Router } from "express";
import { listChildrenForParent, addChild } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

export const usersRouter = Router();

// A logged-in parent lists their own children — scoped to their session,
// not a client-supplied id, so one parent can't enumerate another's kids.
usersRouter.get("/children", requireAuth("parent"), async (req, res, next) => {
  try {
    res.json(await listChildrenForParent(req.user.id));
  } catch (e) {
    next(e);
  }
});

// A logged-in parent adds a child profile to their account.
usersRouter.post("/children", requireAuth("parent"), async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });
    const child = await addChild({ parentId: req.user.id, name });
    res.status(201).json(child);
  } catch (e) {
    next(e);
  }
});
