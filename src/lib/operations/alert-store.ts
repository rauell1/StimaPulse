import "server-only";
import { Redis } from "@upstash/redis";
import { runtimeConfig } from "@/lib/config/runtime";

// One durable record per deployment/recipient. No process-memory fallback.
// Pending event identity and content survive ambiguous provider responses.
export const CLAIM_ALERT = `
local raw=redis.call('GET',KEYS[1])
local state=raw and cjson.decode(raw) or {}
local now=tonumber(ARGV[1])
if (state.leaseUntil or 0)>now then return false end
local event=cjson.decode(ARGV[2])
if state.pending and state.pending.fingerprint==event.fingerprint then
  event=state.pending
else
  if not state.sentFingerprint and event.fingerprint=='ok' then return false end
  if state.sentAt and now-state.sentAt<300000 then return false end
  if state.sentFingerprint==event.fingerprint and (event.fingerprint=='ok' or now-state.sentAt<21600000) then return false end
end
state.pending=event
state.leaseToken=ARGV[3]
state.leaseUntil=now+120000
redis.call('SET',KEYS[1],cjson.encode(state))
return cjson.encode(event)`;

export const COMPLETE_ALERT = `
local raw=redis.call('GET',KEYS[1])
if not raw then return 0 end
local state=cjson.decode(raw)
if state.leaseToken~=ARGV[1] then return 0 end
if ARGV[2]=='sent' then
  state.sentFingerprint=state.pending.fingerprint
  state.sentAt=tonumber(ARGV[3])
  state.pending=nil
  state.leaseUntil=0
else
  state.leaseUntil=tonumber(ARGV[3])+60000
end
state.leaseToken=nil
redis.call('SET',KEYS[1],cjson.encode(state))
return 1`;

export type AlertEvent = { id: string; fingerprint: string; checkedAt: string; lines: string[] };
export function alertRedis() {
  const config = runtimeConfig();
  if (!config.UPSTASH_REDIS_REST_URL || !config.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error("Shared alert storage is not configured.");
  }
  return new Redis({ url: config.UPSTASH_REDIS_REST_URL, token: config.UPSTASH_REDIS_REST_TOKEN });
}
