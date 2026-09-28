import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { NewsletterForm } from "./newsletter-form";
import styles from "./newsletters.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Newsletters - Admin" };

export default async function NewslettersPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1>Send Newsletter</h1>
        <p>Draft a message and send it to your targeted audiences.</p>
      </header>

      <section className={styles.compose}>
        <NewsletterForm />
      </section>
    </div>
  );
}
