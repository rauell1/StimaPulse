/** Read-only probes: never send an email or publish a background job. */
type Config = {
  RESEND_API_KEY?: string; EMAIL_FROM?: string;
  UPSTASH_REDIS_REST_URL?: string; UPSTASH_REDIS_REST_TOKEN?: string;
  QSTASH_URL?: string; QSTASH_TOKEN?: string; QSTASH_CURRENT_SIGNING_KEY?: string; QSTASH_NEXT_SIGNING_KEY?: string;
};
export type ServiceHealth = { name: string; status: "ok" | "error" | "warning"; details: string };

async function probe(name: string, url: string, token: string, verify: (body: unknown) => string,
  rejected?: (status: number, body: unknown) => ServiceHealth | undefined): Promise<ServiceHealth> {
  const started = performance.now();
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const known = rejected?.(response.status, await response.json().catch(() => undefined));
      return known ?? { name, status: "error", details: `Provider check returned HTTP ${response.status}. Check credentials, permissions and provider status.` };
    }
    const details = verify(await response.json());
    return { name, status: "ok", details: `${details} (${Math.round(performance.now() - started)}ms).` };
  } catch {
    return { name, status: "error", details: "Live check failed or timed out. Check connectivity and provider configuration." };
  }
}

export async function checkDeliveryServices(env: Config): Promise<ServiceHealth[]> {
  const missing = (name: string, details: string): ServiceHealth => ({ name, status: "error", details });
  return Promise.all([
    env.RESEND_API_KEY && env.EMAIL_FROM
      ? probe("Resend Email", "https://api.resend.com/domains", env.RESEND_API_KEY, body => {
        const domain = env.EMAIL_FROM!.match(/@([^>\s]+)/)?.[1]?.toLowerCase();
        const domains = (body as { data?: { name: string; status: string }[] })?.data;
        if (!domain || !Array.isArray(domains) || !domains.some(d => d.name.toLowerCase() === domain && d.status === "verified")) throw new Error("Sender domain not verified");
        return "API authenticated; sending domain verified. Inbox delivery is tracked separately";
      }, (status, body) => status === 401 && (body as { name?: string })?.name === "restricted_api_key"
        // A sending-only key is the safer setup, but Resend refuses it the domain list.
        ? { name: "Resend Email", status: "ok", details: "Sending-only API key accepted. Domain status needs a full-access key, so check it in Resend. Inbox delivery is tracked separately." }
        : undefined) : Promise.resolve(missing("Resend Email", "Missing RESEND_API_KEY or EMAIL_FROM.")),
    env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
      ? probe("Redis (Upstash)", `${env.UPSTASH_REDIS_REST_URL.replace(/\/$/, "")}/ping`, env.UPSTASH_REDIS_REST_TOKEN, body => {
        if ((body as { result?: string })?.result !== "PONG") throw new Error("Invalid Redis response");
        return "Authenticated Redis PING succeeded";
      }) : Promise.resolve(missing("Redis (Upstash)", "Missing Redis REST URL or token.")),
    env.QSTASH_TOKEN && env.QSTASH_CURRENT_SIGNING_KEY && env.QSTASH_NEXT_SIGNING_KEY
      ? probe("QStash (Jobs)", `${(env.QSTASH_URL || "https://qstash.upstash.io").replace(/\/+$/, "")}/v2/schedules`, env.QSTASH_TOKEN, body => {
        if (!Array.isArray(body)) throw new Error("Invalid QStash response");
        return "API authenticated; signing keys configured. Job execution is checked under Background execution";
      }) : Promise.resolve(missing("QStash (Jobs)", "Missing QStash token or signing keys.")),
  ]);
}
