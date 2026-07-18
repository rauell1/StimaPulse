import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SessionManager, VerificationControl } from "@/features/authentication/components/recovery-form";
import { SubscriptionPreferences } from "@/features/newsletter/components/subscription-preferences";
import { getAccountSubscription } from "@/features/newsletter/service";
export const metadata = { title: "Account security | SafariCharge V2", robots: { index: false } };
export default async function AccountPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const subscription = await getAccountSubscription(session.user.email);
  return <main className="workspace-content account-page"><header><p className="eyebrow"><span /> Account</p><h1>Security and sessions</h1></header><section className="ws-card"><h2>Email address</h2><p>{session.user.email}</p><VerificationControl email={session.user.email} verified={session.user.emailVerified === true} /></section><SubscriptionPreferences initialSubscribed={subscription.subscribed} initialCategories={subscription.categories} /><SessionManager /></main>;
}
