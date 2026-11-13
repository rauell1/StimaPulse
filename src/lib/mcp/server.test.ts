import { describe, expect, it } from "vitest";
import { handleMcpRequest, MCP_PROTOCOL_VERSION, MCP_TOOLS } from "./server";

describe("StimaPulse MCP Server", () => {
  it("completes initialize and tools/list handshake", async () => {
    const init = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {} },
    });
    expect(init?.error).toBeUndefined();
    expect((init?.result as { protocolVersion: string; serverInfo: { name: string } }).protocolVersion).toBe(
      MCP_PROTOCOL_VERSION,
    );

    const listed = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    const tools = (listed?.result as { tools: typeof MCP_TOOLS }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      "simulate_solar",
      "lookup_kplc_tariffs",
      "list_equipment_catalog",
      "assess_battery_health",
      "size_water_pumping",
    ]);
  });

  it("executes all 5 engineering tools and returns structured JSON payloads", async () => {
    const simRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: {
        name: "simulate_solar",
        arguments: { pvKwp: 12, inverterAcKw: 10, batteryUsableKwh: 20, dailyLoadKwh: 45 },
      },
    });
    expect(simRes?.error).toBeUndefined();
    const simText = (simRes?.result as { content: Array<{ text: string }> }).content[0].text;
    const simJson = JSON.parse(simText);
    expect(simJson.hours).toHaveLength(24);
    expect(simJson.dispatch.solarKwhDay).toBeGreaterThan(0);

    const tariffRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "lookup_kplc_tariffs", arguments: { country: "KE" } },
    });
    const tariffJson = JSON.parse(
      (tariffRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(tariffJson.profiles.length).toBeGreaterThan(0);

    const catalogRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: { name: "list_equipment_catalog", arguments: { category: "panels" } },
    });
    const panelsJson = JSON.parse(
      (catalogRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(Array.isArray(panelsJson)).toBe(true);
    expect(panelsJson.length).toBeGreaterThan(0);

    const batteryRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: {
        name: "assess_battery_health",
        arguments: { usableKwh: 30, ambientTempC: 30, chemistry: "LFP" },
      },
    });
    const batteryJson = JSON.parse(
      (batteryRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(batteryJson.efcPerYear).toBeGreaterThan(0);

    const pumpRes = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "size_water_pumping",
        arguments: {
          staticWaterLevelM: 45,
          drawdownM: 12,
          dischargeElevationM: 15,
          dailyWaterDemandM3: 40,
        },
      },
    });
    const pumpJson = JSON.parse(
      (pumpRes?.result as { content: Array<{ text: string }> }).content[0].text,
    );
    expect(pumpJson.recommendedPvKwp).toBeGreaterThan(0);
  });

  it("returns JSON-RPC -32601 / -32602 errors for unknown methods or invalid args", async () => {
    const unknownMethod = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 99,
      method: "resources/unknown",
    });
    expect(unknownMethod?.error?.code).toBe(-32601);

    const invalidArgs = await handleMcpRequest({
      jsonrpc: "2.0",
      id: 100,
      method: "tools/call",
      params: { name: "assess_battery_health", arguments: { usableKwh: -5 } },
    });
    expect(invalidArgs?.error?.code).toBe(-32602);
  });
});
