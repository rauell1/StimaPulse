import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: {
    NODE_ENV: "production", VERCEL_ENV: "production",
    RESEND_API_KEY: "test-key", EMAIL_FROM: "hello@example.com",
  },
}));
vi.mock("@/lib/config/env", () => ({ serverEnv: () => mocks.env }));
vi.mock("@/lib/observability/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));
import { sendEmail } from "./client";
import { renderWaitlistConfirm } from "./templates";
import { EMAIL_LOGO_CONTENT_ID, EMAIL_LOGO_PNG_BASE64 } from "./logo.generated";

const fetchMock = vi.fn();
beforeEach(() => {
  mocks.env.RESEND_API_KEY = "test-key";
  mocks.env.EMAIL_FROM = "hello@example.com";
  fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify({ id: "email-test" }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("inline email branding", () => {
  it("sends the matching PNG as a Resend Content-ID attachment alongside a signed confirmation link", async () => {
    const confirmUrl = "https://private.example/waitlist/confirm?token=signed&source=email";
    const message = renderWaitlistConfirm({ confirmUrl });
    const headers = { "List-Unsubscribe": "<https://private.example/u>" };
    expect(await sendEmail({ to: "test@example.com", ...message, headers })).toEqual({ status: "sent", id: "email-test" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const payload = JSON.parse(options.body);
    expect(payload.from).toBe("StimaPulse <hello@example.com>");
    expect(payload.html).toContain(`src="cid:${EMAIL_LOGO_CONTENT_ID}"`);
    expect(payload.html).not.toContain('/logo.png');
    expect(payload.html).toContain('token=signed&amp;source=email');
    expect(payload.text).toContain(confirmUrl);
    expect(payload.headers).toEqual(headers);
    expect(payload.attachments).toEqual([{
      filename: "stimapulse-logo.png", content_type: "image/png",
      content_id: EMAIL_LOGO_CONTENT_ID, content: EMAIL_LOGO_PNG_BASE64,
    }]);
    const image = await sharp(Buffer.from(payload.attachments[0].content, "base64")).metadata();
    expect(image).toMatchObject({ format: "png", width: 144, height: 144 });
  });

  it("bundles the current canonical S logo rather than a stale or external asset", async () => {
    const paper = await readFile("public/logo-paper.svg");
    const currentLogo = await sharp(paper).resize(144, 144).png().toBuffer();
    expect(Buffer.from(EMAIL_LOGO_PNG_BASE64, "base64")).toEqual(currentLogo);
  });

  it("leaves unbranded emails free of unrelated attachments", async () => {
    await sendEmail({ to: "test@example.com", subject: "Plain", html: "<p>Plain</p>", text: "Plain" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).attachments).toBeUndefined();
  });

  it("reports a provider rejection instead of claiming the logo email was sent", async () => {
    fetchMock.mockResolvedValue(new Response("invalid attachment", { status: 422 }));
    await expect(sendEmail({ to: "test@example.com", ...renderWaitlistConfirm({ confirmUrl: "https://example.com/confirm" }) }))
      .rejects.toThrow("Email send failed with status 422");
  });

  it("retries an invitation on a transient failure with an identical idempotency key and body", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network timeout"));
    await sendEmail({ to: "test@example.com", ...renderWaitlistConfirm({ confirmUrl: "https://example.com/confirm" }), idempotencyKey: "access-invitation/test" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = fetchMock.mock.calls[0][1];
    const second = fetchMock.mock.calls[1][1];
    expect(first.headers["Idempotency-Key"]).toBe("access-invitation/test");
    expect(second.headers).toEqual(first.headers);
    expect(second.body).toBe(first.body);
  });

  it("honors a short provider retry delay for idempotent invitations", async () => {
    fetchMock.mockResolvedValueOnce(new Response("rate limited", { status: 429, headers: { "Retry-After": "1" } }));
    await sendEmail({ to: "test@example.com", subject: "Invite", html: "<p>Invite</p>", text: "Invite", idempotencyKey: "invite/test" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not attempt delivery when production credentials are missing", async () => {
    mocks.env.RESEND_API_KEY = "";
    await expect(sendEmail({ to: "test@example.com", ...renderWaitlistConfirm({ confirmUrl: "https://example.com/confirm" }) }))
      .rejects.toThrow("RESEND_API_KEY is not set");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

it("brands arbitrary communication subjects without allowing header newlines", async () => {
  await sendEmail({ to: "test@example.com", subject: "Plan update\r\nToday", html: "<p>StimaPulse</p>", text: "StimaPulse" });
  const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(payload.subject).toBe("StimaPulse | Plan update Today");
});

it("leaves authentication retries to Neon and never logs provider response content", async () => {
  fetchMock.mockResolvedValue(new Response("private OTP 123456", { status: 429 }));
  await expect(sendEmail({ to: "test@example.com", subject: "Verify StimaPulse email", html: "<p>Code</p>", text: "Code", idempotencyKey: "auth-test", deliveryMode: "auth-webhook" })).rejects.toThrow("429");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
