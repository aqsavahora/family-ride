import express from "express";
import cors from "cors";
import { ridesRouter } from "./routes/rides.js";
import { driversRouter } from "./routes/drivers.js";
import { usersRouter } from "./routes/users.js";
import { authRouter } from "./routes/auth.js";
import { messagesRouter } from "./routes/messages.js";
import { emergencyRouter } from "./routes/emergency.js";
import { notificationsRouter } from "./routes/notifications.js";
import { trustedContactsRouter } from "./routes/trustedContacts.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRouter);
app.use("/api/rides", ridesRouter);
app.use("/api/rides/:rideId/messages", messagesRouter);
app.use("/api/rides/:rideId/emergency", emergencyRouter);
app.use("/api/drivers", driversRouter);
app.use("/api/users", usersRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/trusted-contacts", trustedContactsRouter);

// Catches anything a route handler passed to next(e) — a DB error, etc. —
// and returns JSON instead of Express's default HTML error page.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server" });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Family Ride API listening on http://localhost:${PORT}`);
});
