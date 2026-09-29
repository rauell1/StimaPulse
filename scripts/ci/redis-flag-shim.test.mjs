import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { createShim, stripUpstashFlags } from "./redis-flag-shim.mjs";

test("strips only the Upstash allow-key-locking flag", () => {
  assert.equal(stripUpstashFlags("#!lua flags=allow-key-locking\n  local key = KEYS[1]"), "#!lua\n  local key = KEYS[1]");
  assert.equal(stripUpstashFlags("#!lua flags=no-writes,allow-key-locking\nreturn 1"), "#!lua flags=no-writes\nreturn 1");
  assert.equal(stripUpstashFlags("return 'flags=allow-key-locking'"), "return 'flags=allow-key-locking'");
  assert.deepEqual(stripUpstashFlags([["eval", "#!lua flags=allow-key-locking\nreturn 1", 0], ["get", "k"]]), [["eval", "#!lua\nreturn 1", 0], ["get", "k"]]);
});

test("forwards method, path, auth and rewritten JSON body; relays status and body", async () => {
  let seen;
  const upstream = http.createServer(async (request, response) => {
    let raw = ""; for await (const chunk of request) raw += chunk;
    seen = { method: request.method, url: request.url, auth: request.headers.authorization, body: JSON.parse(raw) };
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ result: 1 }));
  });
  upstream.listen(0, "127.0.0.1"); await once(upstream, "listening");
  const shim = createShim(`http://127.0.0.1:${upstream.address().port}`);
  shim.listen(0, "127.0.0.1"); await once(shim, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${shim.address().port}/pipeline`, { method: "POST", headers: { authorization: "Bearer ci", "content-type": "application/json" },
      body: JSON.stringify([["evalsha", "abc", 1, "k"], ["eval", "#!lua flags=allow-key-locking\nreturn 1", 0]]) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { result: 1 });
    assert.deepEqual(seen, { method: "POST", url: "/pipeline", auth: "Bearer ci", body: [["evalsha", "abc", 1, "k"], ["eval", "#!lua\nreturn 1", 0]] });
  } finally { shim.close(); upstream.close(); }
});
