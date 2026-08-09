-- Postgres schema for Family Ride. Run via `npm run migrate` (see
-- db/migrate.js). Uses gen_random_uuid(), which needs pgcrypto — enabled
-- below.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS children (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  access_code TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  rating NUMERIC(2,1) DEFAULT 5.0,
  vehicle_make TEXT DEFAULT '',
  vehicle_model TEXT DEFAULT '',
  vehicle_year TEXT DEFAULT '',
  vehicle_plate TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS driver_safety_profiles (
  driver_id UUID PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE,
  gov_id_verified BOOLEAN NOT NULL DEFAULT FALSE,
  identity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  license_verified BOOLEAN NOT NULL DEFAULT FALSE,
  driving_history_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_verified BOOLEAN NOT NULL DEFAULT FALSE,
  criminal_record_check TEXT NOT NULL DEFAULT 'Pending',
  vulnerable_sector_screening TEXT NOT NULL DEFAULT 'Pending',
  child_safety_training TEXT NOT NULL DEFAULT 'Pending',
  vehicle_registration_verified BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_inspection_completed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$ BEGIN
  CREATE TYPE ride_status AS ENUM (
    'REQUESTED',
    'CHILD_CONFIRMED',
    'PARENT_APPROVED',
    'DRIVER_ASSIGNED',
    'DRIVER_EN_ROUTE',
    'DRIVER_ARRIVED',
    'CHILD_PICKED_UP',
    'RIDE_IN_PROGRESS',
    'CHILD_DROPPED_OFF',
    'RIDE_COMPLETED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS rides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES parents(id),
  child_id UUID NOT NULL REFERENCES children(id),
  driver_id UUID REFERENCES drivers(id),
  pickup TEXT NOT NULL,
  dropoff TEXT NOT NULL,
  -- {lat, lng} — generated deterministically from the address text rather
  -- than real geocoding (that needs a paid API key). See db.js hashToOffset.
  pickup_coords JSONB NOT NULL,
  dropoff_coords JSONB NOT NULL,
  -- {lat, lng, updatedAt} | null — set once the driver's client reports in
  driver_location JSONB,
  -- Free-form display text ("4:30 PM"), not a real timestamp — the app
  -- never parses this, only shows it, so TEXT is the honest type here.
  scheduled_time TEXT,
  status ride_status NOT NULL DEFAULT 'REQUESTED',
  -- {active, triggeredByRole, triggeredById, notes, triggeredAt} | null
  emergency JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ride_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  status ride_status NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  -- 'parent_child' | 'parent_driver' | 'trusted:<trusted_contact_id>' —
  -- the trusted-contact case is dynamic (one private thread per contact
  -- per ride) so it isn't a fixed CHECK list like the other two.
  channel TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('parent', 'child', 'driver', 'trusted')),
  sender_id UUID NOT NULL,
  body TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_ride_channel_idx ON messages (ride_id, channel, sent_at);

CREATE TABLE IF NOT EXISTS emergency_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('triggered', 'resolved')),
  by_role TEXT NOT NULL CHECK (by_role IN ('child', 'parent', 'driver')),
  by_id UUID NOT NULL,
  notes TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---- Trusted Circle -------------------------------------------------
-- A parent-invited adult (grandparent, another guardian) who gets a real
-- account but zero access by default. Access to any specific ride is
-- granted per-row via ride_shares, not implied by existing in this table.

CREATE TABLE IF NOT EXISTS trusted_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  invite_code TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE, -- NULL until the invite is claimed
  password_hash TEXT, -- NULL until the invite is claimed
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per (ride, trusted contact) grant. A contact only sees a ride
-- while a row exists here; the parent revoking access is just a DELETE.
CREATE TABLE IF NOT EXISTS ride_shares (
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  trusted_contact_id UUID NOT NULL REFERENCES trusted_contacts(id) ON DELETE CASCADE,
  shared_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (ride_id, trusted_contact_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- No FK here on purpose: user_id can point at a row in parents, children,
  -- drivers, or trusted_contacts depending on user_role, so it's
  -- polymorphic rather than a single foreign key. Enforced at the
  -- application layer, same as db.js does.
  user_id UUID NOT NULL,
  user_role TEXT NOT NULL CHECK (user_role IN ('parent', 'child', 'driver', 'trusted')),
  ride_id UUID REFERENCES rides(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('ride', 'message', 'emergency')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, user_role, created_at DESC);
