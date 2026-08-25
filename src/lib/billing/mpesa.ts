import { db } from "@/db";
import { mpesaAuthTokens } from "@/db/schema";
import { gt } from "drizzle-orm";

export async function getDarajaToken(environment: "sandbox" | "live" = "sandbox"): Promise<string> {
  // Check cache
  const cached = await db()
    .select()
    .from(mpesaAuthTokens)
    .where(gt(mpesaAuthTokens.expiresAt, new Date()))
    .limit(1);

  if (cached.length > 0) {
    return cached[0].accessToken;
  }

  // In real implementation:
  // 1. Base64 encode ConsumerKey:ConsumerSecret
  // 2. Fetch from Safaricom /oauth/v1/generate?grant_type=client_credentials
  
  const mockToken = "mock_token_" + Date.now();
  const mockExpiresAt = new Date(Date.now() + 3500 * 1000); // Daraja tokens live for 3599s

  await db().insert(mpesaAuthTokens).values({
    accessToken: mockToken,
    expiresAt: mockExpiresAt,
    environment,
  });

  return mockToken;
}

export async function initiateStkPush(phoneNumber: string, amount: number, checkoutRequestId: string) {
  const token = await getDarajaToken();
  // STK logic using the cached token...
  return {
    ResponseCode: "0",
    ResponseDescription: "Success. Request accepted for processing",
    CheckoutRequestID: checkoutRequestId,
    MerchantRequestID: "req_" + Date.now(),
    CustomerMessage: "Success. Request accepted for processing"
  };
}

export async function registerC2BUrls() {
  const token = await getDarajaToken();
  // In real implementation:
  // POST /mpesa/c2b/v1/registerurl
  // Payload: { ShortCode, ResponseType: "Completed", ConfirmationURL, ValidationURL }
  return { ResponseCode: "0", ResponseDescription: "Success" };
}

export async function initiateB2C(phoneNumber: string, amount: number, conversationId: string) {
  const token = await getDarajaToken();
  // In real implementation:
  // POST /mpesa/b2c/v1/paymentrequest
  // SecurityCredential, InitiatorName, CommandID, etc.
  return {
    ConversationID: conversationId,
    OriginatorConversationID: "org_" + Date.now(),
    ResponseCode: "0",
    ResponseDescription: "Accept the service request successfully."
  };
}
