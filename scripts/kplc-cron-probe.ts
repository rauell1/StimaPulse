export function checkedJobResponse(body: unknown, kind: "run" | "status", now = Date.now()) {
  if (!body || typeof body !== "object") throw new Error("Response is not job JSON.");
  const value = body as Record<string, unknown>;
  if (value.job !== "kplc-tariff-sync" || value.status !== "ok" || value.tariffCount !== 9
    || typeof value.version !== "number" || value.version < 1) {
    throw new Error("The tariff job has not completed successfully. Check its status page.");
  }
  const date = kind === "run" ? value.checkedAt : value.lastSuccessfulAt;
  const runId = kind === "run" ? value.runId : value.lastRunId;
  if (typeof date !== "string" || !Number.isFinite(Date.parse(date))
    || Date.parse(date) > now + 60_000 || now - Date.parse(date) > 18 * 86_400_000
    || typeof runId !== "string" || !/^[a-f0-9-]{36}$/.test(runId)
    || (kind === "status" && value.healthy !== true)) {
    throw new Error("No recent verifiable successful tariff run.");
  }
  return { runId, checkedAt: date, version: value.version, monthlyChargesUpdated: value.monthlyChargesUpdated === true };
}

export async function readJobResponse(response: Response, kind: "run" | "status") {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Endpoint returned a website page instead of job JSON. Check the deployment and URL.");
  }
  if (!response.ok) throw new Error(`Job check returned HTTP ${response.status}. Check the status page or cron authorization.`);
  return checkedJobResponse(await response.json(), kind);
}
