/**
 * Redaction of sensitive fields before anything reaches a log sink.
 * Matching is case-insensitive and substring-based so variants like
 * "Authorization", "sessionToken", and "reset_token" are all caught.
 */

const SENSITIVE_KEY_FRAGMENTS = [
  "documenttext",
  "extractedtext",
  "analysisresult",
  "prompt",
  "completion",
  "password",
  "secret",
  "token",
  "cookie",
  "authorization",
  "credential",
  "apikey",
  "api_key",
  "connection_string",
  "connectionstring",
];

export const REDACTED = "[redacted]";

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return SENSITIVE_KEY_FRAGMENTS.some((fragment) =>
    normalized.includes(fragment),
  );
}

/**
 * Returns a deep copy of `value` with sensitive fields replaced by
 * "[redacted]". Handles nested objects and arrays; leaves primitives alone.
 * Depth-limited so cyclic or hostile structures cannot hang a request.
 */
export function redactSensitive(value: unknown, depth = 6): unknown {
  if (depth <= 0) return "[truncated]";
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth - 1));
  }
  if (value !== null && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      output[key] = isSensitiveKey(key)
        ? REDACTED
        : redactSensitive(entry, depth - 1);
    }
    return output;
  }
  return value;
}
