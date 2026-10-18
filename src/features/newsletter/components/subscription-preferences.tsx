"use client";

import { useActionState, useState } from "react";
import {
  EMAIL_CATEGORIES,
  EMAIL_CATEGORY_DESCRIPTIONS,
  EMAIL_CATEGORY_LABELS,
  type EmailCategory,
} from "@/lib/email/categories";
import {
  updateSubscriptionPreferences,
  type PreferenceState,
} from "@/features/newsletter/actions";

/**
 * Account-page control for the signed-in user's newsletter preference. The
 * master toggle governs whether any email is sent; the category checkboxes
 * refine what. Submitting posts to the updateSubscriptionPreferences action.
 */
export function SubscriptionPreferences({
  initialSubscribed,
  initialCategories,
}: {
  initialSubscribed: boolean;
  initialCategories: EmailCategory[];
}) {
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [categories, setCategories] = useState<Set<EmailCategory>>(
    new Set(initialCategories),
  );
  const [state, formAction, pending] = useActionState<PreferenceState, FormData>(
    updateSubscriptionPreferences,
    {},
  );

  function toggleCategory(category: EmailCategory, checked: boolean) {
    setCategories((current) => {
      const next = new Set(current);
      if (checked) next.add(category);
      else next.delete(category);
      return next;
    });
  }

  return (
    <section className="ws-card account-newsletter">
      <h2>Email preferences</h2>
      <p className="ws-muted">
        Receive relevant, brand-tailored updates about StimaPulse. You control
        exactly what arrives, and can turn it all off at any time.
      </p>
      <form action={formAction}>
        <input type="hidden" name="subscribed" value={String(subscribed)} />
        <label className="newsletter-toggle">
          <input
            type="checkbox"
            checked={subscribed}
            onChange={(event) => setSubscribed(event.target.checked)}
          />
          <span>Receive StimaPulse emails</span>
        </label>

        <fieldset
          className="newsletter-categories"
          disabled={!subscribed}
          aria-label="Email categories"
        >
          {EMAIL_CATEGORIES.map((category) => (
            <label key={category}>
              <input
                type="checkbox"
                name="categories"
                value={category}
                checked={categories.has(category)}
                onChange={(event) =>
                  toggleCategory(category, event.target.checked)
                }
              />
              <span>
                <strong>{EMAIL_CATEGORY_LABELS[category]}</strong>
                <small>{EMAIL_CATEGORY_DESCRIPTIONS[category]}</small>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="newsletter-actions">
          <button className="primary-button" disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : "Save preferences"}
          </button>
          {state.error ? (
            <p className="auth-error" role="alert" aria-live="polite">
              {state.error}
            </p>
          ) : (
            <p className="auth-success" role="status" aria-live="polite">
              {state.saved
                ? state.subscribed
                  ? "Saved. You are subscribed."
                  : "Saved. You will no longer receive emails."
                : ""}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
