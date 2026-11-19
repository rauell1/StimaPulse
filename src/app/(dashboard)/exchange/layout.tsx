import { LogoMark } from "@/features/brand/logo";
import "@/app/globals.css"; // Reuse global styles
import "./exchange.css";

export const metadata = {
  title: "Supplier Exchange",
  description: "Secure supplier quotation portal",
  robots: { index: false, follow: false },
};

export default function ExchangeLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="exchange-page">
      <header className="workspace-topbar">
        <div className="workspace-nav shell">
          <div className="brand">
            <LogoMark size={28} />
            <span className="exchange-brand-name">StimaPulse Supplier Exchange</span>
          </div>
          <div className="workspace-nav-right">
            <span className="ws-muted">Secure Quotation Portal</span>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="exchange-main shell">
        {children}
      </main>

      <footer className="exchange-footer">
        <p className="ws-muted">
          Powered by StimaPulse. Your bid is securely isolated and encrypted.
        </p>
      </footer>
    </div>
  );
}
