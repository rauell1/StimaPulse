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
  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);
  const preview = removeLogo ? null : filePreview || url || (org.logoUrl?.startsWith("data:") ? org.logoUrl : null);

  return <form action={action} className="ws-form branding-form">
    <div className="ws-field"><label htmlFor="name">Organization name</label>
      <input id="name" name="name" defaultValue={org.name} maxLength={200} required /></div>
    <div className="ws-field">
      <label htmlFor="logoFile">Organization logo (optional)</label>
      {preview && <Image src={preview} alt="Organization logo preview" width={160} height={100} unoptimized
        style={{ objectFit: "contain", objectPosition: "left center", maxWidth: "100%" }} />}
      <input id="logoFile" name="logoFile" type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg"
        disabled={pending || removeLogo} onChange={event => {
          const selected = event.target.files?.[0] ?? null;
          setFileError("");
          if (selected && (!["image/png", "image/jpeg"].includes(selected.type) || selected.size > 2 * 1024 * 1024)) {
            setFileError("Choose a PNG or JPG smaller than 2 MB."); event.target.value = ""; setFilePreview(null); return;
          }
          setFilePreview(selected ? URL.createObjectURL(selected) : null);
        }} />
      <p className="field-hint">Choose a PNG or JPG from your device, up to 2 MB. It is saved when you select Save changes.</p>
      <input type="hidden" name="savedLogo" value={org.logoUrl?.startsWith("data:image/png;base64,") ? org.logoUrl : ""} />
      <details className="simple-disclosure compact-disclosure"><summary>Use a logo link instead</summary>
        <label htmlFor="logoUrl">Logo link</label>
        <input id="logoUrl" name="logoUrl" type="url" value={url} maxLength={2048} disabled={pending || removeLogo || Boolean(filePreview)}
          onChange={event => setUrl(event.target.value)} placeholder="https://example.com/logo.png" />
        <p className="field-hint">A selected file takes priority over this link.</p>
      </details>
      {org.logoUrl && <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type="checkbox" name="removeLogo" checked={removeLogo} disabled={pending}
          onChange={event => { setRemoveLogo(event.target.checked); setFileError(""); }} style={{ width: "auto" }} /> Remove current logo
      </label>}
    </div>
    <div className="ws-field"><label htmlFor="brandColor">Brand color</label>
      <input id="brandColor" name="brandColor" type="color" defaultValue={org.brandColor || "#275D4A"} /></div>
    <div className="ws-field"><label htmlFor="contactEmail">Contact email (optional)</label>
      <input id="contactEmail" name="contactEmail" type="email" defaultValue={org.contactEmail || ""} maxLength={254} /></div>
    <div className="ws-field"><label htmlFor="websiteUrl">Website link (optional)</label>
      <input id="websiteUrl" name="websiteUrl" type="url" defaultValue={org.websiteUrl || ""} maxLength={2048} /></div>
    <div className="ws-field"><label htmlFor="address">Address (optional)</label>
      <textarea id="address" name="address" defaultValue={org.address || ""} rows={3} maxLength={2000} /></div>
    {(fileError || state.error) && <p role="alert">{fileError || state.error}</p>}
    {state.success && !pending && <p role="status">Changes saved.</p>}
    <div className="ws-form-actions"><button type="submit" className="primary-button" disabled={pending || Boolean(fileError)}>
      {pending ? "Saving..." : "Save changes"}</button></div>
  </form>;
}
