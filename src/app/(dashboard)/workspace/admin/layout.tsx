import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import styles from "./admin.module.css";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect("/auth/sign-in");
  if (!isSuperAdmin(session.user.email)) redirect("/workspace");

  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHeader}>
          <h3>Superadmin</h3>
        </div>
        <nav className={styles.nav}>
          <Link href="/workspace/admin/audiences" className={styles.navLink}>Audiences & Logs</Link>
          <Link href="/workspace/admin/newsletters" className={styles.navLink}>Send Newsletter</Link>
          <Link href="/workspace/admin/catalog" className={styles.navLink}>Sizing Catalog</Link>
        </nav>
      </aside>
      <main className={styles.main}>
        {children}
      </main>
    </div>
  );
}
