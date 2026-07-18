"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { baseUrlFromHeaders } from "@/lib/http/base-url";
import { logger } from "@/lib/observability/logger";
import { accountPreferenceSchema } from "./schemas";
import { setAccountSubscription } from "./service";

/** Result shape for the account subscription form (useActionState). */
export interface PreferenceState {
  error?: string;
  saved?: boolean;
  subscribed?: boolean;
}

/**
 * Saves the signed-in user's newsletter preference. The account email is
 * verified by the auth provider, so opting in subscribes directly (no double
 * opt-in). Category checkboxes ride in as repeated "categories" fields.
 */
export async function updateSubscriptionPreferences(
  _previous: PreferenceState,
  formData: FormData,
): Promise<PreferenceState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return { error: "Your session has expired. Please sign in again." };
  }

  const parsed = accountPreferenceSchema.safeParse({
    subscribed: formData.get("subscribed") === "true",
    categories: formData.getAll("categories").map(String),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Check the form and try again.",
    };
  }

  try {
    const result = await setAccountSubscription({
      authUserId: session.user.id,
      email: session.user.email,
      subscribed: parsed.data.subscribed,
      categories: parsed.data.categories,
      baseUrl: baseUrlFromHeaders(await headers()),
    });
    revalidatePath("/workspace/account");
    return { saved: true, subscribed: result.subscribed };
  } catch (error) {
    logger.error("subscription preference save failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    return { error: "We couldn't save your preferences. Please try again." };
  }
}
