# Versioned Domain Contract — Proposal v0.1

Phase 0 deliverable. **Status: Proposed.** This becomes code in Phase 3 as zod schemas under `src/domain/` (schema version stamped into every calculation run). Nothing here is implemented yet.

## Conventions (normative)

- **Power** kW; **energy** kWh; **irradiance** W/m² (plane-of-array), daily resource may be expressed as kWh/m²/day where documented.
- **Money**: integer minor units + ISO 4217 currency code (`{ amountMinor: number; currency: string }`). No floats for money.
- **Percentages**: fractions **0–1** everywhere in the contract; formatting to 0–100 happens in the UI layer only.
- **Time**: ISO 8601 with explicit offset; every site carries an IANA time zone; timesteps are left-labeled intervals with declared resolution (60 min initially; contract allows 15 min).
- **Schema versioning**: every payload carries `schemaVersion` (semver). Engines declare the schema range they accept.

## Core types (shape summary)

```text
Location        { lat, lon, elevationM?, timezone, countryCode, admin1? }
LoadProfile     { resolutionMin, points: kW[], basis: 'measured'|'template'|'synthesized', source }
EvDemand        { sessions: [{ arrival, departure, energyKwh, maxPowerKw, flexible: boolean }], chargers: [{ powerKw, count, connector }] }
PvSystem        { dcKwp, tiltDeg, azimuthDeg, moduleTempModel: 'noct'|..., noctC?, gammaPctPerC, soilingLossFrac, otherLossFrac, degradationFracPerYear }
Inverter        { acKw, efficiencyCurve | flatEfficiencyFrac, dcAcRatio }
Battery         { usableKwh, maxChargeKw, maxDischargeKw, roundTripEffFrac, reserveFrac, initialSocFrac, chemistry?, calendarFadeFracPerYear?, cycleModel? }
Generator       { ratedKw, fuel: 'diesel'|'petrol'|'gas', fuelCostPerL: Money, litersPerKwhCurve | flatLPerKwh, minLoadFrac, co2KgPerL }
GridConnection  { available: boolean, importLimitKw?, exportLimitKw?, exportAllowed: boolean, reliability?: { outageHoursPerMonth, pattern? }, nominalVoltageV, frequencyHz }
TariffStructure { id, version, currency, energyCharges: [{ window: TimeWindow, pricePerKwhMinor }], demandCharges?, fixedChargesMinor?, taxesAndLevies: [...], exportRule: { type: 'none'|'net-metering'|'feed-in', pricePerKwhMinor? }, effectiveFrom, source, lastReviewed }
RegionalPreset  { id, version, countryCode, admin1?, utility, currency, tariffRefs, gridEmissionsKgCo2PerKwh, nominalVoltageV, frequencyHz, solarResourceRef, defaultFinancials, source, sourceUrl, lastReviewed, completeness: 'complete'|'partial' }
FinancialAssumptions { currency, discountRateFrac, analysisYears, capexItems, omPerYearMinor, tariffEscalationFracPerYear, replacementSchedule, taxTreatment? }
WeatherInput    { source: 'nasa-power'|'preset'|'upload', irradianceSeries | dailyKwhPerM2ByMonth, ambientTempCSeries?, datasetVersion, retrievedAt }
```

## Result types

```text
DispatchResult  { resolutionMin, series: [{ ts, solarKw, loadKw, evKw, batteryKw, socFrac, gridImportKw, gridExportKw, generatorKw, unservedKw }], conservationResidualKwh }
SizingResult    { recommended: { pvKwp, batteryKwh, inverterKw, generatorKw? }, alternatives[], bindingConstraints[], rationale: string[] }
FinancialResult { currency, capexMinor, opexPerYearMinor, npvMinor, irrFrac | null, lcoeMinorPerKwh, simplePaybackYears | null, discountedPaybackYears | null, cashflows: [{ year, nominalMinor, discountedMinor }] }
ValidationWarning { code, severity: 'info'|'warning'|'error', message, path?, source }
EngineMetadata  { engineName, engineVersion, schemaVersion, regionalDataVersions: Record<string,string>, datasets: [{ id, version }], authority: 'illustrative'|'preview'|'authoritative', createdAt, requestedBy, warnings: ValidationWarning[], degraded: string[] }
```

Every persisted `calculation_run` = `{ inputs (exact), outputs (exact), EngineMetadata }`. Identical inputs ⇒ identical outputs (no randomness; any stochastic method requires a persisted seed).

## Engine obligations

1. **Browser preview** (deterministic TypeScript): labeled `preview`; runs on Plan edits; must pass the same fixture suite as the server engine at preview tolerance.
2. **Authoritative server run**: queued, immutable, versioned TS and/or Python; conservation asserted (`|residual| < 0.1%` of throughput, per-fixture override allowed); persists everything in EngineMetadata.
3. Cross-engine parity: TS preview vs. Python authoritative compared on all fixtures with per-output tolerances (see V1_FEATURE_PARITY.md) before any Python engine is accepted.

## Explicitly banned in engine code

Country names, utility names (KPLC…), currency codes, tariff numbers, exchange rates, emissions factors, feed-in values, voltage/frequency defaults, hardware brands. All arrive as data through `RegionalPreset`/`TariffStructure`/catalog inputs. (V1 violates this in 12 files — see parity doc; the port must strip these.)
