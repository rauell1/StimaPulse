/**
 * Site-level system catalog: the single source of truth for the systems a
 * project can include. Every surface (new-project wizard, change-systems
 * form, system badges, plan site picker) renders from this list so labels,
 * order, and form field names can never drift apart.
 *
 * Battery storage is deliberately NOT a site system: it is sized and tuned
 * inside an assessment (the plan-draft battery assumptions), not toggled at
 * project level, so there is no battery card in the wizard and no
 * `batteryEnabled` flag on sites.
 */

export const SYSTEMS = [
  {
    id: "solarEnabled",
    label: "Solar panels",
    shortLabel: "Solar",
    icon: "☀",
    description:
      "See how solar panels could reduce your bill and what a suitable system may cost.",
    recommended: true,
  },
  {
    id: "gridEnabled",
    label: "Electricity grid",
    shortLabel: "Electricity",
    icon: "⚡",
    description:
      "Include the electricity you buy from your utility and compare it with solar.",
    recommended: false,
  },
  {
    id: "evChargingEnabled",
    label: "EV charging",
    shortLabel: "EV",
    icon: "🚗",
    description:
      "Estimate the power and cost needed to charge your vehicles.",
    recommended: false,
  },
  {
    id: "waterPumpingEnabled",
    label: "Water pumping",
    shortLabel: "Water",
    icon: "💧",
    description:
      "Plan borehole pumping, water storage, and the energy needed to run the pump.",
    recommended: false,
  },
] as const;

export type SystemId = (typeof SYSTEMS)[number]["id"];

/**
 * Water pumping is hidden while the solar journey is finished. Flip this to
 * bring back the system choice, the Water page and its links. Existing
 * projects keep their water data either way.
 */
export const WATER_PUMPING_AVAILABLE = false;

/** The systems people can choose today, in catalog order. */
export const AVAILABLE_SYSTEMS = SYSTEMS.filter(
  (system) => WATER_PUMPING_AVAILABLE || system.id !== "waterPumpingEnabled",
);

/** The site column / form field name carrying each system's enabled flag. */
export const SYSTEM_IDS = SYSTEMS.map((system) => system.id) as readonly SystemId[];

/**
 * The systems that make a site eligible for an energy assessment. Water
 * pumping is assessed through its own water plan instead.
 */
export const ENERGY_SYSTEM_IDS: readonly SystemId[] = [
  "solarEnabled",
  "gridEnabled",
  "evChargingEnabled",
];

export function isEnergySystem(id: SystemId): boolean {
  return ENERGY_SYSTEM_IDS.includes(id);
}

export function systemById(id: SystemId) {
  return SYSTEMS.find((system) => system.id === id)!;
}

/** Ids of the enabled systems for a site that people can see, in catalog order. */
export function enabledSystemIds(
  flags: Partial<Record<SystemId, boolean>>,
): SystemId[] {
  return AVAILABLE_SYSTEMS.filter((system) => flags[system.id]).map(
    (system) => system.id,
  );
}

/** True when any energy system is enabled on the site. */
export function hasEnergySystems(
  flags: Partial<Record<SystemId, boolean>>,
): boolean {
  return ENERGY_SYSTEM_IDS.some((id) => flags[id]);
}
