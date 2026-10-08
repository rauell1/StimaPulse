import type { PreviewResult } from "@/domain/schema";
import type { DocumentSection } from "./run-document";

/** Shared by the engineering page, proposal, PDF and Word. No new calculations. */
export function solarScienceSections(outputs: PreviewResult): DocumentSection[] {
  const sections: DocumentSection[] = [];
  const science = outputs.solarScience;
  if (science?.status === "unavailable") sections.push({ title:"Solar assessment basis", rows:[], paragraphs:[science.message], note:"This run uses the saved seasonal planning estimate. No hourly weather study has been substituted." });
  if (science?.status === "available") {
    sections.push({ title:"Hourly solar assessment and energy losses", rows:[
      ["Weather basis",science.weather.source],["Model version",science.provenance.modelVersion],
      ["Weather dataset",science.weather.datasetVersion],["Weather fingerprint",science.weather.datasetHash],
      ["Installation",science.study.mode],["Panel slope",`${science.study.geometry.tiltDeg} degrees`],
      ["Panel direction",`${science.study.geometry.azimuthDeg} degrees clockwise from north`],
    ], paragraphs:["Hourly solar power uses the saved location, weather, panel layout and inverter capacity. The annual dispatch uses these values directly, without applying solar losses a second time."],
    tables:[{ title:"Where solar energy is lost or gained", columns:["Contribution","Energy (kWh/year)"],rows:science.losses.map(l => [l.label,l.kwh.toFixed(1)]) }],
    figures:[{ id:"solar-losses",title:"Solar energy contributions",kind:"bars",unit:"kWh/year",labels:science.losses.map(l=>l.label),series:[{label:"Saved model",color:"#275D4A",values:science.losses.map(l=>l.kwh)}],caption:"Contributions reconcile potential sunlight with usable solar generation. Negative temperature losses represent cold-weather gains; curtailment and battery losses occur later in dispatch." }],
    note:"Typical-year weather is a planning reference, not a live forecast or observations of the assessment year. The daily illustration and financial projection use the selected month's average hourly generation; the annual assessment uses all saved weather hours and applies configured panel ageing during dispatch. The loss table describes generation before that ageing adjustment. These figures have different scopes." });
    if (science.study.mode !== "standard") sections.push({ title:"Panel layout and rear-side sunlight", rows:[
      ["Row height",`${science.study.geometry.rowHeightM} m`],["Row width",`${science.study.geometry.rowWidthM} m`],
      ["Row spacing",`${science.study.geometry.rowPitchM} m`],["Ground reflectivity",`${science.study.geometry.albedo*100}%`],
      ["Rear-side effectiveness",`${science.study.geometry.bifaciality*100}%`],
      ["Rear-side sunlight contribution before conversion losses",`${science.study.rearGainKwh.toFixed(1)} kWh/year`],
      ...(science.study.radiance.status === "available" ? [["3D front sunlight",`${science.study.radiance.frontWm2.toFixed(1)} W/m²`],["3D rear sunlight",`${science.study.radiance.rearWm2.toFixed(1)} W/m²`],["3D model",science.study.radiance.modelVersion]] as [string,string][] : []),
    ], figures:[{ id:"solar-layout",title:"Panel row layout",kind:"layout",unit:"metres",labels:[],series:[],points:science.study.illustration,caption:"Saved layout cross-section. This is an illustration, not a construction drawing or a validated survey." }],
    note:science.study.radiance.status === "available" ? science.study.radiance.scope : science.study.radiance.message });
  }
  const m = outputs.monitoring;
  if (m?.status === "available") sections.push({ title:"Actual solar performance and data quality", rows:[
    ["Readings period",`${m.periodStart} to ${m.periodEnd}`],["Usable readings",`${m.validReadings} of ${m.totalReadings}`],
    ["Actual energy from valid readings",`${m.actualKwh.toFixed(1)} kWh`],
    ["Expected energy at matching timestamps",m.expectedKwh === null ? "Unavailable" : `${m.expectedKwh.toFixed(1)} kWh`],
    ["Actual / expected performance",m.performanceRatio === null ? "Unavailable" : `${(m.performanceRatio*100).toFixed(1)}%`],
    ["Comparison basis",m.comparisonBasis === "matched-weather" ? "Measured weather for the same readings" : m.comparisonBasis === "typical-year" ? "Saved typical-year weather" : "No comparison data"],
    ["Original CSV fingerprint",m.sourceHash],["Analysis version",m.provenance.modelVersion],
    ...(m.historical.status === "available" ? [["Estimated dirt loss",m.historical.soilingLossFrac === null ? "Unavailable" : `${(m.historical.soilingLossFrac*100).toFixed(1)}%`],["Estimated annual degradation",m.historical.degradationFracPerYear === null ? "Unavailable" : `${(m.historical.degradationFracPerYear*100).toFixed(2)}%`],["Detected capacity changes",String(m.historical.capacityChanges)]] as [string,string][] : []),
  ], paragraphs:m.advice,
  tables:[{title:"Readings that need attention",columns:["Check","Count"],rows:m.issues.map(i=>[i.label,String(i.count)])}],
  figures:[{ id:"solar-performance",title:"Actual daily solar generation",kind:"line",unit:"kWh/day",labels:m.daily.map(d=>d.date),series:[{label:"Actual, valid readings",color:"#275D4A",values:m.daily.map(d=>d.actualKwh)}],caption:"Missing or invalid readings are excluded. Retain the original CSV; no missing readings have been replaced with zeros." }],
  note:`The performance ratio uses only valid readings with a matching estimate. Typical-year comparisons cannot establish weather-adjusted underperformance.${m.historical.status === "unavailable" ? ` ${m.historical.message}` : " Long-term causal estimates need engineering review."}` });
  return sections;
}
