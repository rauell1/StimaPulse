"use client";

import { useState } from "react";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      // Loaded on click so the auth client is not part of every workspace page.
      const { authClient } = await import("@/lib/auth-client");
      const result = await authClient.signOut();
      if (result.error) throw new Error("Sign-out failed");
      // Purge legacy workers' private HTML even before an updated worker activates.
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => key.startsWith("stimapulse-")).map(key => caches.delete(key)));
      }
      // A full navigation discards authenticated router and client caches.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      setError("Unable to sign out. Please try again.");
      setPending(false);
    }

  }

  return (
    <><button
      className="workspace-signout"
      onClick={handleSignOut}
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>{error && <p role="alert">{error}</p>}</>
  );
}
