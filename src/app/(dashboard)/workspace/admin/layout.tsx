import type { ReactNode } from "react";
import { auth } from "@/lib/auth";
import { isSuperAdmin } from "@/lib/admin";
import { AdminNav } from "./admin-nav";
import "./admin.css";

// Navigation only: every admin page and action still checks access itself.
// The catalog is also open to organization owners, who do not get this menu.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { data: session } = await auth.getSession();
  const platformAdmin = Boolean(session?.user?.emailVerified && isSuperAdmin(session.user.email));
  return <div className="admin-responsive">{platformAdmin && <AdminNav />}{children}</div>;
}
