import type { ApprovedTariffRate } from "@/domain/market-data";
import { DEFAULT_SIZING_CATALOG, type SizingCatalog } from "@/domain/sizing";
import type { ReviewedTariffProfile } from "@/domain/tariffs";
import { useEquipmentCatalog } from "@/features/equipment/use-equipment-catalog";
import type { ProjectDocumentExtraction } from "@/features/uploads/components/auto-fill-button";
import { defaultDraft, marketFor, type PlanDraft, resolveAutomaticDraft, withMarket } from "@/features/workspace/plan-draft";
import type { ProjectDocumentAsset } from "./project-documents";
import type { SiteOption } from "./save-scenario-form";
import { useAssessmentDraft } from "./use-assessment-draft";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

/** "Main campus plan, Oct 2026": a starting name people can keep or change. */
function suggestedAssessmentName(projectName: string | undefined) {
  if (!projectName) return "";
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(new Date());
  return `${projectName} plan, ${month}`;
}

export interface PlanStepperProps {
  sites: SiteOption[];
  initialSiteId?: string;
  scenarioId?: string;
  scenarioName?: string;
  initialDraft?: PlanDraft | null;
  approvedTariffs?: Record<string, ApprovedTariffRate>;
  regionalTariffs?: readonly ReviewedTariffProfile[];
  tariffUpdatedAt?: string | null;
  surchargesEffectiveFrom?: string;
  tariffSourceUnavailable?: boolean;
  googleAvailable?: boolean;
  eeaRestricted?: boolean;
  catalog?: SizingCatalog;
  orgAssets?: ProjectDocumentAsset[];
}

/** State and handlers of the assessment wizard, shared by its three step columns. */
export function usePlanStepper({
  sites,
  scenarioId,
  scenarioName,
  initialDraft,
  approvedTariffs,
  regionalTariffs,
  tariffUpdatedAt,
  surchargesEffectiveFrom,
  tariffSourceUnavailable,
  googleAvailable = false,
  eeaRestricted = false,
  catalog: initialCatalog = DEFAULT_SIZING_CATALOG,
  orgAssets = [],
  initialSiteId,
}: PlanStepperProps) {
  const [step, setStep] = useState(0);
  const stepNames = ["Your power needs", "Your system", "Review and calculate"];
  function goToStep(next: number) {
    setStep(next);
    requestAnimationFrame(() => document.getElementById(`assessment-step-${next}`)?.focus());
  }

  const router = useRouter();
  const initialProjectId = sites.some(site => site.id === initialSiteId) ? initialSiteId! : sites[0]?.id ?? "";
  const approvedRateFor = (countryCode: string) => approvedTariffs?.[countryCode]?.rateMajor;
  // A new draft starts in the project's country; a saved draft keeps the market it stored.
  const [draft, setDraft] = useState<PlanDraft>(() => {
    if (initialDraft) return initialDraft;
    const country = sites.find(site => site.id === initialProjectId)?.countryCode;
    return country ? withMarket(defaultDraft(), country, approvedRateFor(country)) : defaultDraft();
  });
  const equipmentCatalog = useEquipmentCatalog(initialCatalog, draft.countryCode);
  const catalog = equipmentCatalog.catalog ?? initialCatalog;
  const [showEv, setShowEv] = useState(() => (initialDraft?.evChargerCount ?? 0) > 0);
  const [selectedSiteId, setSelectedSiteId] = useState(initialProjectId);
  // New assessments start with a name from the project; it follows the
  // project choice until the person types their own.
  const [assessmentName, setAssessmentName] = useState(() => scenarioName ?? suggestedAssessmentName(sites.find(site => site.id === initialProjectId)?.name));
  const [nameEdited, setNameEdited] = useState(Boolean(scenarioName));
  const [publishing, setPublishing] = useState(false);
  const draftKey = scenarioId ? `scenario:${scenarioId}` : `new:${initialProjectId}`;
  const autosave = useAssessmentDraft(draftKey, {draft, name: assessmentName, siteId: selectedSiteId, step}, restored => {
    setDraft(restored.draft); setAssessmentName(restored.name); setNameEdited(true); setSelectedSiteId(restored.siteId);
    setStep(restored.step); setShowEv(restored.draft.evChargerCount > 0);
  }, publishing);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [documentSummary, setDocumentSummary] = useState<string | null>(null);

  function update<K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  const handleUploadSuccess = () => { router.refresh(); };

  function changeMarket(countryCode: string) {
    setDraft((d) => withMarket(d, countryCode, approvedRateFor(countryCode)));
  }

  function changeProject(siteId: string) {
    setSelectedSiteId(siteId);
    if (!nameEdited) setAssessmentName(suggestedAssessmentName(sites.find(site => site.id === siteId)?.name));
    const country = sites.find(site => site.id === siteId)?.countryCode;
    if (country) changeMarket(country);
  }

  const applyDocumentAnalysis = (data: ProjectDocumentExtraction) => {
    setUploadError(null);
    setDocumentSummary(data.projectSummary ?? null);
    setDraft((d) => ({ ...d,
      ...(data.countryCode ? { countryCode: data.countryCode } : {}),
      ...(data.energyDemandKwhPerDay != null ? { dailyLoadKwh: data.energyDemandKwhPerDay } : {}),
      ...(data.peakLoadKw != null ? { peakLoadKw: data.peakLoadKw } : {}),
      ...(data.essentialLoadKw != null ? { essentialLoadKw: data.essentialLoadKw } : {}),
      ...(data.backupHours != null ? { backupHours: data.backupHours } : {}),
      ...(data.utilityTariffRate != null ? { offPeakPriceMajor: data.utilityTariffRate } : {}),
      ...(data.solarTargetCapacityKw != null ? { pvKwp: data.solarTargetCapacityKw } : {}),
      ...(data.batteryTargetCapacityKwh != null ? { batteryKwh: data.batteryTargetCapacityKwh } : {}),
      ...(data.batteryPowerKw != null ? { batteryPowerKw: data.batteryPowerKw } : {}),
      ...(data.inverterCapacityKw != null ? { inverterAcKw: data.inverterCapacityKw } : {}),
      ...(data.budget != null ? { capexMajor: data.budget } : {}),
      ...(data.evChargerCount != null ? { evChargerCount: data.evChargerCount } : {}),
      ...(data.evChargerPowerKw != null ? { evChargerPowerKw: data.evChargerPowerKw } : {}),
    }));
    if (data.evChargerCount) setShowEv(true);
  };

  const market = marketFor(draft.countryCode);
  const projectCountry = sites.find(site => site.id === selectedSiteId)?.countryCode;
  const inverterBrands = [...new Set(catalog.inverters.filter(inv => !inv.profile).map((inv) => inv.brand))].sort();

  const topLevelSizing = useMemo(() => {
    if (!equipmentCatalog.ready) return undefined;
    try { return resolveAutomaticDraft(draft, catalog).sizing; } catch { return undefined; }
  }, [draft, catalog, equipmentCatalog.ready]);

  return { sites, scenarioId, scenarioName, initialDraft, approvedTariffs, regionalTariffs, tariffUpdatedAt, surchargesEffectiveFrom, tariffSourceUnavailable, googleAvailable, eeaRestricted, initialCatalog, orgAssets, initialSiteId, step, setStep, draft, setDraft, showEv, setShowEv, selectedSiteId, setSelectedSiteId, assessmentName, setAssessmentName, nameEdited, setNameEdited, publishing, setPublishing, uploadError, setUploadError, documentSummary, setDocumentSummary, stepNames, router, initialProjectId, approvedRateFor, equipmentCatalog, catalog, draftKey, autosave, handleUploadSuccess, applyDocumentAnalysis, market, projectCountry, inverterBrands, topLevelSizing, goToStep, update, changeMarket, changeProject };
}

export type PlanStepperState = ReturnType<typeof usePlanStepper>;
