import { defineConfig } from "drizzle-kit";

// Migrations always run over the direct (unpooled) connection; application
// traffic uses the pooled DATABASE_URL via src/db/index.ts.
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  throw new Error("DATABASE_URL_UNPOOLED is required for drizzle-kit.");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
