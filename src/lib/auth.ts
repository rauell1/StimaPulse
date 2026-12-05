import { cookies } from "next/headers";
import { authSdk } from "@/lib/auth-sdk";
import { isUserErasureBlocked } from "@/lib/auth/erasure-cache";

const sdkAuth = authSdk;
const NEON_AUTH_COOKIE_PREFIX = "__Secure-neon-auth.";

async function hasNoNeonAuthCookies(): Promise<boolean> {
  if (process.env.AUTH_MODE === "local-single-user") return false;
  try {
    const store = await cookies();
    return store.getAll().every((cookie) => !cookie.name.startsWith(NEON_AUTH_COOKIE_PREFIX));
  } catch {
    // Outside a Next.js request scope (such as direct unit tests), delegate to sdkAuth.
    return false;
  }
}

/**
 * Server-side Neon Auth integration for pages, route handlers and actions.
 * The SDK itself lives in "@/lib/auth-sdk" (the proxy uses it directly).
 */

/** Reject cached sessions as soon as a verified erasure request is persisted. */
export const auth = new Proxy(sdkAuth, {
  get(target, property, receiver) {
    if (property === "getSession") return async (...args: Parameters<typeof sdkAuth.getSession>) => {
      if (args.length === 0 && await hasNoNeonAuthCookies()) {
        return { data: null, error: null } as Awaited<ReturnType<typeof sdkAuth.getSession>>;
      }
      const result = await target.getSession(...args);
      if (result?.data?.user) {
        if (await isUserErasureBlocked(result.data.user.id)) return { ...result, data: null };
      }
      return result;
    };
    return Reflect.get(target, property, receiver);
  },
});
