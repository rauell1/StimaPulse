-- Bootstrap script for running StimaPulse on standard local PostgreSQL 16/17
-- (Docker or bare-metal) with zero external Neon Cloud dependencies.
--
-- Creates:
-- 1. The `authenticated` role referenced by Drizzle RLS policies.
-- 2. The `auth` schema and `auth.user_id()` stub function.
-- 3. Minimal `neon_auth` schema tables so existing membership, team, and account
--    queries work identically to Neon Cloud.
-- 4. A default local engineer user for AUTH_MODE=local-single-user.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.user_id() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    '00000000-0000-4000-8000-000000000001'
  );
$$;

CREATE SCHEMA IF NOT EXISTS neon_auth;

CREATE TABLE IF NOT EXISTS neon_auth."user" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Local Engineer',
  email text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT true,
  image text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS neon_auth.session (
  id text PRIMARY KEY,
  "userId" uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  "expiresAt" timestamptz NOT NULL,
  "ipAddress" text,
  "userAgent" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS neon_auth.account (
  id text PRIMARY KEY,
  "userId" uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS neon_auth.member (
  id text PRIMARY KEY,
  "organizationId" text NOT NULL,
  "userId" uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS neon_auth.verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

INSERT INTO neon_auth."user" (id, name, email, "emailVerified")
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'Local Engineer',
  'engineer@localhost.stimapulse.local',
  true
)
ON CONFLICT (id) DO NOTHING;
