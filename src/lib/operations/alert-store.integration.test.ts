import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { CLAIM_ALERT, COMPLETE_ALERT } from "./alert-store";
const container = process.env.OPERATIONS_TEST_REDIS_CONTAINER;
const enabled = Boolean(container?.startsWith("stimapulse-ops-alert-tests"));
const exec = promisify(execFile);
describe.skipIf(!enabled)("operational alert scripts on real Redis", () => {
  const keys: string[] = [];
  const now = 1_800_000_000_000;
  const command = async (...args: string[]) => {
    const { stdout } = await exec("docker", ["--host=unix:///var/run/docker.sock", "exec", container!, "redis-cli", "--raw", ...args],
      { env: { ...process.env, DOCKER_HOST: "", DOCKER_CONTEXT: "", DOCKER_TLS_VERIFY: "", DOCKER_CERT_PATH: "" } });
    if (stdout.startsWith("ERR")) throw new Error(stdout);
    return stdout.trim();
  };
  const key = () => { const value = `alert-test:${crypto.randomUUID()}`; keys.push(value); return value; };
  const event = (fingerprint = "problem") => ({ id: crypto.randomUUID(), fingerprint, checkedAt: new Date(now).toISOString(), lines: ["Incident"] });
  const claim = (k: string, time = now, value = event(), token = "lease") => command("EVAL", CLAIM_ALERT, "1", k, String(time), JSON.stringify(value), token);
  const complete = (k: string, time = now, status = "sent", token = "lease") => command("EVAL", COMPLETE_ALERT, "1", k, token, status, String(time));
  afterAll(async () => { if (keys.length) await command("DEL", ...keys); });
  it("does not email the initial healthy state and suppresses repeat incidents", async () => {
    const k = key();
    expect(await claim(k, now, event("ok"))).toBe("");
    expect(await claim(k)).not.toBe("");
    expect(await complete(k)).toBe("1");
    expect(await claim(k, now + 60_000)).toBe("");
  });
  it("leases a concurrent incident to exactly one scheduler", async () => {
    const k = key();
    const results = await Promise.all(Array.from({ length: 12 }, () => claim(k)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });
  it("retains exact event content and identity after uncertain delivery", async () => {
    const k = key();
    const first = await claim(k);
    await complete(k, now, "failed");
    expect(await claim(k, now + 59_000)).toBe("");
    expect(JSON.parse(await claim(k, now + 61_000))).toEqual(JSON.parse(first));
  });
  it("sends changed incidents after cooldown, six-hour reminders and one recovery", async () => {
    const k = key();
    await claim(k); await complete(k);
    expect(await claim(k, now + 60_000, event("changed"))).toBe("");
    expect(await claim(k, now + 300_001, event("changed"))).not.toBe("");
    await complete(k, now + 300_001);
    expect(await claim(k, now + 21_900_002, event("changed"))).not.toBe("");
    await complete(k, now + 21_900_002);
    expect(await claim(k, now + 22_200_003, event("ok"))).not.toBe("");
    await complete(k, now + 22_200_003);
    expect(await claim(k, now + 100_000_000, event("ok"))).toBe("");
  });
  it("fences a stale scheduler after another scheduler takes its expired lease", async () => {
    const k = key();
    await claim(k, now, event(), "old");
    await claim(k, now + 120_001, event(), "new");
    expect(await complete(k, now + 120_002, "sent", "old")).toBe("0");
    expect(await complete(k, now + 120_002, "sent", "new")).toBe("1");
  });
});
