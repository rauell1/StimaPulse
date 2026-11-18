#!/usr/bin/env node
/**
 * Copies the Upstash Redis REST settings from the GitHub repository secrets to
 * the Worker, so the rate limiter (and with it sign-in) uses the same values
 * the build was checked against. Values are never printed: only what kind of
 * address the secret holds. A missing or unusable address is reported and
 * skipped, never sent.
 */
import { spawnSync } from "node:child_process";

const strip = value => value?.trim().replace(/^(['"])(.*)\1$/, "$2").trim() || undefined;
const raw = strip(process.env.UPSTASH_REDIS_REST_URL);
const token = strip(process.env.UPSTASH_REDIS_REST_TOKEN);

function describe(value) {
  if (!value) return "missing";
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value)?.[1]?.toLowerCase();
  return scheme ? `${scheme}:// address (${value.length} characters)` : `not a URL (${value.length} characters)`;
}

let url = raw;
if (url && /^rediss?:\/\//i.test(url)) {
  try { url = `https://${new URL(url).hostname}`; } catch { /* reported below */ }
}
url = url?.replace(/\/+$/, "");

console.log(`GitHub UPSTASH_REDIS_REST_URL: ${describe(raw)}`);
console.log(`GitHub UPSTASH_REDIS_REST_TOKEN: ${token ? `set (${token.length} characters)` : "missing"}`);
if (!url || !/^https:\/\/[^\s#$./?].\S*$/.test(url) || !token) {
  console.log("::warning::The Redis secrets in GitHub are missing or not an https:// REST URL, so the Worker's copies were left as they are.");
  process.exit(0);
}

const result = spawnSync("npx", ["wrangler", "secret", "bulk"], {
  input: JSON.stringify({ UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token }),
  stdio: ["pipe", "inherit", "inherit"],
});
if (result.status !== 0) {
  console.log("::warning::Could not update the Worker's Redis secrets.");
  process.exit(0);
}
console.log("Worker Redis secrets updated from GitHub.");
