// Inserts the same demo accounts db.js used to seed in-memory: one parent
// (sam@example.com), one child (access code STAR42), two drivers. Safe to
// run more than once — every insert is ON CONFLICT DO NOTHING.

import bcrypt from "bcryptjs";
import { pool } from "./pool.js";

async function seed() {
  const passwordHash = bcrypt.hashSync("password123", 10);

  const { rows: parentRows } = await pool.query(
    `INSERT INTO parents (name, email, password_hash)
     VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id`,
    ["Sam Rivera", "sam@example.com", passwordHash]
  );
  const parentId = parentRows[0].id;
  console.log("Parent ready: sam@example.com / password123");

  await pool.query(
    `INSERT INTO children (parent_id, name, access_code)
     VALUES ($1, $2, $3)
     ON CONFLICT (access_code) DO NOTHING`,
    [parentId, "Aqsa Rivera", "STAR42"]
  );
  console.log("Child ready: Aqsa Rivera, access code STAR42");

  const drivers = [
    {
      name: "John Smith",
      email: "john@example.com",
      rating: 4.9,
      vehicle: { make: "Toyota", model: "Sienna", year: "2024", plate: "ABC-123" },
    },
    {
      name: "Maria Chen",
      email: "maria@example.com",
      rating: 4.8,
      vehicle: { make: "Honda", model: "Odyssey", year: "2023", plate: "XYZ-789" },
    },
  ];

  for (const d of drivers) {
    const { rows } = await pool.query(
      `INSERT INTO drivers (name, email, password_hash, rating, vehicle_make, vehicle_model, vehicle_year, vehicle_plate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       RETURNING id`,
      [d.name, d.email, passwordHash, d.rating, d.vehicle.make, d.vehicle.model, d.vehicle.year, d.vehicle.plate]
    );
    const driverId = rows[0].id;
    // Seeded demo drivers start fully verified; real signups start pending
    // (see createDriver in db.js).
    await pool.query(
      `INSERT INTO driver_safety_profiles
         (driver_id, gov_id_verified, identity_verified, license_verified, driving_history_reviewed,
          insurance_verified, criminal_record_check, vulnerable_sector_screening, child_safety_training,
          vehicle_registration_verified, vehicle_inspection_completed)
       VALUES ($1, TRUE, TRUE, TRUE, TRUE, TRUE, 'Completed', 'Verified', 'Completed', TRUE, TRUE)
       ON CONFLICT (driver_id) DO NOTHING`,
      [driverId]
    );
    console.log(`Driver ready: ${d.email} / password123`);
  }

  await pool.end();
  console.log("Seed complete.");
}

seed().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
