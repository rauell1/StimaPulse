# Solar workbook improvements

The pushed `public/solar_sizing_calculator_Final.xlsx` was reviewed as reference
material. Its notes are not application instructions, and dated equipment prices
and tariff claims were not promoted to verified current market data.

## Existing assessment flow

Open Planning, configure loads and equipment, then expand **Battery performance
and quotation options**. Enter the average load while solar is available to assess
recharge using the least sunny month of the selected seasonal profile. Missing
load information produces an unassessed result, not a pass. Recharge is a screening
estimate using 80% PV output, one-way efficiency from the engine's round-trip
assumption and continuous power limits; it does not replace hourly dispatch.
Power and autonomy are checked independently. Discharge power includes conversion
losses, so additional storage energy cannot hide an insufficient power rating.

Battery cycle and calendar inputs are explicit assumptions. Apply them to display
an estimated service life; use the separate button to copy the estimate to the
financial replacement year. Existing financial assumptions are not overwritten
implicitly. Review the replacement cost separately.

Generator integration follows the existing generator setting. Civil works can be
excluded. Add supplier-quoted items for site works, metering or accessories using
quantities, installed unit prices, source, date and confidence. Additional installed
scope does not receive the equipment installation percentage a second time.
Check it against existing lumped BOS allowances to avoid double-counting. All
prices use the selected catalog currency; no currency conversion is inferred.
Quotation VAT can be overridden with a project-appropriate rate. Coastal settings
flag mounting/fastener/enclosure requirements without inventing a cost premium.

New draft options survive the existing draft/scenario serialization. New sizing
snapshots carry performance checks and per-item pricing dates. BOM displays and
complete saved-run reports expose the evidence and checks. Historical snapshots
without new performance fields remain readable; their results are not recalculated.

## Exact model voltage data

Catalog inverter entries can optionally carry `pvElectricalSpecs` with MPPT min/max,
absolute maximum DC input voltage and a datasheet source URL. Panels can optionally
carry their exact Voc temperature coefficient. These fields are accepted by catalog
validation. Exact DC voltage and operating MPPT ceilings are checked separately.
Existing family-level estimates and assumed temperature coefficients remain explicitly
flagged for review until an operator records sourced data. Hot-weather MPPT, input
current distribution and detailed string/protection engineering still need review.

## Separate microinverter flow

The options link opens `/workspace/microinverters` for a signed-in workspace user.
This is a separate planning calculator, not a new central-inverter simulation mode.
It requires explicit per-input ratings and checks cold Voc, STC MPPT, conservative
input current and panel wattage. Missing data remains unassessed. Unit/panel/branch
counts and an independent quotation are calculated without central inverter or
battery line items. Manufacturer branch limits are user-entered; branch cables and
protective devices still need a complete supplier/engineering quote.

Starting values are labelled examples, not approved products. Costs are user-entered;
a zero price means no allowance. Grid-connected microinverters provide no battery
backup. Optional financing reuses the existing project-finance engine and takes
annual avoided electricity cost/O&M as explicit inputs. It uses fixed cashflows,
12% discount rate and 25 years; it does not estimate solar savings or account for
degradation, replacements or tariff escalation. Download the inputs, quotation and
financing illustration as JSON. This standalone calculator does not write a saved
project or issue an authoritative engineering design.

No database migration or new provider credential is required.
