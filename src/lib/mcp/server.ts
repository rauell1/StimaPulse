import { z } from "zod";
import { runPreview } from "@/domain/engine";
import { baseFixture } from "@/domain/engine/fixtures";
import { previewInputsSchema } from "@/domain/schema";
import { getApprovedTariffBySlug } from "@/domain/tariffs";
import { loadKplcCatalog } from "@/lib/tariffs/kplc-store";
import { DEFAULT_SIZING_CATALOG } from "@/domain/sizing/catalog";
import { evaluateBatteryHealth } from "@/domain/battery-health";
import { sizeWaterPumpingSystem } from "@/domain/water-pumping-sizing";

export const MCP_PROTOCOL_VERSION = "2024-11-05";

export const MCP_SERVER_INFO = {
  name: "stimapulse-mcp",
  version: "1.0.0",
};

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const DEFAULT_24H_SOC = [
  0.5, 0.45, 0.4, 0.35, 0.3, 0.25,
  0.3, 0.42, 0.6, 0.82, 0.95, 1.0,
  1.0, 0.98, 0.92, 0.86, 0.8, 0.74,
  0.68, 0.62, 0.58, 0.54, 0.52, 0.5,
];

const simulateArgsSchema = z.object({
  pvKwp: z.number().min(0).max(100_000).optional(),
  inverterAcKw: z.number().min(0.1).max(100_000).optional(),
  batteryUsableKwh: z.number().min(0).max(1_000_000).optional(),
  dailyLoadKwh: z.number().min(0).max(1_000_000).optional(),
  peakSunHours: z.number().min(0.5).max(14).optional(),
  gridAvailable: z.boolean().optional(),
  exportAllowed: z.boolean().optional(),
  currency: z.string().min(3).max(3).optional(),
  capexMinor: z.number().int().min(0).optional(),
});

const tariffArgsSchema = z.object({
  slug: z.string().min(1).max(120).optional(),
  country: z.string().min(2).max(2).optional(),
});

const catalogArgsSchema = z.object({
  category: z.enum(["panels", "inverters", "batteries", "cost-book", "all"]).default("all"),
});

const batteryHealthArgsSchema = z.object({
  usableKwh: z.number().min(0).max(100_000),
  maxChargeKw: z.number().min(0).max(50_000).optional(),
  maxDischargeKw: z.number().min(0).max(50_000).optional(),
  socByHour: z.array(z.number().min(0).max(1)).min(2).max(168).optional(),
  ambientTempC: z.number().min(-30).max(65).default(25),
  chemistry: z.enum(["LFP", "NMC", "LeadAcid"]).default("LFP"),
  capexMinor: z.number().int().min(0).optional(),
  replacementCostMinor: z.number().int().min(0).optional(),
  eolRetentionFraction: z.number().min(0.5).max(0.95).default(0.8),
  projectionYears: z.number().int().min(5).max(25).default(15),
});

const waterPumpingArgsSchema = z.object({
  staticWaterLevelM: z.number().min(0).max(1000),
  drawdownM: z.number().min(0).max(500),
  dischargeElevationM: z.number().min(0).max(500),
  dailyWaterDemandM3: z.number().min(0.1).max(50_000),
  pipeLengthM: z.number().min(1).max(10_000).optional(),
  pipeDiameterMm: z.number().min(10).max(500).optional(),
  pressureHeadM: z.number().min(0).max(200).default(0),
  peakSunHours: z.number().min(1).max(12).default(5.5),
  pumpEfficiency: z.number().min(0.2).max(1.0).default(0.7),
  motorEfficiency: z.number().min(0.4).max(1.0).default(0.9),
  pvDerateFrac: z.number().min(0.4).max(1.0).default(0.8),
  currency: z.string().min(3).max(3).default("KES"),
});

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "simulate_solar",
    description:
      "Run StimaPulse's hourly conservation-enforced solar + BESS + grid dispatch and 20-year financial simulation.",
    inputSchema: {
      type: "object",
      properties: {
        pvKwp: { type: "number", description: "DC PV array capacity in kWp" },
        inverterAcKw: { type: "number", description: "Inverter continuous AC rating in kW" },
        batteryUsableKwh: { type: "number", description: "Usable BESS energy in kWh (0 for grid-tied)" },
        dailyLoadKwh: { type: "number", description: "Total daily site demand in kWh/day" },
        peakSunHours: { type: "number", description: "Plane-of-array equivalent sun hours per day" },
        gridAvailable: { type: "boolean", description: "Whether utility grid is connected" },
        exportAllowed: { type: "boolean", description: "Whether net export / feed-in is allowed" },
        currency: { type: "string", description: "3-letter ISO currency code (e.g. KES, USD)" },
        capexMinor: { type: "integer", description: "Optional capital cost in currency minor units" },
      },
    },
  },
  {
    name: "lookup_kplc_tariffs",
    description:
      "Retrieve gazetted Kenya EPRA / KPLC tariff schedules and East African commercial TOU profiles.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Optional tariff slug (e.g. ke-ci1, ke-dom)" },
        country: { type: "string", description: "Optional 2-letter ISO country filter (e.g. KE)" },
      },
    },
  },
  {
    name: "list_equipment_catalog",
    description:
      "List StimaPulse verified Tier-1 solar panels, inverters, LFP batteries, and Kenya cost-book pricing.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["panels", "inverters", "batteries", "cost-book", "all"],
          description: "Equipment catalog category filter",
        },
      },
    },
  },
  {
    name: "assess_battery_health",
    description:
      "Run ASTM E1049-85 Rainflow cycle counting and Arrhenius thermal aging for LFP/NMC/Lead-Acid BESS.",
    inputSchema: {
      type: "object",
      required: ["usableKwh"],
      properties: {
        usableKwh: { type: "number", description: "Usable battery storage capacity in kWh" },
        maxChargeKw: { type: "number" },
        maxDischargeKw: { type: "number" },
        ambientTempC: { type: "number", description: "Operating temperature in deg C (default 25)" },
        chemistry: { type: "string", enum: ["LFP", "NMC", "LeadAcid"] },
        eolRetentionFraction: { type: "number" },
        projectionYears: { type: "integer" },
      },
    },
  },
  {
    name: "size_water_pumping",
    description:
      "Size a borehole solar water pumping array using Hazen-Williams pipe friction and total dynamic head.",
    inputSchema: {
      type: "object",
      required: ["staticWaterLevelM", "drawdownM", "dischargeElevationM", "dailyWaterDemandM3"],
      properties: {
        staticWaterLevelM: { type: "number", description: "Static water level depth in meters" },
        drawdownM: { type: "number", description: "Pumping drawdown in meters" },
        dischargeElevationM: { type: "number", description: "Static head above ground to storage tank in meters" },
        dailyWaterDemandM3: { type: "number", description: "Required daily water volume in m3/day" },
        pipeLengthM: { type: "number" },
        pipeDiameterMm: { type: "number" },
        peakSunHours: { type: "number" },
      },
    },
  },
];

function toolResult(payload: unknown, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    isError,
  };
}

async function callTool(name: string, rawArgs: unknown) {
  const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};

  if (name === "simulate_solar") {
    const parsed = simulateArgsSchema.safeParse(args);
    if (!parsed.success) {
      return { code: -32602 as const, error: parsed.error.issues.map((i) => i.message).join("; ") };
    }
    const v = parsed.data;
    const base = baseFixture();
    const scaleFactor =
      v.dailyLoadKwh !== undefined
        ? v.dailyLoadKwh / Math.max(0.001, base.loadKwByHour.reduce((sum, kw) => sum + kw, 0))
        : 1;
    const candidate = previewInputsSchema.parse({
      ...base,
      site: { ...base.site, ...(v.currency ? { currency: v.currency.toUpperCase() } : {}) },
      solarResource: {
        ...base.solarResource,
        ...(v.peakSunHours !== undefined ? { peakSunHours: v.peakSunHours } : {}),
      },
      pv: { ...base.pv, ...(v.pvKwp !== undefined ? { dcKwp: v.pvKwp } : {}) },
      inverter: { ...base.inverter, ...(v.inverterAcKw !== undefined ? { acKw: v.inverterAcKw } : {}) },
      battery: {
        ...base.battery,
        ...(v.batteryUsableKwh !== undefined ? { usableKwh: v.batteryUsableKwh } : {}),
      },
      grid: {
        ...base.grid,
        ...(v.gridAvailable !== undefined ? { available: v.gridAvailable } : {}),
        ...(v.exportAllowed !== undefined ? { exportAllowed: v.exportAllowed } : {}),
      },
      financial: {
        ...base.financial,
        ...(v.capexMinor !== undefined ? { capexMinor: v.capexMinor } : {}),
      },
      loadKwByHour: base.loadKwByHour.map((kw) => Number((kw * scaleFactor).toFixed(4))),
    });
    const outputs = runPreview(candidate);
    return { result: toolResult(outputs) };
  }

  if (name === "lookup_kplc_tariffs") {
    const parsed = tariffArgsSchema.safeParse(args);
    if (!parsed.success) {
      return { code: -32602 as const, error: parsed.error.issues.map((i) => i.message).join("; ") };
    }
    const catalog = await loadKplcCatalog();
    if (parsed.data.slug) {
      const profile =
        catalog.profiles.find((p) => p.slug === parsed.data.slug) ??
        getApprovedTariffBySlug(parsed.data.slug);
      if (!profile) {
        return {
          result: toolResult({ error: `Tariff profile '${parsed.data.slug}' not found.` }, true),
        };
      }
      return { result: toolResult(profile) };
    }
    const country = parsed.data.country?.toUpperCase();
    const profiles = country
      ? catalog.profiles.filter((p) => p.countryCode === country)
      : catalog.profiles;
    return {
      result: toolResult({
        source: catalog.source,
        updatedAt: catalog.updatedAt,
        surchargesEffectiveFrom: catalog.surchargesEffectiveFrom,
        profiles,
      }),
    };
  }

  if (name === "list_equipment_catalog") {
    const parsed = catalogArgsSchema.safeParse(args);
    if (!parsed.success) {
      return { code: -32602 as const, error: parsed.error.issues.map((i) => i.message).join("; ") };
    }
    const cat = parsed.data.category;
    const data =
      cat === "panels"
        ? DEFAULT_SIZING_CATALOG.panels
        : cat === "inverters"
          ? DEFAULT_SIZING_CATALOG.inverters
          : cat === "batteries"
            ? DEFAULT_SIZING_CATALOG.batteries
            : cat === "cost-book"
              ? DEFAULT_SIZING_CATALOG.costBook
              : {
                  panels: DEFAULT_SIZING_CATALOG.panels,
                  inverters: DEFAULT_SIZING_CATALOG.inverters,
                  batteries: DEFAULT_SIZING_CATALOG.batteries,
                  costBook: DEFAULT_SIZING_CATALOG.costBook,
                  governance: DEFAULT_SIZING_CATALOG.governance,
                };
    return { result: toolResult(data) };
  }

  if (name === "assess_battery_health") {
    const parsed = batteryHealthArgsSchema.safeParse(args);
    if (!parsed.success) {
      return { code: -32602 as const, error: parsed.error.issues.map((i) => i.message).join("; ") };
    }
    const d = parsed.data;
    const result = evaluateBatteryHealth({
      usableKwh: d.usableKwh,
      maxChargeKw: d.maxChargeKw ?? d.usableKwh * 0.5,
      maxDischargeKw: d.maxDischargeKw ?? d.usableKwh * 0.5,
      socByHour: d.socByHour ?? DEFAULT_24H_SOC,
      ambientTempC: d.ambientTempC,
      chemistry: d.chemistry,
      capexMinor: d.capexMinor,
      replacementCostMinor: d.replacementCostMinor,
      eolRetentionFraction: d.eolRetentionFraction,
      projectionYears: d.projectionYears,
    });
    return { result: toolResult(result) };
  }

  if (name === "size_water_pumping") {
    const parsed = waterPumpingArgsSchema.safeParse(args);
    if (!parsed.success) {
      return { code: -32602 as const, error: parsed.error.issues.map((i) => i.message).join("; ") };
    }
    const result = sizeWaterPumpingSystem(parsed.data);
    return { result: toolResult(result) };
  }

  return { code: -32601 as const, error: `Unknown tool: ${name}` };
}

export async function handleMcpRequest(payload: unknown): Promise<JsonRpcResponse | null> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32600, message: "Invalid JSON-RPC Request." },
    };
  }
  const req = payload as JsonRpcRequest;
  const id = req.id === undefined ? null : req.id;

  if (req.jsonrpc !== "2.0" || typeof req.method !== "string" || !req.method) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid JSON-RPC 2.0 envelope." },
    };
  }

  if (req.method === "notifications/initialized") {
    return req.id === undefined ? null : { jsonrpc: "2.0", id, result: {} };
  }

  if (req.method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: MCP_SERVER_INFO,
      },
    };
  }

  if (req.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: MCP_TOOLS,
      },
    };
  }

  if (req.method === "tools/call") {
    const params = req.params;
    const name = typeof params?.name === "string" ? params.name : "";
    if (!name) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Missing tool name in tools/call params." },
      };
    }
    const outcome = await callTool(name, params?.arguments);
    if (outcome.code !== undefined) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: outcome.code, message: outcome.error },
      };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: outcome.result,
    };
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${req.method}` },
  };
}
