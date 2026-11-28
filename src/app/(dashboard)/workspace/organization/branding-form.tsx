"use client";

import Image from "next/image";
import { useActionState, useEffect, useState } from "react";
import { saveOrganizationBranding } from "./actions";

type OrganizationBrand = { name: string; logoUrl: string | null; brandColor: string | null;
  contactEmail: string | null; websiteUrl: string | null; address: string | null };

export function OrganizationBrandingForm({ organization: org }: { organization: OrganizationBrand }) {
  const [state, action, pending] = useActionState(saveOrganizationBranding, {});
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");
  const [removeLogo, setRemoveLogo] = useState(false);
  const [url, setUrl] = useState(org.logoUrl?.startsWith("data:") ? "" : org.logoUrl ?? "");
  // Live values for the cover preview; the inputs still submit their own values.
  const [name, setName] = useState(org.name);
  const [color, setColor] = useState(org.brandColor || "#275D4A");
  const [contact, setContact] = useState({ email: org.contactEmail || "", website: org.websiteUrl || "" });
  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);
  const preview = removeLogo ? null : filePreview || url || (org.logoUrl?.startsWith("data:") ? org.logoUrl : null);

  return <div className="branding-layout">
  <form action={action} className="ws-form branding-form">
    <fieldset className="branding-group">
      <legend>Name and logo</legend>
      <div className="ws-field"><label htmlFor="name">Organization name</label>
        <input id="name" name="name" defaultValue={org.name} maxLength={200} required onChange={event => setName(event.target.value)} /></div>
      <div className="ws-field">
        <label htmlFor="logoFile">Logo</label>
        <input id="logoFile" name="logoFile" type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg"
          disabled={pending || removeLogo} onChange={event => {
            const selected = event.target.files?.[0] ?? null;
            setFileError("");
            if (selected && (!["image/png", "image/jpeg"].includes(selected.type) || selected.size > 2 * 1024 * 1024)) {
              setFileError("Choose a PNG or JPG smaller than 2 MB."); event.target.value = ""; setFilePreview(null); return;
            }
            setFilePreview(selected ? URL.createObjectURL(selected) : null);
          }} />
        <p className="field-hint">A PNG or JPG up to 2 MB. It is saved when you select Save changes.</p>
        <input type="hidden" name="savedLogo" value={org.logoUrl?.startsWith("data:image/png;base64,") ? org.logoUrl : ""} />
        <details className="simple-disclosure compact-disclosure"><summary>Use a logo link instead</summary>
          <label htmlFor="logoUrl">Logo link</label>
          <input id="logoUrl" name="logoUrl" type="url" value={url} maxLength={2048} disabled={pending || removeLogo || Boolean(filePreview)}
            onChange={event => setUrl(event.target.value)} placeholder="https://example.com/logo.png" />
          <p className="field-hint">A selected file takes priority over this link.</p>
        </details>
        {org.logoUrl && <label className="branding-remove-logo">
          <input type="checkbox" name="removeLogo" checked={removeLogo} disabled={pending}
            onChange={event => { setRemoveLogo(event.target.checked); setFileError(""); }} /> Remove current logo
        </label>}
      </div>
    </fieldset>
    <fieldset className="branding-group">
      <legend>Brand colour</legend>
      <div className="ws-field branding-color"><label htmlFor="brandColor">Colour on proposal covers and headings</label>
        <span className="branding-color-row"><input id="brandColor" name="brandColor" type="color" defaultValue={org.brandColor || "#275D4A"} onChange={event => setColor(event.target.value)} /><code>{color.toUpperCase()}</code></span></div>
    </fieldset>
    <fieldset className="branding-group">
      <legend>Contact details</legend>
      <p className="field-hint">Shown on proposals and reports so clients can reach you.</p>
      <div className="branding-pair">
        <div className="ws-field"><label htmlFor="contactEmail">Contact email</label>
          <input id="contactEmail" name="contactEmail" type="email" defaultValue={org.contactEmail || ""} maxLength={254} onChange={event => setContact(current => ({ ...current, email: event.target.value }))} /></div>
        <div className="ws-field"><label htmlFor="websiteUrl">Website link</label>
          <input id="websiteUrl" name="websiteUrl" type="url" defaultValue={org.websiteUrl || ""} maxLength={2048} onChange={event => setContact(current => ({ ...current, website: event.target.value }))} /></div>
      </div>
      <div className="ws-field"><label htmlFor="address">Address</label>
        <textarea id="address" name="address" defaultValue={org.address || ""} rows={3} maxLength={2000} /></div>
    </fieldset>
    {(fileError || state.error) && <p role="alert">{fileError || state.error}</p>}
    {state.success && !pending && <p role="status">Changes saved.</p>}
    <div className="ws-form-actions"><button type="submit" className="primary-button" disabled={pending || Boolean(fileError)}>
      {pending ? "Saving..." : "Save changes"}</button></div>
  </form>
  <aside className="branding-preview" aria-label="Proposal cover preview">
    <p className="branding-preview-label">Preview of a proposal cover</p>
    {/* eslint-disable-next-line react/forbid-dom-props -- previews the organization's own brand colour, as on customer proposals */}
    <div className="branding-preview-cover" style={{ background: /^#[0-9a-f]{6}$/i.test(color) ? color : "#275D4A" }}>
      {preview ? <Image src={preview} alt="Organization logo preview" width={160} height={100} unoptimized className="branding-logo-preview" /> : <span className="branding-preview-nologo">Your logo</span>}
      <span className="branding-preview-issuer">{(name.trim() || "Your organization").toUpperCase()} PROPOSAL</span>
      <strong>Solar and storage proposal</strong>
      <span className="branding-preview-for">Prepared for your client</span>
    </div>
    <p className="branding-preview-contact">{[contact.email, contact.website].filter(Boolean).join(" · ") || "Add a contact email or website to show it here."}</p>
  </aside>
  </div>;
}
