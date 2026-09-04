"use client";

import { useState } from "react";

export function SupplierInviteControls({ rfqId }: { rfqId: string }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInviteLink(null);

    try {
      const res = await fetch("/api/suppliers/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rfqId, supplierEmail: email })
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to create invitation");
      } else {
        const url = `${window.location.origin}/exchange/rfq/${rfqId}?token=${data.invite.token}`;
        setInviteLink(url);
        setEmail("");
      }
    } catch (err) {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginTop: "12px", padding: "12px", background: "var(--bg-subtle)", borderRadius: "6px" }}>
      <h5 style={{ margin: "0 0 8px 0" }}>Invite Supplier</h5>
      <form onSubmit={handleInvite} style={{ display: "flex", gap: "8px" }}>
        <input 
          type="email" 
          value={email} 
          onChange={(e) => setEmail(e.target.value)} 
          placeholder="supplier@example.com" 
          required 
          style={{ flexGrow: 1, padding: "6px 8px" }}
        />
        <button type="submit" disabled={loading} className="primary-button" style={{ padding: "6px 12px", fontSize: "0.875rem" }}>
          {loading ? "Generating..." : "Create Secure Link"}
        </button>
      </form>
      
      {error && <p className="form-error" style={{ fontSize: "0.75rem", marginTop: "8px" }}>{error}</p>}
      
      {inviteLink && (
        <div style={{ marginTop: "12px", background: "var(--bg-card)", padding: "12px", border: "1px solid var(--border-subtle)", borderRadius: "4px" }}>
          <p style={{ margin: "0 0 8px 0", fontSize: "0.875rem", fontWeight: 500 }}>Invitation generated successfully!</p>
          <p style={{ margin: "0 0 8px 0", fontSize: "0.75rem" }} className="ws-muted">
            Send this secure link to the supplier. If they haven't opened it within 24 hours, our system will automatically email them a reminder.
          </p>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <input 
              readOnly 
              value={inviteLink} 
              style={{ flexGrow: 1, fontSize: "0.75rem", padding: "4px 8px", background: "var(--bg-body)" }} 
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button 
              type="button" 
              onClick={() => navigator.clipboard.writeText(inviteLink)}
              style={{ fontSize: "0.75rem", cursor: "pointer", background: "none", border: "1px solid var(--border-subtle)", padding: "4px 8px", borderRadius: "4px" }}
            >
              Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
