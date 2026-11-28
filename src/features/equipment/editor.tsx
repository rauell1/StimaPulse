"use client";
import Link from "next/link";
import { SecureUploadZone } from "@/features/uploads/components/secure-upload-zone";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SizingCatalog } from "@/domain/sizing/catalog";
import { SUPPORTED_MARKETS } from "@/features/workspace/schemas";
import { saveEquipmentProfile } from "./actions";
import { equipmentFields } from "./fields";
import { latestProfiles, productsFor, type EquipmentKind, type EquipmentProduct } from "./profiles";
import styles from "./equipment.module.css";
import { ExtractionReview } from "./extraction-review";

function formatProductRating(product: EquipmentProduct): string {
  if ("ratedAcKw" in product) {
    return `${product.ratedAcKw} kW ${product.phase}`;
  }
  if ("watts" in product) {
    return `${product.watts} W`;
  }
  if ("moduleKwh" in product) {
    return `${product.moduleKwh} kWh (${product.batteryClass})`;
  }
  return "";
}

const KIND_TABS: Array<{ id: EquipmentKind; label: string }> = [
  { id: "inverter", label: "Inverters" },
  { id: "battery", label: "Batteries" },
  { id: "panel", label: "Solar panels" },
];

export function EquipmentEditor({ catalog, region, canEdit, assets = [] }: { catalog: SizingCatalog; region: string; canEdit: boolean; assets?: Array<{ id: string; fileName: string }> }) {
  const router = useRouter();
  const [kind, setKind] = useState<EquipmentKind>("inverter");
  const [values, setValues] = useState<Record<string, string>>({});
  const [sourceId, setSourceId] = useState("");
  const [attachment, setAttachment] = useState<string>("");
  const [datasheet, setDatasheet] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const [formOpen, setFormOpen] = useState(false);
  const products = productsFor(catalog, kind);
  const selected = products.find(product => product.id === sourceId);
  const profiles = latestProfiles(products);
  const catalogTemplates = products.filter(product => !product.profile);
  function switchKind(nextKind: EquipmentKind) {
    setKind(nextKind);
    setSourceId("");
    setValues({});
    setDatasheet("");
    setAttachment("");
    setConfirmed(false);
    setMessage("");
    setFormOpen(false);
  }
  function openForm(product?: EquipmentProduct) {
    setSourceId(product?.id ?? "");
    if (product) populate(product); else { setValues({}); setDatasheet(""); setAttachment(""); setConfirmed(false); setMessage(""); }
    setFormOpen(true);
  }
  function populate(product?: EquipmentProduct) {
    const record = product as unknown as Record<string, unknown> | undefined;
    const pv = record?.pvElectricalSpecs as Record<string, unknown> | undefined;
    setValues(Object.fromEntries(equipmentFields[kind].map(field => {
      const value = record?.[field.key] ?? pv?.[field.key];
      return [field.key, Array.isArray(value) ? value.join(", ") : value === undefined || value === null ? "" : String(value)];
    })));
    setAttachment(product?.profile?.datasheetAssetId ?? "");
    setDatasheet(product?.profile?.datasheetUrl ?? product?.governance?.referenceUrl ?? "");
    setConfirmed(false); setMessage("");
  }
  function updateField(key: string, value: string) {
    if ((key === "brand" || key === "model") && value !== values[key]) {
      // A renamed product must not inherit another model's electrical ratings.
      setValues({ brand: values.brand ?? "", model: values.model ?? "", [key]: value });
      setDatasheet(""); setAttachment("");
    } else setValues({ ...values, [key]: value });
    setConfirmed(false);
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const product: Record<string, unknown> = Object.fromEntries(equipmentFields[kind].map(field => [field.key, field.text || field.options ? values[field.key]?.trim() ?? "" : values[field.key]?.trim() ? Number(values[field.key]) : null]));
    if (kind === "inverter") {
      product.pvElectricalSpecs = { mpptMinV: product.mpptMinV, mpptMaxV: product.mpptMaxV, maxDcVoltageV: product.maxDcVoltageV, ...(datasheet ? { sourceUrl: datasheet } : {}) };
      delete product.mpptMinV; delete product.mpptMaxV; delete product.maxDcVoltageV;
      product.supportedBmsProtocols = String(product.supportedBmsProtocols).split(",").map(value => value.trim()).filter(Boolean);
      if (product.batteryClass === "none") { product.batteryVoltageMinV = null; product.batteryVoltageMaxV = null; product.maxBatteryCurrentA = 0; product.maxChargeCurrentA = 0; product.supportedBmsProtocols = []; }
    }
    startTransition(async () => {
      const result = await saveEquipmentProfile({ region, submission: { kind, product, revisionOf: selected?.profile ? selected.id : null, expectedCatalogVersion: catalog.version, effectiveFrom, datasheetUrl: datasheet, datasheetAssetId: attachment || null } });
      setMessage(result.error ?? "Equipment revision saved. Select it in your assessment to recalculate.");
      if (result.savedId) { setSourceId(""); setValues({}); setConfirmed(false); setFormOpen(false); router.refresh(); }
    });
  }
  const kindLabel = KIND_TABS.find(tab => tab.id === kind)?.label.toLowerCase() ?? "equipment";
  const fieldEl = (field: (typeof equipmentFields)[EquipmentKind][number]) => {
    const noBattery = kind === "inverter" && values.batteryClass === "none" && ["maxBatteryCurrentA", "maxChargeCurrentA", "batteryVoltageMinV", "batteryVoltageMaxV", "supportedBmsProtocols"].includes(field.key);
    return <label key={field.key}>{field.label}{field.options ? <select aria-label={field.label} required value={values[field.key] ?? ""} onChange={event => updateField(field.key, event.target.value)}><option value="">Select</option>{field.options.map(value => <option key={value} value={value}>{value}</option>)}</select> : <input required={!noBattery} disabled={noBattery} type={field.text ? "text" : "number"} step="any" maxLength={field.text ? 200 : undefined} value={noBattery ? "" : values[field.key] ?? ""} onChange={event => updateField(field.key, event.target.value)} />}</label>;
  };
  const identityKeys = ["brand", "model", "price"];
  const identityFields = equipmentFields[kind].filter(field => identityKeys.includes(field.key));
  const ratingFields = equipmentFields[kind].filter(field => !identityFields.includes(field));
  return <div className={styles.page}>
    <div className={styles.toolbar}>
      <div className={styles.kindTabs} role="tablist" aria-label="Filter by equipment type">
        {KIND_TABS.map(tab => {
          const count = latestProfiles(productsFor(catalog, tab.id)).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={kind === tab.id}
              className={kind === tab.id ? styles.kindTabActive : styles.kindTab}
              onClick={() => switchKind(tab.id)}
            >
              <span>{tab.label}</span>
              {count > 0 ? <small className={styles.kindCount}>{count}</small> : null}
            </button>
          );
        })}
      </div>
      <label className="sr-only">Equipment type<select aria-label="Equipment type" value={kind} onChange={event => switchKind(event.target.value as EquipmentKind)}><option value="inverter">Inverter</option><option value="battery">Battery</option><option value="panel">Solar panel</option></select></label>
      <label className={styles.market}><span>Market</span><select aria-label="Equipment market" value={region} onChange={event => router.push(`/workspace/equipment?region=${event.target.value}`)}>{SUPPORTED_MARKETS.map(market => <option key={market.countryCode} value={market.countryCode}>{market.label} ({market.currency})</option>)}</select></label>
      {canEdit && !formOpen && <button type="button" className="primary-button" onClick={() => openForm()}>Add equipment</button>}
    </div>
    <p className={styles.note}>Prices use {catalog.costBook.currency}. Specifications and revisions are private to this workspace.</p>

    {canEdit && formOpen && <section className={styles.formPanel} aria-labelledby="equipment-form-title">
      <div className={styles.formHead}>
        <div>
          <h2 id="equipment-form-title">{selected?.profile ? "New specification revision" : "Add equipment"}</h2>
          <p>Enter values from your exact datasheet. Copying a catalog model fills known values; changing the manufacturer or model clears them. Saving does not verify the manufacturer.</p>
        </div>
        <button type="button" className="text-link" onClick={() => { setFormOpen(false); setSourceId(""); setMessage(""); }}>Cancel</button>
      </div>
      <form onSubmit={submit} className={styles.form}>
        <fieldset className={styles.group}>
          <legend>1. Model</legend>
          <label>Start from an existing model
            <select aria-label="Start from an existing model" value={sourceId} onChange={event => { setSourceId(event.target.value); populate(products.find(product => product.id === event.target.value)); }}>
              <option value="">New model with blank specifications</option>
              {profiles.length > 0 && (
                <optgroup label="Your saved equipment (new revision)">
                  {profiles.map(product => (
                    <option key={product.id} value={product.id}>
                      {product.brand} {product.model} · {formatProductRating(product)} (revision {product.profile!.revision})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Catalog models (copy specifications)">
                {catalogTemplates.map(product => (
                  <option key={product.id} value={product.id}>
                    {product.brand} {product.model} · {formatProductRating(product)} (catalog copy)
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <div className={styles.fields}>{identityFields.map(fieldEl)}</div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>2. Ratings</legend>
          <div className={styles.fields}>{ratingFields.map(fieldEl)}</div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>3. Datasheet</legend>
          <div className={styles.fields}>
            <label>Manufacturer datasheet URL<input required={!attachment} type="url" value={datasheet} onChange={event => { setDatasheet(event.target.value); setConfirmed(false); }} placeholder="https://manufacturer.example/model-datasheet.pdf" /></label>
            <label>Scanned private datasheet<select aria-label="Scanned private datasheet" value={attachment} onChange={event => { setAttachment(event.target.value); setConfirmed(false); }}><option value="">No attachment</option>{attachment && !assets.some(asset => asset.id === attachment) && <option value={attachment}>Selected upload (scan will be checked on save)</option>}{assets.map(asset => <option key={asset.id} value={asset.id}>{asset.fileName}</option>)}</select></label>
          </div>
          <details className="simple-disclosure compact-disclosure"><summary>Upload a datasheet</summary><SecureUploadZone allowAiAnalysis={false} onUploadSuccess={blob => { setAttachment(blob.assetId); setConfirmed(false); setMessage("Uploaded. Wait for the malware scan to finish before saving this attachment."); }} onUploadError={error => setMessage(error)} /><button type="button" onClick={() => router.refresh()}>Refresh scanned documents</button></details>
          <ExtractionReview key={JSON.stringify([attachment, kind, values.brand, values.model])} assetId={attachment} kind={kind} brand={values.brand ?? ""} model={values.model ?? ""} onApply={suggestions => { setValues(current => ({ ...current, ...suggestions })); setConfirmed(false); setMessage("Suggestions applied. Check all specifications against the exact datasheet before saving."); }} />
        </fieldset>

        <fieldset className={styles.group}>
          <legend>4. Confirm and save</legend>
          <label className={styles.date}>Effective installation/specification date<input required type="date" max={new Date().toISOString().slice(0, 10)} value={effectiveFrom} onChange={event => setEffectiveFrom(event.target.value)} /></label>
          <label className={styles.confirm}><input required type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I checked these values against the exact equipment datasheet.</label>
          <button className="primary-button" disabled={pending || !confirmed}>{pending ? "Saving revision..." : "Save private equipment revision"}</button>
        </fieldset>
      </form>
    </section>}
    {message && <p role="status" className={styles.message}>{message}</p>}

    <section aria-labelledby="equipment-list-title">
      <h2 id="equipment-list-title" className={styles.listTitle}>Your {kindLabel}</h2>
      {!profiles.length ? (
        <div className={styles.empty}>
          <p>No {kindLabel} saved yet. Add your exact model, or copy a catalog model and check its specifications against the datasheet.</p>
          <p className={styles.emptyActions}>
            {canEdit && !formOpen && <button type="button" className="secondary-button" onClick={() => openForm()}>Add equipment</button>}
            <Link href="/workspace/studio" className="text-link">Design with catalog equipment</Link>
          </p>
        </div>
      ) : (
        <ul className={styles.profiles}>{profiles.map(product => <li key={product.id} className={styles.profileRow}>
          <div className={styles.profileMain}>
            <strong>{product.brand} {product.model}</strong>
            <span>Revision {product.profile!.revision} · effective {product.profile!.effectiveFrom}</span>
          </div>
          <span className={styles.profileBadge}>{formatProductRating(product)}</span>
          <div className={styles.profileActions}>
            {product.profile!.datasheetUrl && <a href={product.profile!.datasheetUrl} target="_blank" rel="noopener noreferrer">Datasheet</a>}
            {product.profile!.datasheetAssetId && <a href={`/api/uploads/${product.profile!.datasheetAssetId}`}>Private datasheet</a>}
            {canEdit && <button type="button" className="text-link" onClick={() => openForm(product)}>Edit as new revision</button>}
          </div>
          <details className={styles.history}><summary>Revision history</summary><ul>{products.filter(item => item.profile?.profileId === product.profile!.profileId).map(item => <li key={item.id}>Revision {item.profile!.revision}: {item.model}, effective {item.profile!.effectiveFrom}, recorded {item.profile!.recordedAt}</li>)}</ul></details>
        </li>)}</ul>
      )}
      {profiles.length > 0 && <p className={styles.useLink}><Link href="/workspace/studio" className="text-link">Use your equipment in a design</Link></p>}
    </section>

    {!canEdit && <p className={styles.note}>Workspace owners and administrators can add and revise equipment. You can select saved models in your designs.</p>}
  </div>;
}
