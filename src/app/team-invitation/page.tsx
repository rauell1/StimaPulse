import { auth } from "@/lib/auth";
import { TeamInvitationForm } from "./team-invitation-form";
export const dynamic = "force-dynamic";
export const metadata = { title: "Team invitation", robots: { index: false, follow: false } };
export default async function TeamInvitationPage() {
  const { data } = await auth.getSession();
  return <main id="main-content" tabIndex={-1} className="shell subscription-page"><h1>Join a StimaPulse team</h1><p>Accepting adds the invited workspace to your account. Your current workspaces remain available.</p><TeamInvitationForm verified={data?.user?.emailVerified === true} /></main>;
}
