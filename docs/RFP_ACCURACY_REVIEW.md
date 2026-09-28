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
