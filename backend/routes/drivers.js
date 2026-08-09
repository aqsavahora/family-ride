import { Router } from "express";
import { listDrivers, getDriverById } from "../db.js";

export const driversRouter = Router();

driversRouter.get("/", async (req, res, next) => {
  try {
    res.json(await listDrivers());
  } catch (e) {
    next(e);
  }
});

driversRouter.get("/:id", async (req, res, next) => {
  try {
    const driver = await getDriverById(req.params.id);
    if (!driver) return res.status(404).json({ error: "Driver not found" });
    res.json(driver);
  } catch (e) {
    next(e);
  }
});
