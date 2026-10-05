import type { PreviewInputs, PreviewResult, ValidationWarning } from "@/domain/schema";

/** Keep model warnings visible, with familiar explanations and the same quantities. */
export function resultWarning(warning: ValidationWarning, inputs: PreviewInputs, outputs: PreviewResult): string {
  const daily = (value: number) => `${value.toFixed(1)} kWh each day`;
  switch (warning.code) {
    case "unserved-demand": return `This system cannot supply all your electricity needs: ${daily(outputs.dispatch.unservedKwhDay)} is missing.`;
    case "ev-window-too-small": return `Your charging schedule is too short to deliver ${daily(outputs.dispatch.evUnservedKwhDay)}. Review vehicle arrival and departure times.`;
    case "inverter-clipping": return `${daily(outputs.dispatch.clippedKwhDay)} of solar energy is lost because the inverter cannot handle all the power. Review the panel and inverter sizes.`;
    case "curtailment-no-export": return `${daily(outputs.dispatch.curtailedKwhDay)} of solar energy goes unused because sending power to the grid is switched off.`;
    case "curtailment-export-cap": return `${daily(outputs.dispatch.curtailedKwhDay)} of solar energy goes unused because power sent to the grid is limited to ${inputs.grid.exportLimitKw} kW. Review battery size and grid permission.`;
    case "high-reserve": return "More than half of the battery is reserved for backup, leaving less energy for everyday use.";
    case "high-dc-ac-ratio": return "Your panels may produce more power than the inverter can handle in strong sunlight. Review their sizes.";
    default: return warning.message;
  }
}
