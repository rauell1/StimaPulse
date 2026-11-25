import { defineConfig } from "drizzle-kit";

// Migrations prefer DATABASE_URL_UNPOOLED (Neon direct connection) and fall
// back to DATABASE_URL for standard local/self-hosted PostgreSQL setups.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required for drizzle-kit.");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
