import { runPreview } from "./engine";
import type { PreviewInputs } from "./schema";
/** Re-dispatch each resource scenario; never scale payback inversely. */
export function yieldSensitivity(inputs: PreviewInputs) {
  return [
    { label: "Cautious", factor: 0.9 },
    { label: "Base", factor: 1 },
    { label: "Favourable", factor: 1.1 },
  ].map(({ label, factor }) => {
    const resource = inputs.solarResource;
    if (
      resource.peakSunHours * factor > 14 ||
      resource.monthlyPeakSunHours?.some((v) => v * factor > 14)
    )
      return { label, factor, financial: null };
    const result = runPreview({
      ...inputs,
      solarResource: {
        ...resource,
        peakSunHours: resource.peakSunHours * factor,
        monthlyPeakSunHours: resource.monthlyPeakSunHours?.map(
          (v) => v * factor,
        ),
      },
    });
    return { label, factor, financial: result.financial };
  });
}
