import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { db } from "@/db";
import { waitlistEntries, emailSubscribers } from "@/db/schema";
import { desc } from "drizzle-orm";
import styles from "./audiences.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audiences - Admin" };

const SOURCE_LABEL: Record<string, string> = { landing: "Website" };
function joined(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(date);
}

export default async function AudiencesPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!session.user.emailVerified || !isSuperAdmin(session.user.email)) redirect("/workspace");

  const waitlist = await db()
    .select()
    .from(waitlistEntries)
    .orderBy(desc(waitlistEntries.createdAt));

  const subscribers = await db()
    .select()
    .from(emailSubscribers)
    .orderBy(desc(emailSubscribers.createdAt));

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1>Legacy waitlist and subscribers</h1>
        <p>View waitlist records from before public registration opened, alongside current newsletter subscriptions.</p>
      </header>

      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Waitlist ({waitlist.length})</h2>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {waitlist.length === 0 && (
                  <tr><td colSpan={4} className={styles.empty}>No waitlist entries yet.</td></tr>
                )}
                {waitlist.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.email}</td>
                    <td>
                      <span className={`${styles.badge} ${styles['badge-' + entry.status]}`}>
                        {entry.status}
                      </span>
                    </td>
                    <td>{SOURCE_LABEL[entry.source] ?? entry.source}</td>
                    <td className="admin-nowrap">{joined(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.card}>
          <h2>Newsletter subscribers ({subscribers.length})</h2>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {subscribers.length === 0 && (
                  <tr><td colSpan={3} className={styles.empty}>No subscribers yet.</td></tr>
                )}
                {subscribers.map((sub) => (
                  <tr key={sub.id}>
                    <td>{sub.email}</td>
                    <td>
                      <span className={`${styles.badge} ${styles['badge-' + sub.status]}`}>
                        {sub.status}
                      </span>
                    </td>
                    <td className="admin-nowrap">{joined(sub.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
