/**
 * CI-only proxy in front of serverless-redis-http. @upstash/ratelimit >= 2.1.0
 * marks its Lua scripts `#!lua flags=allow-key-locking`, an Upstash-specific
 * flag that open-source Redis rejects ("Unexpected flag in script shebang").
 * This strips only that flag and forwards everything else unchanged, so CI
 * still exercises the real limiter scripts. Never used in production.
 *
 *   node scripts/ci/redis-flag-shim.mjs <listenPort> <upstreamOrigin>
 */
import http from "node:http";

export function stripUpstashFlags(value) {
  if (typeof value === "string") {
    return value.replace(/^#!lua flags=([^\n]*)/, (_match, flags) => {
      const kept = flags.split(",").map(flag => flag.trim()).filter(flag => flag && flag !== "allow-key-locking");
      return kept.length ? `#!lua flags=${kept.join(",")}` : "#!lua";
    });
  }
  if (Array.isArray(value)) return value.map(stripUpstashFlags);
  return value;
}

export function createShim(upstream) {
  const target = new URL(upstream);
  return http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    let body = Buffer.concat(chunks);
    if (body.length) {
      try { body = Buffer.from(JSON.stringify(stripUpstashFlags(JSON.parse(body.toString("utf8"))))); }
      catch { /* not JSON: forward as is */ }
    }
    const headers = { ...request.headers, host: target.host, "content-length": String(body.length) };
    const forward = http.request({ hostname: target.hostname, port: target.port, path: request.url, method: request.method, headers }, upstreamResponse => {
      response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    });
    forward.on("error", () => { response.writeHead(502).end("upstream unavailable"); });
    forward.end(body);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [port, upstream] = process.argv.slice(2);
  createShim(upstream).listen(Number(port), "127.0.0.1", () => console.log(`redis flag shim on ${port} -> ${upstream}`));
}
