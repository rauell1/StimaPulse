# Aga Khan Mombasa RFP extraction review

Reviewed 28 September 2026 against the original 22-page PDF supplied in Downloads. Its SHA-256, `50b6cbece02872ed22d693f8ba40f3fdbd93f81349267d49342bd26fee6962bf`, exactly matches the saved security scan for asset `290133e9-48b3-4eae-a67d-1638b310652d`. The saved extraction was read without modifying the customer's record or sending the document to another provider.

**Result: the saved extraction is incomplete and must not be treated as a verified design specification.** Successful generation did not establish accuracy.

| Item | Source evidence, PDF page | Saved extraction | Review |
| --- | --- | --- | --- |
| Site/client | Aga Khan Academy, Mombasa; AKES Kenya, pp. 1, 3, 16 | Substantially matches | Correct identification |
| Daily consumption | Facility section average 2,523 kWh/day, p. 5 | 2,523 kWh/day | Correct value; this is facility consumption, not a stated incremental EV load |
| Solar PV | Existing 240 kWp and proposed additional 100 kWp, p. 5 | Target 340 kWp | Derived sum presented as a source fact. Keep existing and expansion separate; total design scope needs confirmation |
| Storage | Proposed 430 kWh lithium-ion AC-coupled BESS, p. 5 | 430 kWh, summary implies existing system | Capacity correct; planned status needs correction |
| Charger count/power | Two charging points, at least 120 kW continuous each, pp. 6–7 | Two, 120 kW each | Lower-bound values correct; minimum and continuous-duty qualifications omitted |
| Protocol/connectors | CCS2 minimum, GB/T or approved equivalent where needed; OCPP 1.6J or later, pp. 6–7 | CCS2; OCPP 1.6J | Optional connector requirement and later-version allowance omitted |
| Outdoor protection | IP55, IK10, coastal/marine corrosion protection, p. 7 | Missing | Material omission |
| Monitoring | Smart load management, dynamic allocation, alarms, archived records no farther than 15 minutes apart, pp. 7–9 | Mostly missing | Material omission |
| Grid/inverters | 415 V three-phase four-wire; existing four 50 kW grid-tied inverters, p. 5 | Missing | Must not infer a new inverter procurement rating |
| Price currency | Financial bid in USD, all associated costs and taxes included, p. 14 | USD | Correct bid currency. Does not establish the electricity tariff currency or rate |
| Visit | 14 August 2026, p. 4 | 14 August 2026 | Correct |
| Proposal deadline | 7 September 2026, 17:00 EAT, p. 16 | Date present, also used as completion date | Completion-date assignment is wrong; time/timezone omitted |
| Completion | Bidder to propose implementation and completion programme, pp. 13–15 | 7 September 2026 | No fixed works completion date established by this source |
| Warranty/service | Minimum five years; respond within 24 hours; restore/replace within 72 hours where replacement required; parts availability ten years, p. 13 | Missing | Material commercial omission |
| Deliverables | Designs, BoQ, equipment, installation, protection/BOS, tests, commissioning, as-builts, manuals, certificates, training and handover, pp. 4, 9–14 | Empty list | Material omission |
| Submission/contact | Signed electronic proposal and notice of intent to the stated Endustrial Support email, pp. 14, 16 | Empty contacts list | Material omission |
| Evaluation | 70% technical and 30% financial, p. 16 | Missing | Commercial omission |
| Unknown design inputs | Fleet schedules, verified transformer capacity, site survey, selected topology and implementation programme require confirmation | Empty questions list | False impression of completeness |

## Implemented safeguards

- Extraction distinguishes existing solar, proposed expansion, explicit total target and bid submission date.
- A completion date requires a verbatim source quote with completion/delivery context; proposal/submission context is rejected.
- Instructions require requirements and deliverables from all pages and preserve planned-versus-existing status and units.
- Auto-fill requires explicit source review, including legacy saved extractions. Users must correct differences before calculating.
- These safeguards do not certify model accuracy. The original saved extraction remains preserved as evidence; it has not been silently rewritten. A new model run must be compared again before acceptance.

Private source text, saved JSON and provenance are stored only in ignored local `work/launch-readiness/`; they are not repository artifacts.

## Corrected candidate and regression guards (29 September 2026)

The original PDF and the historical saved extraction are unchanged. A separately
identified corrected candidate lives in `src/lib/ai/fixtures/aga-khan-rfp.ts`
(`CORRECTED_CANDIDATE`). Its page text is a paraphrase of the page-cited facts in the table
above, not the customer's verbatim document, and nothing was sent to any provider.

| Field | Historical saved output | Corrected candidate | Source page | Automated guard now applied to any model output |
| --- | --- | --- | --- | --- |
| Completion date | 7 Sep 2026 (bid deadline) | null; bidder proposes programme (open question) | 13–16 | Withheld unless a verbatim completion/commissioning quote exists; bid/proposal context rejected |
| Bid deadline | date only | 7 Sep 2026 17:00 EAT | 16 | Separate `bidSubmissionDate` field |
| Solar | target 340 kWp (derived sum) | existing 240 kWp; proposed +100 kWp; total target null | 5 | Every numeric value needs a verbatim source quote containing that number; 340 has none and is withheld |
| Storage | 430 kWh, implied existing | 430 kWh, status proposed | 5 | `batteryCapacityStatus`; a status that contradicts its own quote becomes `unspecified` plus an open question |
| Chargers | 2 × 120 kW | 2 × at least 120 kW continuous (`minimum`) | 6 | `evChargerPowerQualifier`; missing qualifier becomes `unspecified`, never exact |
| Inverters | missing | four existing 50 kW; no new rating specified | 5 | Separate `existingInverterCapacityKw`; new rating not inferred |
| Connectors/protocol/environment/monitoring | CCS2, OCPP 1.6J only | CCS2 min, GB/T where required, OCPP 1.6J or later, IP55, IK10, marine corrosion, load management, ≤15-min records | 7, 9 | `missingMaterialTopics` checks lists for these topics |
| Warranty/service/spares | missing | ≥5 years; 24 h response; 72 h restore/replace; parts 10 years | 13 | Same topic check |
| Deliverables/submission/evaluation | empty | designs … handover; signed electronic proposal; 70/30 | 4, 9–16 | Same topic check |
| Unresolved questions | empty | completion programme, PV scope, transformer, fleet schedule, survey, topology | — | Guards add open questions for every withheld value |

Verification: `npx vitest run src/lib/ai` (30 tests) applies the guards to a reproduction of
the historical failures and to the corrected candidate, including page citations.
`npx tsx scripts/evaluate-rfp-extraction.ts <extraction.json>` compares any extraction
field by field; the historical pattern fails 15 checks and the candidate is accepted.

**Not accepted: automated extraction of the original RFP.** The configured NVIDIA hosted
endpoint is governed by NVIDIA's API trial terms (testing and evaluation only, no
production use, no confidential or personal data). The original RFP is a customer
document, so it was not re-sent. Live acceptance requires the owner to obtain a provider
arrangement that permits processing customer documents (or the customer's written
permission for evaluation use), then re-run analysis on the saved asset and pass
`scripts/evaluate-rfp-extraction.ts`. The manually corrected candidate proves the
guards, not model accuracy.
