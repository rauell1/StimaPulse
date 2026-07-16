import { auth } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignOutButton } from "./sign-out-button";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  const firstName = session?.user?.name?.split(" ")[0] || "there";
  return (
    <main className="workspace-page shell">
      <nav className="workspace-nav">
        <Link className="brand" href="/"><span>SafariCharge</span><small>V2</small></Link>
        <SignOutButton />
      </nav>
      <header>
        <p className="eyebrow"><span /> Your energy workspace</p>
        <h1>Good to see you, {firstName}.</h1>
        <p>Start with the site. SafariCharge will carry one shared model through sizing, economics, and the final decision.</p>
      </header>
      <section className="workspace-steps">
        <article><span>01</span><h2>Describe the site</h2><p>Add location, demand, tariff, and resilience targets.</p><button>Start site profile →</button></article>
        <article><span>02</span><h2>Shape the system</h2><p>Size solar, storage, charging, and backup assets.</p><small>Opens after site profile</small></article>
        <article><span>03</span><h2>Make the decision</h2><p>Compare coverage, cost, resilience, and return.</p><small>Opens after system design</small></article>
      </section>
    </main>
  );
}
