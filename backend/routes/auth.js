import { Router } from "express";
import {
  createParent,
  createDriver,
  findParentByEmail,
  findDriverByEmail,
  findChildByCode,
  findTrustedContactByEmail,
  claimTrustedContact,
  checkPassword,
  publicUser,
  getParentById,
  getDriverById,
  getTrustedContactById,
  getChildById,
} from "../db.js";
import { signToken, requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

function validateSignupBody(body) {
  const { name, email, password } = body;
  if (!name || !email || !password) {
    return "name, email, and password are required";
  }
  if (password.length < 6) {
    return "Password must be at least 6 characters";
  }
  return null;
}

authRouter.post("/signup", async (req, res, next) => {
  try {
    const { role } = req.body;
    if (role !== "parent" && role !== "driver") {
      return res.status(400).json({ error: "role must be 'parent' or 'driver'" });
    }

    const validationError = validateSignupBody(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    const { name, email, password } = req.body;

    const user =
      role === "parent"
        ? await createParent({ name, email, password })
        : await createDriver({ name, email, password });

    const token = signToken(user, role);
    res.status(201).json({ token, user: publicUser(user, role) });
  } catch (e) {
    if (e.message.includes("already exists")) {
      return res.status(409).json({ error: e.message });
    }
    next(e);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const { role, email, password } = req.body;
    if (!["parent", "driver", "trusted"].includes(role)) {
      return res.status(400).json({ error: "role must be 'parent', 'driver', or 'trusted'" });
    }
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }

    const user =
      role === "parent"
        ? await findParentByEmail(email)
        : role === "driver"
          ? await findDriverByEmail(email)
          : await findTrustedContactByEmail(email);
    if (!user || !user.passwordHash || !checkPassword(user, password)) {
      return res.status(401).json({ error: "Incorrect email or password" });
    }

    const token = signToken(user, role);
    res.json({ token, user: publicUser(user, role) });
  } catch (e) {
    next(e);
  }
});

// A trusted contact turns their invite code into a real account here, in
// one step (set email/password at the same time). After this they log in
// normally via POST /auth/login with role 'trusted'.
authRouter.post("/trusted/claim", async (req, res, next) => {
  try {
    const { inviteCode, email, password } = req.body;
    if (!inviteCode || !email || !password) {
      return res.status(400).json({ error: "inviteCode, email, and password are required" });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    const contact = await claimTrustedContact({ inviteCode, email, password });
    const token = signToken(contact, "trusted");
    res.status(201).json({ token, user: publicUser(contact, "trusted") });
  } catch (e) {
    if (e.message.includes("Invalid") || e.message.includes("already exists")) {
      return res.status(409).json({ error: e.message });
    }
    next(e);
  }
});

// Children don't have a password — they log in with the short access code
// their parent gave them (see db.js addChild). This still issues a real,
// scoped JWT, so a child session can only ever act as that one child.
authRouter.post("/child/login", async (req, res, next) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: "code is required" });

    const child = await findChildByCode(code);
    if (!child) return res.status(401).json({ error: "That code doesn't match any child account" });

    const token = signToken(child, "child");
    res.json({ token, user: publicUser(child, "child") });
  } catch (e) {
    next(e);
  }
});

authRouter.get("/me", requireAuth(), async (req, res, next) => {
  try {
    const { id, role } = req.user;
    const user =
      role === "parent"
        ? await getParentById(id)
        : role === "driver"
          ? await getDriverById(id)
          : role === "trusted"
            ? await getTrustedContactById(id)
            : await getChildById(id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user: publicUser(user, role) });
  } catch (e) {
    next(e);
  }
});
