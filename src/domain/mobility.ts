import { z } from "zod";

export const fleetPlanSchema = z.object({
  resolutionMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  siteLimitKw: z.number().positive(),
  chargers: z.array(z.object({ id: z.string(), powerKw: z.number().positive(), count: z.number().int().positive() })).min(1),
  vehicles: z.array(z.object({
    id: z.string(),
    batteryKwh: z.number().positive(),
    arrivalIndex: z.number().int().min(0),
    departureIndex: z.number().int().positive(),
    arrivalSocFrac: z.number().min(0).max(1),
    requiredDepartureSocFrac: z.number().min(0).max(1),
    maximumChargeKw: z.number().positive(),
    priority: z.number().int().min(1).max(10).default(5),
  })).min(1),
});

export type FleetPlan = z.infer<typeof fleetPlanSchema>;

export function scheduleFleetCharging(rawPlan: unknown): {
  demandKw: number[];
  vehicles: Array<{ id: string; deliveredKwh: number; shortfallKwh: number; departureSocFrac: number }>;
  peakKw: number;
} {
  const plan = fleetPlanSchema.parse(rawPlan);
  const horizon = Math.max(...plan.vehicles.map((vehicle) => vehicle.departureIndex));
  const demandKw = new Array<number>(horizon).fill(0);
  const durationHours = plan.resolutionMinutes / 60;
  const chargerCapacityKw = plan.chargers.reduce((sum, charger) => sum + charger.powerKw * charger.count, 0);
  const outcomes = [...plan.vehicles]
    .sort((a, b) => a.departureIndex - b.departureIndex || b.priority - a.priority)
    .map((vehicle) => {
      const requiredKwh = Math.max(0, (vehicle.requiredDepartureSocFrac - vehicle.arrivalSocFrac) * vehicle.batteryKwh);
      let deliveredKwh = 0;
      for (let index = vehicle.arrivalIndex; index < vehicle.departureIndex && deliveredKwh < requiredKwh; index++) {
        const headroomKw = Math.max(0, Math.min(plan.siteLimitKw, chargerCapacityKw) - demandKw[index]);
        const powerKw = Math.min(vehicle.maximumChargeKw, headroomKw, (requiredKwh - deliveredKwh) / durationHours);
        demandKw[index] += powerKw;
        deliveredKwh += powerKw * durationHours;
      }
      return {
        id: vehicle.id,
        deliveredKwh,
        shortfallKwh: requiredKwh - deliveredKwh < 1e-9 ? 0 : requiredKwh - deliveredKwh,
        departureSocFrac: Math.min(1, vehicle.arrivalSocFrac + deliveredKwh / vehicle.batteryKwh),
      };
    });
  return { demandKw, vehicles: outcomes, peakKw: Math.max(...demandKw) };
}
