import net from "node:net";
import { once } from "node:events";

// Only loopback: clamd has neither TLS nor authentication.
export function scanBuffer(bytes, { port = 3310, timeoutMs = 150_000 } = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    let reply = Buffer.alloc(0);
    const timer = setTimeout(() => socket.destroy(new Error("scan_timeout")), timeoutMs);
    const finish = (error, value) => {
      clearTimeout(timer); socket.destroy();
      if (error) reject(error); else resolve(value);
    };
    socket.on("error", error => finish(error));
    socket.on("end", () => { if (!reply.includes(0)) finish(new Error("incomplete_scan_reply")); });
    socket.on("data", chunk => {
      reply = Buffer.concat([reply, chunk]);
      if (reply.length > 8192) return finish(new Error("oversized_scan_reply"));
      const end = reply.indexOf(0); if (end < 0) return;
      const text = reply.subarray(0, end).toString("utf8");
      if (text === "stream: OK") finish(null, "clean");
      else if (/^stream: .+ FOUND$/.test(text)) finish(null, "infected");
      else finish(new Error("scan_rejected_or_incomplete"));
    });
    socket.on("connect", async () => {
      try {
        socket.write("zINSTREAM\0");
        for (let offset = 0; offset < bytes.length; offset += 65536) {
          const chunk = bytes.subarray(offset, offset + 65536);
          const length = Buffer.alloc(4); length.writeUInt32BE(chunk.length);
          socket.write(length);
          if (!socket.write(chunk)) await once(socket, "drain");
        }
        socket.write(Buffer.alloc(4));
      } catch (error) { finish(error); }
    });
  });
}

/**
 * Engine and signature database identity, e.g.
 * "ClamAV 1.4.1/27400/Mon Sep 28 08:25:44 2026". Used for freshness reporting.
 */
export function clamdVersion({ port = 3310, timeoutMs = 5_000 } = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    let reply = Buffer.alloc(0);
    const timer = setTimeout(() => socket.destroy(new Error("clamd_timeout")), timeoutMs);
    const finish = (error, value) => { clearTimeout(timer); socket.destroy(); if (error) reject(error); else resolve(value); };
    socket.on("error", () => finish(new Error("clamd_unavailable")));
    socket.on("end", () => { if (!reply.includes(0)) finish(new Error("clamd_unavailable")); });
    socket.on("data", chunk => {
      reply = Buffer.concat([reply, chunk]);
      if (reply.length > 1024) return finish(new Error("clamd_unavailable"));
      const end = reply.indexOf(0); if (end < 0) return;
      try { finish(null, parseVersion(reply.subarray(0, end).toString("utf8"))); }
      catch { finish(new Error("clamd_unavailable")); }
    });
    socket.on("connect", () => socket.write("zVERSION\0"));
  });
}

export function parseVersion(text) {
  const match = /^ClamAV ([\d.]+)(?:\/(\d+)\/(.+))?$/.exec(text.trim());
  if (!match) throw new Error("clamd_unavailable");
  const definitions = match[3] ? new Date(match[3]) : null;
  return {
    engine: match[2] ? `ClamAV ${match[1]}/${match[2]}` : `ClamAV ${match[1]}`,
    definitionsAt: definitions && Number.isFinite(definitions.getTime()) ? definitions.toISOString() : undefined,
  };
}
