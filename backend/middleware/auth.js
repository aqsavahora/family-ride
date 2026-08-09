import jwt from "jsonwebtoken";

// In a real deployment this must come from an environment variable and
// never be committed. For this local-only demo a fixed dev secret is fine.
const JWT_SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";

export function signToken(user, role) {
  return jwt.sign({ id: user.id, role }, JWT_SECRET, { expiresIn: "7d" });
}

export function requireAuth(requiredRole) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Not logged in" });

    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (requiredRole && payload.role !== requiredRole) {
        return res.status(403).json({ error: `This action requires a ${requiredRole} account` });
      }
      req.user = payload; // { id, role }
      next();
    } catch (e) {
      return res.status(401).json({ error: "Invalid or expired session, please log in again" });
    }
  };
}
