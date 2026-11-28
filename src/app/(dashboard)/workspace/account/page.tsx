import { LegalAcceptanceCard } from "@/features/legal/acceptance-card";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SessionManager, VerificationControl } from "@/features/authentication/components/recovery-form";
import { SubscriptionPreferences } from "@/features/newsletter/components/subscription-preferences";
import { getAccountSubscription } from "@/features/newsletter/service";
import { requestAccountDeletion } from "@/features/account-deletion/actions";
export const metadata = { title: "Account", robots: { index: false } };
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ deletion?: string }> }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in?next=%2Faccount");
  const query = await searchParams;
  const subscription = await getAccountSubscription(session.user.email);
  return <main className="workspace-content account-page"><header className="ws-header"><h1>Your account</h1><p className="ws-muted">Your email, the messages we send you, and the devices you are signed in on.</p></header><section className="ws-card account-profile"><h2>Your profile</h2><p>The email you sign in with.</p><p className="account-email">{session.user.email}</p><VerificationControl email={session.user.email} verified={session.user.emailVerified === true} /></section><SubscriptionPreferences initialSubscribed={subscription.subscribed} initialCategories={subscription.categories} /><SessionManager /><LegalAcceptanceCard /><section className="ws-card account-danger"><h2>Delete your account</h2><p>Request deletion of your account and personal data. Shared workspace records remain available to other members; deletion of a workspace where you are the last member also removes its files and reports. Backup and provider retention are handled separately. We will email a one-hour confirmation link before deletion proceeds.</p>{query.deletion === "requested" && <p className="auth-success" role="status">Check your inbox for the account deletion confirmation link.</p>}<form action={requestAccountDeletion}><button className="danger-button" type="submit">Delete account</button></form></section></main>;
}
