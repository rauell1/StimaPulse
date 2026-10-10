import { spawn } from "node:child_process";
import { writeFile, rename, unlink } from "node:fs/promises";

export const DEFINITIONS_STALE_MS = 48 * 60 * 60 * 1000;
export const ERROR_THRESHOLD = 3;

/** Only short machine codes leave the worker; free text could carry paths or file names. */
export function errorCode(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/^[a-z0-9_]{1,48}$/.test(message)) return message;
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|network/i.test(message)) return "network_unavailable";
  if (/timeout|aborted/i.test(message)) return "request_timeout";
  return "unexpected_error";
}

/**
 * Tracks local worker health and raises a local notification on each
 * healthy <-> unhealthy transition. The notification works while the API is
 * unreachable, which is exactly when the server cannot see the worker.
 */
export class WorkerHealth {
  constructor({ notify = async () => {}, statusFile, now = () => Date.now() } = {}) {
    this.notify = notify; this.statusFile = statusFile; this.now = now;
    this.consecutiveErrors = 0; this.lastError = undefined; this.engine = undefined; this.definitionsAt = undefined;
    this.unhealthyReason = null;
  }
  engineInfo(info) { this.engine = info.engine; this.definitionsAt = info.definitionsAt; }
  success() { this.consecutiveErrors = 0; this.lastError = undefined; return this.evaluate(); }
  failure(error) { this.consecutiveErrors += 1; this.lastError = errorCode(error); return this.evaluate(); }
  report() {
    const status = { workerVersion: "2", consecutiveErrors: this.consecutiveErrors };
    if (this.engine) status.engine = this.engine;
    if (this.definitionsAt) status.definitionsAt = this.definitionsAt;
    if (this.lastError) status.lastError = this.lastError;
    return status;
  }
  reason() {
    if (this.consecutiveErrors >= ERROR_THRESHOLD) return `repeated_errors:${this.lastError}`;
    if (!this.definitionsAt) return this.engine ? "definitions_unknown" : null;
    if (this.now() - Date.parse(this.definitionsAt) > DEFINITIONS_STALE_MS) return "definitions_stale";
    return null;
  }
  async evaluate() {
    const reason = this.reason();
    if (reason !== this.unhealthyReason) {
      const previous = this.unhealthyReason; this.unhealthyReason = reason;
      const message = reason
        ? `StimaPulse scan worker needs attention (${reason}). Uploaded files stay quarantined until it recovers.`
        : `StimaPulse scan worker recovered${previous ? ` from ${previous}` : ""}.`;
      try { await this.notify(message, Boolean(reason)); } catch { /* notification failure must not stop scanning */ }
    }
    if (this.statusFile) {
      const snapshot = { at: new Date(this.now()).toISOString(), healthy: !reason, reason, ...this.report() };
      const temporary = `${this.statusFile}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(snapshot, null, 2))
        .then(() => rename(temporary, this.statusFile))
        .catch(() => unlink(temporary).catch(() => {}));
    }
    return reason;
  }
}

/**
 * Runs STIMAPULSE_NOTIFY_COMMAND with the message as its final argument.
 * No shell is used, so the message cannot inject commands.
 */
export function commandNotifier(command, args = []) {
  if (!command) return async () => {};
  return (message, unhealthy) => new Promise(resolve => {
    const child = spawn(command, [...args, unhealthy ? "attention" : "recovered", message], { stdio: "ignore", windowsHide: true });
    const timer = setTimeout(() => { child.kill(); resolve(); }, 15_000);
    child.on("error", () => { clearTimeout(timer); resolve(); });
    child.on("exit", () => { clearTimeout(timer); resolve(); });
  });
}
