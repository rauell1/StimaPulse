# Water engineering records: source mapping and scope

The owner's Drive archive was reviewed as engineering reference material. Exact Drive file references are retained in the local review notes, not published with the application. The implementation borrows record structure and checklist concepts, not customer records, signatures, supplier branding, bank details, historical prices or project-specific design limits. It does not import files into the live database or modify Drive.

## What was used

| Source reviewed | Details adapted | Deliberately not adopted |
| --- | --- | --- |
| Pumping report | Elapsed pumping and recovery observations, static level, drawdown, final-observation specific capacity, residual drawdown, recovery percentage, entered design-yield/hours recommendation and its author | The sample's 70% yield rule, aquifer classification, transmissivity estimate or operating-hour recommendation as universal engineering rules |
| Camera inspection | Probe depth, static water level, water column, casing/joint conditions, observations by depth, media references and recommendations | Inferring sustainable production or water safety from water column or visual clarity |
| Flushing report | Method, working depth, duration, equipment/materials, before/after observations and follow-up tests | Presuming that successful flushing establishes potable quality or safe yield |
| Equipping proposal | Pump/motor/controller references, duty point, phase, riser/cable specification, protection and commissioning checklist | Customer/site identity, model endorsements and installation-specific quantities |
| Solarization proposal | Module/string arrangement, controller limits, mounting, protection and water-level controls | Default module count, current pricing, warranty promises or the suggestion that array wattage alone proves pumping output |
| Borehole BOQ | Description/specification, unit, quantity, rate, tax, transport/labour lines, new/reused/excluded supply basis | Historical tax rate as a current default; available-on-site stock as an inventory fact |
| Overhaul report | Component inspection findings and measurements, parts/actions, post-service testing, technician and warranty evidence | Automatically interpreting insulation tests or approving warranty claims |
| Water treatment training notes | Structured laboratory parameter, value, unit, method and reference-standard fields; intended use and reviewer recommendations | Treatment plant selection, water-safety certification, dosing or threshold defaults |

Survey/drilling fields extend the app's existing asset and document categories. They capture recommendations and construction intervals; they do not perform a hydrogeological survey.

## User workflow

Open **Water & Pumping → borehole → Engineering records**. Choose a record type, enter current project evidence, inspect the calculated checks, and save. Open the saved record to print/save a PDF or download CSV. Records are immutable: make a new record for a correction or revision. Service updates use the same job reference. The list shows the latest 100 records; saved report URLs remain individually addressable.

Nine record types cover survey/drilling, pumping/recovery, camera inspection, flushing, laboratory analysis, pump/electrical selection, solarization, BOQ/quotation, and service/warranty. Quote rates, currency, tax and validity are required project inputs. No rate catalog or client data is seeded from Drive.

## Calculation boundaries

- Pump-curve checks linearly interpolate supplied manufacturer points, never extrapolate. The worksheet flags head, phase, power and current mismatches; it does not find an actual system-curve operating point or approve a pump.
- Solar checks use entered, temperature-corrected module voltages and design short-circuit current. Counts must be integers. Checks cover absolute DC voltage, MPPT voltage range and total input current. Startup voltage, permitted PV power, per-input limits and installation design still require review.
- Quotes round each line extension and tax to two minor-unit decimals using integer arithmetic. Quantities allow three decimals, rates and tax percentages two. Reused/excluded lines are visible but contribute zero cost. This version uses two-decimal money; it is not suitable for currencies requiring a different minor-unit convention without an update.
- Field observations do not automatically overwrite the existing borehole's approved yield, pump asset or water-demand fields. Recording a recommendation and accepting it into asset planning are separate decisions.
- Service completion requires entered acceptance/test evidence; warranty claim states require a claim reference. These are evidence records, not supplier integrations or automated service reminders.
- Existing indicative storage/solar comparisons are unchanged. This addition does not implement treatment design, tower structural design, pool hydraulics, solar hot-water design, inventory management, invoice issuance, or automated procurement.

## Persistence and deployment

Migration `0020_water_workflow_records.sql` adds an indexed table without changing existing records. Application reads join the record, borehole and site with organization and active-asset restrictions. Writes re-check session, membership/edit permission, enabled site and ownership. Record insertion and its privacy-limited audit entry share a database batch transaction. A form UUID prevents duplicate records. Saved summaries are computed on the server, not accepted from the browser.

Apply the migration through the repository's usual deployment migration process before using the new tab. If it has not been applied, the tab shows the existing degraded-service notice; other borehole tabs remain usable. This work does not itself run a migration against production.
