import { solarStudySchema, type SolarScience } from "./solar-science";

/** Synthetic, constant weather for cross-engine and export regression tests. */
export function scienceFixture(): Extract<SolarScience,{status:"available"}> {
  return { status:"available",provenance:{service:"fixture",modelVersion:"pvlib-fixture",generatedAt:"2026-10-08T10:00:00Z",inputHash:"a".repeat(64)},
    weather:{startAt:"2025-01-01T00:00:00Z",timezone:"Africa/Nairobi",source:"PVGIS TMY",datasetVersion:"fixture",datasetHash:"b".repeat(64),poaWm2:new Array(8760).fill(800),ambientTempC:new Array(8760).fill(25),solarAcKw:new Array(8760).fill(1),clippedKw:new Array(8760).fill(0.1)},
    monthlySolarKwh:new Array(12).fill(730),losses:[{label:"Potential sunlight",kwh:10000},{label:"Heat",kwh:1240},{label:"Usable solar generation",kwh:8760}],
    study:{mode:"standard",rearGainKwh:0,geometry:solarStudySchema.parse({latitude:-4,longitude:39}),illustration:[],radiance:{status:"unavailable",reasonCode:"not-configured",message:"Not requested"}} };
}
