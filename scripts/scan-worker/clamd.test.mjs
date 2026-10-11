import { test } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { once } from "node:events";
import { scanBuffer, clamdVersion } from "./clamd.mjs";

for (const [reply, expected] of [["stream: OK\0", "clean"], ["stream: Eicar-Signature FOUND\0", "infected"], ["stream: size limit ERROR\0", null], ["OK\0", null]]) {
  test(`protocol response ${JSON.stringify(reply)}`, async () => {
    let received = Buffer.alloc(0);
    const server = net.createServer(socket => socket.on("data", chunk => {
      received = Buffer.concat([received, chunk]);
      // Header (10), one chunk length (4), payload (3), terminator (4).
      if (received.length === 21) socket.end(reply);
    }));
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    try {
      const scan = scanBuffer(Buffer.from("abc"), { port: server.address().port, timeoutMs: 1000 });
      if (expected) assert.equal(await scan, expected); else await assert.rejects(scan);
      assert.equal(received.subarray(0, 10).toString(), "zINSTREAM\0");
      assert.equal(received.readUInt32BE(10), 3);
      assert.equal(received.subarray(14, 17).toString(), "abc");
      assert.equal(received.readUInt32BE(17), 0);
    } finally { server.close(); }
  });
}
test("offline scanner times out rather than marking clean", async () => {
  const sockets = [];
  const server = net.createServer(socket => { sockets.push(socket); socket.resume(); });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  try { await assert.rejects(scanBuffer(Buffer.from("abc"), { port: server.address().port, timeoutMs: 50 }), /scan_timeout/); }
  finally { sockets.forEach(socket => socket.destroy()); server.close(); }
});

test("an invalid VERSION reply rejects without crashing the worker process", async () => {
  const server = net.createServer(socket => socket.on("data", () => socket.end("INVALID VERSION\0")));
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  try { await assert.rejects(clamdVersion({ port: server.address().port }), /clamd_unavailable/); }
  finally { server.close(); }
});
