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
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="supplier-invite">
      <h5>Invite Supplier</h5>
      <form onSubmit={handleInvite} className="supplier-invite-form">
        <input 
          type="email" 
          value={email} 
          onChange={(e) => setEmail(e.target.value)} 
          placeholder="supplier@example.com" 
          required 
          aria-label="Supplier email"
        />
        <button type="submit" disabled={loading} className="primary-button">
          {loading ? "Generating..." : "Create Secure Link"}
        </button>
      </form>
      
      {error && <p className="form-error" role="alert">{error}</p>}
      
      {inviteLink && (
        <div className="supplier-invite-result">
          <p className="supplier-invite-success">Invitation generated successfully!</p>
          <p className="ws-muted">
            Send this secure link to the supplier. If they haven&apos;t opened it within 24 hours, our system will automatically email them a reminder.
          </p>
          <div className="supplier-invite-link">
            <input 
              readOnly 
              value={inviteLink} 
              aria-label="Supplier invitation link"
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button 
              type="button" 
              onClick={() => navigator.clipboard.writeText(inviteLink)}
            >
              Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
