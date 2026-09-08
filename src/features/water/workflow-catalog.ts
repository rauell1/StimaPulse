export type Field = {
  key: string; label: string; type?: "text" | "number" | "date" | "url" | "notes" | "select";
  required?: boolean; min?: number; max?: number; options?: string[];
};
export type RecordTemplate = {
  key: string; label: string; group: "Field reports" | "Equipment" | "Commercial" | "Service";
  description: string; fields: Field[]; tables?: { key: string; label: string; fields: Field[]; minRows?: number }[];
};
const text = (key: string, label: string, required = false): Field => ({ key, label, required });
const num = (key: string, label: string, required = false, min = 0, max = 1_000_000): Field => ({ key, label, type: "number", required, min, max });
const notes = (key: string, label: string): Field => ({ key, label, type: "notes" });
const choice = (key: string, label: string, options: string[]): Field => ({ key, label, type: "select", options, required: true });
const source: Field = { key: "sourceUrl", label: "Project evidence link", type: "url" };
const recommendations = notes("recommendations", "Findings and recommended next steps");

// Structures adapted from the owner's engineering archive. No customer data,
// supplier rates, equipment endorsements, or project-specific limits are seeded.
export const WATER_RECORD_TEMPLATES: RecordTemplate[] = [
  {
    key: "survey-drilling", label: "Survey and drilling record", group: "Field reports",
    description: "Keep the survey recommendation separate from the completed borehole construction.",
    fields: [text("contractor", "Surveyor / drilling contractor"), num("recommendedDepth", "Recommended depth (m)"), num("expectedYield", "Expected yield (m³/h)"), num("drilledDepth", "Drilled depth (m)"), num("effectiveDepth", "Effective depth (m)"), text("permitReference", "Permit reference"), source, recommendations],
    tables: [{ key: "intervals", label: "Geology and construction intervals", fields: [num("from", "From depth (m)", true), num("to", "To depth (m)", true), text("formation", "Formation / casing / screen", true), text("observation", "Observation")] }],
  },
  {
    key: "test-series", label: "Pumping and recovery field report", group: "Field reports",
    description: "Enter elapsed minutes separately for pumping and recovery. The final pumping observation is the reference for recovery.",
    fields: [num("staticLevel", "Static water level (m)", true), num("intakeDepth", "Pump intake depth (m)"), num("designYield", "Engineer-recommended design yield (m³/h)"), num("maxHours", "Engineer-recommended maximum hours/day", false, 0, 24), text("recommendationBy", "Recommendation author / report reference"), source, recommendations],
    tables: [
      { key: "pumping", label: "Pumping observations", minRows: 1, fields: [num("minute", "Elapsed minutes", true), num("level", "Water level (m)", true), num("flow", "Discharge (m³/h)", true, 0.001)] },
      { key: "recovery", label: "Recovery after pump stopped", fields: [num("minute", "Minutes since stop", true), num("level", "Water level (m)", true)] },
    ],
  },
  {
    key: "camera", label: "Camera inspection", group: "Field reports",
    description: "Record observed conditions by depth. Water-column height alone does not establish a sustainable yield.",
    fields: [num("staticLevel", "Static water level (m)", true), num("probeDepth", "Maximum probe depth (m)", true), text("clarity", "Observed water clarity", true), text("equipment", "Inspection equipment"), source, recommendations],
    tables: [{ key: "intervals", label: "Depth observations", fields: [num("from", "From depth (m)", true), num("to", "To depth (m)", true), text("construction", "Casing / screen / joints"), text("condition", "Condition or defect", true), text("evidence", "Photo / video time reference")] }],
  },
  {
    key: "flushing", label: "Flushing and rehabilitation", group: "Field reports",
    description: "Record the method, work performed, and observed before/after condition. Follow-up testing is recorded explicitly.",
    fields: [text("method", "Method", true), num("depth", "Working depth (m)"), num("hours", "Duration (hours)"), text("before", "Condition before work", true), text("after", "Condition after work", true), notes("materials", "Equipment and materials used"), notes("followUp", "Follow-up testing / outstanding actions"), source, recommendations],
  },
  {
    key: "water-quality", label: "Water analysis record", group: "Field reports",
    description: "Capture laboratory results with units and their source. Suitability and treatment decisions require a qualified review.",
    fields: [text("laboratory", "Laboratory", true), text("sampleReference", "Sample reference", true), text("intendedUse", "Intended water use", true), source, recommendations],
    tables: [{ key: "results", label: "Laboratory results", minRows: 1, fields: [text("parameter", "Parameter", true), text("result", "Result (including < or not detected)", true), text("unit", "Unit"), text("method", "Method"), text("limit", "Reference limit and standard / edition")] }],
  },
  {
    key: "equipment", label: "Pump and electrical selection worksheet", group: "Equipment",
    description: "Check a candidate against supplied manufacturer data. This is a review worksheet, not automatic equipment approval.",
    fields: [text("pumpModel", "Candidate pump model", true), source, num("flow", "Design flow (m³/h)", true, 0.001), num("head", "Required total dynamic head (m)", true, 0.001), num("motorKw", "Motor rated power (kW)", true, 0.001), num("motorCurrent", "Motor nameplate current (A)", true, 0.001), choice("motorPhase", "Motor phase", ["1", "3"]), text("controllerModel", "Controller model", true), num("controllerKw", "Controller rated output (kW)", true, 0.001), num("controllerCurrent", "Controller output current (A)", true, 0.001), choice("controllerPhase", "Controller output phase", ["1", "3"]), num("cableLength", "Cable route length (m)"), num("cableArea", "Cable cross-section (mm²)"), text("riser", "Riser diameter, material and pressure rating"), notes("protection", "Protection, earthing, float / dry-run controls"), notes("commissioning", "Commissioning measurements and outstanding checks")],
    tables: [{ key: "curve", label: "Manufacturer head-flow curve points (same speed and configuration)", minRows: 2, fields: [num("flow", "Flow (m³/h)", true), num("head", "Head (m)", true)] }],
  },
  {
    key: "solarization", label: "Pump solarization worksheet", group: "Equipment",
    description: "Use temperature-corrected manufacturer voltages for the design location. These checks do not replace a seasonal water-yield simulation.",
    fields: [text("module", "PV module model", true), text("controller", "Pump controller model", true), source, num("moduleW", "Module rated power (W)", true, 1), num("coldVoc", "Module cold-condition Voc (V)", true, 0.01), num("hotVmp", "Module hot-condition Vmp (V)", true, 0.01), num("coldVmp", "Module cold-condition Vmp (V)", true, 0.01), num("isc", "Module design short-circuit current (A)", true, 0.01), num("series", "Modules per series string", true, 1, 1000), num("parallel", "Parallel strings", true, 1, 1000), num("dcMax", "Controller maximum DC voltage (V)", true, 1), num("mpptMin", "Controller MPPT minimum voltage (V)", true, 1), num("mpptMax", "Controller MPPT maximum voltage (V)", true, 1), num("inputCurrent", "Controller maximum PV short-circuit current (A)", true, 0.01), notes("temperatureBasis", "Temperature and current correction basis"), notes("mounting", "Mounting and cable routes"), notes("protection", "Isolation, surge, earthing and water-level controls"), recommendations],
  },
  {
    key: "quotation", label: "Water BOQ and quotation", group: "Commercial",
    description: "Create an itemized project estimate. Enter current quoted rates; reused and excluded items are retained but not charged.",
    fields: [text("currency", "Three-letter currency code", true), text("supplierReference", "Supplier / rate-source reference", true), { key: "validUntil", label: "Valid until", type: "date", required: true }, notes("scope", "Scope and assumptions"), notes("exclusions", "Exclusions"), notes("delivery", "Delivery and commissioning"), notes("paymentTerms", "Payment terms"), source],
    tables: [{ key: "lines", label: "Bill of quantities (include transport and labour as separate lines)", minRows: 1, fields: [text("description", "Description / specification", true), text("unit", "Unit", true), num("quantity", "Quantity", true, 0.001), num("rate", "Unit rate", true), num("tax", "Tax (%)", true, 0, 100), choice("supply", "Supply basis", ["new", "reuse", "excluded"])] }],
  },
  {
    key: "service", label: "Service, overhaul and warranty record", group: "Service",
    description: "Append an update under the same job reference to preserve the service history. A warranty record is not a supplier approval.",
    fields: [text("jobReference", "Job reference", true), choice("status", "Job status", ["open", "in-progress", "awaiting-parts", "awaiting-warranty", "completed"]), text("technician", "Technician", true), text("assetSerial", "Pump / motor serial number"), notes("complaint", "Reported fault"), notes("workDone", "Work performed"), notes("acceptance", "Post-service test results and acceptance"), { key: "nextService", label: "Next service due", type: "date" }, { key: "warrantyUntil", label: "Documented warranty expiry", type: "date" }, text("claimReference", "Warranty claim reference"), choice("claimStatus", "Warranty claim status", ["not-requested", "submitted", "approved", "rejected"]), source, recommendations],
    tables: [{ key: "components", label: "Component findings and replacement parts", fields: [text("component", "Component", true), text("finding", "Finding / measured value and unit", true), text("action", "Action / replacement part"), text("after", "Post-service result")] }],
  },
];

export function waterTemplate(key: string) {
  return WATER_RECORD_TEMPLATES.find((template) => template.key === key);
}
