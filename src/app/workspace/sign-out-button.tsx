"use client";

import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  return <button className="workspace-signout" onClick={async () => { await authClient.signOut(); window.location.assign("/"); }}>Sign out</button>;
}
