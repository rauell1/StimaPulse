import { spawnSync } from "node:child_process";
import { e2eMigrationUrl } from "./e2e-database";

const url = e2eMigrationUrl(process.env.E2E_DATABASE_URL, process.env.PRODUCTION_DATABASE_URL);
const env = { ...process.env, DATABASE_URL_UNPOOLED: url, DATABASE_URL: url };
for (const script of ["db:migrate", "db:check", "db:schema-check", "db:seed"]) {
  console.log(`E2E database: ${script}`);
  const result = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", script], {
    env, stdio: "inherit", shell: process.platform === "win32",
  });
  if (result.error || result.status !== 0) {
    throw new Error(`E2E database preparation failed at ${script}. Browser tests were not started.`);
  }
}
