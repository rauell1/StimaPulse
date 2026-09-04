import Link from "next/link";
import { LogoMark } from "@/features/brand/logo";
import "@/app/globals.css"; // Reuse global styles

export const metadata = {
  title: "Supplier Exchange | SafariCharge",
  description: "Secure supplier quotation portal",
};

export default function ExchangeLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="exchange-page" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="workspace-topbar">
        <div className="workspace-nav shell" style={{ display: "flex", justifyContent: "space-between" }}>
          <div className="brand">
            <LogoMark size={28} />
            <span style={{ fontWeight: 600, marginLeft: "12px" }}>SafariCharge Supplier Exchange</span>
          </div>
          <div className="workspace-nav-right">
            <span className="ws-muted">Secure Quotation Portal</span>
          </div>
        </div>
      </header>

      <main className="exchange-main shell" style={{ padding: "48px 24px", flexGrow: 1, maxWidth: "1000px", margin: "0 auto", width: "100%" }}>
        {children}
      </main>

      <footer style={{ borderTop: "1px solid var(--border-subtle)", padding: "24px 0", textAlign: "center" }}>
        <p className="ws-muted" style={{ fontSize: "0.875rem" }}>
          Powered by SafariCharge. Your bid is securely isolated and encrypted.
        </p>
      </footer>
    </div>
  );
}
