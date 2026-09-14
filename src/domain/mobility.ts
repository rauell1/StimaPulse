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

/**
 * Standard Roam Point 6 kW Single-Phase Distributed Fast-Charging Preset
 * Deployed at roadside SMEs, kiosks, cafés, and boda boda stages.
 * Charges two Roam Air motorcycles (3.2 kWh, 72V, 45A battery) in under one hour.
 */
export const ROAM_POINT_6KW_MICRO_HUB: FleetPlan = {
  resolutionMinutes: 60,
  siteLimitKw: 6.0,
  chargers: [
    { id: "roam-point-single-phase", powerKw: 6.0, count: 1 },
  ],
  vehicles: [
    // Morning rush charging (07:00 - 09:00)
    { id: "boda-01", batteryKwh: 3.2, arrivalIndex: 7, departureIndex: 8, arrivalSocFrac: 0.15, requiredDepartureSocFrac: 1.0, maximumChargeKw: 3.3, priority: 8 },
    { id: "boda-02", batteryKwh: 3.2, arrivalIndex: 7, departureIndex: 8, arrivalSocFrac: 0.20, requiredDepartureSocFrac: 1.0, maximumChargeKw: 3.3, priority: 8 },
    // Midday replenishment (11:00 - 13:00)
    { id: "boda-03", batteryKwh: 3.2, arrivalIndex: 11, departureIndex: 12, arrivalSocFrac: 0.30, requiredDepartureSocFrac: 0.95, maximumChargeKw: 3.3, priority: 5 },
    { id: "boda-04", batteryKwh: 3.2, arrivalIndex: 12, departureIndex: 13, arrivalSocFrac: 0.25, requiredDepartureSocFrac: 1.0, maximumChargeKw: 3.3, priority: 5 },
    // Afternoon / Evening peak (16:00 - 19:00)
    { id: "boda-05", batteryKwh: 3.2, arrivalIndex: 16, departureIndex: 17, arrivalSocFrac: 0.20, requiredDepartureSocFrac: 1.0, maximumChargeKw: 3.3, priority: 9 },
    { id: "boda-06", batteryKwh: 3.2, arrivalIndex: 17, departureIndex: 18, arrivalSocFrac: 0.10, requiredDepartureSocFrac: 1.0, maximumChargeKw: 3.3, priority: 9 },
    { id: "boda-07", batteryKwh: 3.2, arrivalIndex: 18, departureIndex: 19, arrivalSocFrac: 0.25, requiredDepartureSocFrac: 1.0, maximumChargeKw: 3.3, priority: 7 },
  ],
};

/**
 * Commercial 22 kW Three-Phase EV Fleet Charging Hub Preset
 * Deployed at commercial depots, logistics hubs, or supermarket parking facilities.
 */
export const COMMERCIAL_22KW_FLEET_HUB: FleetPlan = {
  resolutionMinutes: 60,
  siteLimitKw: 22.0,
  chargers: [
    { id: "three-phase-commercial-22kw", powerKw: 22.0, count: 1 },
  ],
  vehicles: [
    { id: "fleet-van-01", batteryKwh: 50.0, arrivalIndex: 8, departureIndex: 12, arrivalSocFrac: 0.20, requiredDepartureSocFrac: 0.90, maximumChargeKw: 11.0, priority: 6 },
    { id: "fleet-van-02", batteryKwh: 50.0, arrivalIndex: 10, departureIndex: 14, arrivalSocFrac: 0.30, requiredDepartureSocFrac: 0.90, maximumChargeKw: 11.0, priority: 6 },
    { id: "delivery-pickup-01", batteryKwh: 35.0, arrivalIndex: 13, departureIndex: 16, arrivalSocFrac: 0.15, requiredDepartureSocFrac: 0.85, maximumChargeKw: 11.0, priority: 8 },
  ],
};

