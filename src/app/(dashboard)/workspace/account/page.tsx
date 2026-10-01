import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SessionManager, VerificationControl } from "@/features/authentication/components/recovery-form";
import { SubscriptionPreferences } from "@/features/newsletter/components/subscription-preferences";
import { getAccountSubscription } from "@/features/newsletter/service";
import { requestAccountDeletion } from "@/features/account-deletion/actions";
export const metadata = { title: "Account", robots: { index: false } };
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ deletion?: string }> }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const query = await searchParams;
  const subscription = await getAccountSubscription(session.user.email);
  return <main className="workspace-content account-page"><header><p className="eyebrow"><span /> Settings</p><h1>Account</h1><p className="ws-muted">Email, newsletter preferences, active sessions and account deletion.</p></header><section className="ws-card"><h2>Email address</h2><p>{session.user.email}</p><VerificationControl email={session.user.email} verified={session.user.emailVerified === true} /></section><SubscriptionPreferences initialSubscribed={subscription.subscribed} initialCategories={subscription.categories} /><SessionManager /><section className="ws-card account-danger"><h2>Danger zone</h2><p>Permanently delete your account, projects, scenarios, reports and organization memberships. We will email a one-hour confirmation link before anything is deleted.</p>{query.deletion === "requested" && <p className="auth-success" role="status">Check your inbox for the account deletion confirmation link.</p>}<form action={requestAccountDeletion}><button className="danger-button" type="submit">Delete account</button></form></section></main>;
}
