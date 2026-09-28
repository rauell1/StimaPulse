import { describe, expect, it } from "vitest";
import { redactSensitive, REDACTED } from "./redact";

describe("redactSensitive", () => {
  it("redacts common credential keys at any depth", () => {
    const input = {
      email: "user@example.com",
      password: "hunter2",
      nested: {
        Authorization: "Bearer abc",
        sessionToken: "tok",
        reset_token: "r",
        apiKey: "k",
      },
    };
    const output = redactSensitive(input) as Record<string, unknown>;
    expect(output.email).toBe("user@example.com");
    expect(output.password).toBe(REDACTED);
    const nested = output.nested as Record<string, unknown>;
    expect(nested.Authorization).toBe(REDACTED);
    expect(nested.sessionToken).toBe(REDACTED);
    expect(nested.reset_token).toBe(REDACTED);
    expect(nested.apiKey).toBe(REDACTED);
  });

  it("redacts cookie and connection-string style keys", () => {
    const output = redactSensitive({
      cookieHeader: "sid=1",
      CONNECTION_STRING: "postgres://u:p@h/db",
    }) as Record<string, unknown>;
    expect(output.cookieHeader).toBe(REDACTED);
    expect(output.CONNECTION_STRING).toBe(REDACTED);
  });

  it("walks arrays", () => {
    const output = redactSensitive([{ token: "x" }, "plain"]) as unknown[];
    expect((output[0] as Record<string, unknown>).token).toBe(REDACTED);
    expect(output[1]).toBe("plain");
  });

  it("stops at the depth limit instead of hanging", () => {
    type Cyclic = { self?: Cyclic };
    const cyclic: Cyclic = {};
    cyclic.self = cyclic;
    expect(() => redactSensitive(cyclic)).not.toThrow();
  });

  it("does not mutate the input", () => {
    const input = { password: "p" };
    redactSensitive(input);
    expect(input.password).toBe("p");
  });
});

it("redacts document and model content", () => {
  expect(redactSensitive({ documentText: "private", extractedText: "private", analysisResult: { name: "private" }, prompt: "private", completion: "private" })).toEqual({ documentText: REDACTED, extractedText: REDACTED, analysisResult: REDACTED, prompt: REDACTED, completion: REDACTED });
});
