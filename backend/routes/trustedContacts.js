import { Router } from "express";
import {
  inviteTrustedContact,
  listTrustedContactsForParent,
  removeTrustedContact,
  publicUser,
} from "../db.js";
import { requireAuth } from "../middleware/auth.js";

export const trustedContactsRouter = Router();

// A parent's own trusted circle. Scoped to the logged-in parent — never a
// client-supplied parentId — same pattern as GET /users/children.
trustedContactsRouter.get("/", requireAuth("parent"), async (req, res, next) => {
  try {
    const contacts = (await listTrustedContactsForParent(req.user.id)).map((c) =>
      publicUser(c, "trusted")
    );
    res.json(contacts);
  } catch (e) {
    next(e);
  }
});

trustedContactsRouter.post("/", requireAuth("parent"), async (req, res, next) => {
  try {
    const { name, relationship } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });
    const contact = await inviteTrustedContact({ parentId: req.user.id, name, relationship });
    // inviteCode is returned here, once — same pattern as a child's access
    // code — so the parent can hand it to the trusted adult right away.
    res.status(201).json(publicUser(contact, "trusted"));
  } catch (e) {
    next(e);
  }
});

trustedContactsRouter.delete("/:id", requireAuth("parent"), async (req, res, next) => {
  try {
    const removed = await removeTrustedContact(req.params.id, req.user.id);
    if (!removed) return res.status(404).json({ error: "Trusted contact not found" });
    res.json({ removed: true });
  } catch (e) {
    next(e);
  }
});
