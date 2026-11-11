/**
 * Authoritative OpenAPI 3.1.0 Specification for StimaPulse Platform APIs
 */

export const StimaPulse_OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "StimaPulse Institutional Energy & Solar Simulation API",
    version: "1.0.0",
    description: `
**StimaPulse** provides deterministic, tariff-aware PV, battery storage, and commercial EV charging simulation engines tailored for African energy markets.

### Key Capabilities
- **Deterministic Energy Simulation**: 8,760-hour and 24-hour representative dispatch modeling with solar irradiance, TOU netting, and EV fleet demands.
- **Battery Health & Electrochemical Aging**: ASTM E1049-85 Rainflow cycle counting, Arrhenius thermal degradation acceleration, and calendar vs. cycling aging separation.
- **Regional Tariff Library**: Gazetted commercial and industrial tariffs for Kenya Power (KPLC), Umeme (Uganda), and TANESCO (Tanzania) with EPRA pass-through surcharges (FCC, FERFA, INFA, REP, VAT).
- **Equipment Sizing Catalog**: Vetted distributor costbooks for Tier-1 panels, commercial inverters, and lithium energy storage systems.
- **Immutable Reproducibility**: Machine-readable JSON run records with cryptographically verifiable inputs, outputs, and engine versions.
    `.trim(),
    contact: {
      name: "StimaPulse Engineering",
      url: "https://stimapulse.com",
      email: "support@stimapulse.com",
    },
    license: {
      name: "Proprietary",
      url: "https://stimapulse.com/terms",
    },
  },
  servers: [
    {
      url: "https://stimapulse.com",
      description: "Production Server",
    },
    {
      url: "http://localhost:3000",
      description: "Local Development Server",
    },
  ],
  tags: [
    {
      name: "Simulation",
      description: "Deterministic solar PV, storage, and load dispatch calculations",
    },
    {
      name: "Battery Health",
      description: "Electrochemical aging, cycle counting, RUL, and thermal stress models",
    },
    {
      name: "Tariffs",
      description: "African utility rate schedules, TOU windows, and statutory surcharges",
    },
    {
      name: "Components",
      description: "Regional equipment catalog and component costbook",
    },
    {
      name: "Runs & Reports",
      description: "Immutable calculation records and audit reports",
    },
  ],
  paths: {
    "/api/v1/sp/simulate": {
      post: {
        tags: ["Simulation"],
        summary: "Execute deterministic energy dispatch simulation",
        description:
          "Computes hourly energy balance, battery state-of-charge, grid interaction, EV charging, and financial metrics: an illustrated 24-hour cycle, with money priced from one repeating day per calendar month.",
        operationId: "simulateEnergyDispatch",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/SimulateRequest",
              },
              example: {
                site: { countryCode: "KE", timezone: "Africa/Nairobi", currency: "KES" },
                pv: { dcKwp: 25.0 },
                inverter: { acKw: 20.0 },
                battery: { usableKwh: 40.0, maxChargeKw: 20.0, maxDischargeKw: 20.0 },
                loadKwByHour: [
                  4, 4, 3, 3, 5, 8, 14, 18, 22, 24, 25, 24,
                  22, 20, 18, 16, 15, 14, 16, 18, 14, 10, 6, 5
                ],
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Simulation successfully completed",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/SimulateResponse",
                },
              },
            },
          },
          "400": {
            description: "Invalid input parameters",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ApiError",
                },
              },
            },
          },
        },
      },
    },
    "/api/v1/sp/battery/health": {
      post: {
        tags: ["Battery Health"],
        summary: "Evaluate battery electrochemical health and degradation",
        description:
          "Runs ASTM E1049-85 Rainflow cycle counting, Arrhenius thermal acceleration modeling, and calendar/cycling separation to determine Remaining Useful Life (RUL) and 15-year capacity retention.",
        operationId: "evaluateBatteryHealth",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/BatteryHealthRequest",
              },
              example: {
                usableKwh: 50.0,
                maxChargeKw: 25.0,
                maxDischargeKw: 25.0,
                ambientTempC: 32.0,
                chemistry: "LFP",
                capexMinor: 250000000,
                socByHour: [
                  0.5, 0.45, 0.4, 0.35, 0.3, 0.25,
                  0.3, 0.45, 0.65, 0.85, 0.95, 1.0,
                  1.0, 0.95, 0.9, 0.85, 0.8, 0.75,
                  0.7, 0.65, 0.6, 0.55, 0.5, 0.5
                ],
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Battery health evaluation results",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/BatteryHealthResponse",
                },
              },
            },
          },
          "400": {
            description: "Invalid input schema",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ApiError",
                },
              },
            },
          },
        },
      },
      get: {
        tags: ["Battery Health"],
        summary: "Quick battery health calculation using default cycling",
        description: "Evaluates health score using query parameter shortcuts and canonical solar dispatch.",
        operationId: "getBatteryHealthSummary",
        parameters: [
          {
            name: "usableKwh",
            in: "query",
            description: "Usable storage capacity in kWh",
            required: false,
            schema: { type: "number", default: 50 },
          },
          {
            name: "ambientTempC",
            in: "query",
            description: "Ambient operating temperature in °C",
            required: false,
            schema: { type: "number", default: 25 },
          },
          {
            name: "chemistry",
            in: "query",
            description: "Battery cell chemistry",
            required: false,
            schema: { type: "string", enum: ["LFP", "NMC", "LeadAcid"], default: "LFP" },
          },
        ],
        responses: {
          "200": {
            description: "Battery health summary",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/BatteryHealthResponse",
                },
              },
            },
          },
        },
      },
    },
    "/api/v1/sp/tariffs": {
      get: {
        tags: ["Tariffs"],
        summary: "List approved regional utility tariffs",
        description: "Retrieves reviewed electricity tariff structures, TOU pricing windows, and statutory surcharges.",
        operationId: "getRegionalTariffs",
        parameters: [
          {
            name: "country",
            in: "query",
            description: "Two-letter ISO country code (e.g. KE, UG, TZ)",
            required: false,
            schema: { type: "string", example: "KE" },
          },
          {
            name: "slug",
            in: "query",
            description: "Specific tariff identifier slug",
            required: false,
            schema: { type: "string", example: "kplc-ci1-tou" },
          },
        ],
        responses: {
          "200": {
            description: "List of tariff profiles",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: { $ref: "#/components/schemas/TariffProfile" },
                    },
                    meta: { type: "object" },
                    requestId: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/v1/sp/components": {
      get: {
        tags: ["Components"],
        summary: "Retrieve regional equipment catalog & costbook",
        description: "Accesses vetted manufacturer specifications and regional costbook pricing for solar modules, inverters, and battery systems.",
        operationId: "getComponentCatalog",
        parameters: [
          {
            name: "category",
            in: "query",
            description: "Component type filter",
            required: false,
            schema: {
              type: "string",
              enum: ["panels", "inverters", "batteries", "cost-book"],
            },
          },
        ],
        responses: {
          "200": {
            description: "Component catalog details",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { type: "object" },
                    meta: { type: "object" },
                    requestId: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/v1/sp/water/pumping": {
      post: {
        tags: ["Water Pumping"],
        summary: "Size solar borehole pumping and storage system",
        description: "Calculates total dynamic head with Hazen-Williams friction, motor power, recommended PV kWp, tank autonomy, and Levelized Cost of Water (LCOW).",
        operationId: "sizeSolarWaterPumping",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["staticWaterLevelM", "drawdownM", "dischargeElevationM", "dailyWaterDemandM3"],
                properties: {
                  staticWaterLevelM: { type: "number", example: 45 },
                  drawdownM: { type: "number", example: 10 },
                  dischargeElevationM: { type: "number", example: 15 },
                  dailyWaterDemandM3: { type: "number", example: 30 },
                  peakSunHours: { type: "number", default: 5.5, example: 5.5 },
                  capexMinor: { type: "integer", example: 180000000 },
                  projectYears: { type: "integer", default: 20 },
                  discountRateFrac: { type: "number", default: 0.1, description: "Discount rate for the levelized cost of water" },
                  annualOmFracOfCapex: { type: "number", default: 0.02 },
                  dieselLitersPerKwh: { type: "number", default: 0.3 },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Solar pumping sizing output",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        totalDynamicHeadM: { type: "number" },
                        recommendedPvKwp: { type: "number" },
                        recommendedInverterKw: { type: "number" },
                        recommendedTankVolumeM3: { type: "number" },
                        dieselDisplacedLitersYear: { type: "number" },
                        lcowMinorPerM3: { type: "integer", nullable: true },
                      },
                    },
                    meta: { type: "object" },
                    requestId: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Session token or organization API secret",
      },
      ApiKeyAuth: {
        type: "apiKey",
        in: "header",
        name: "x-api-key",
        description: "StimaPulse programmatic API key",
      },
    },
    schemas: {
      SimulateRequest: {
        type: "object",
        properties: {
          site: {
            type: "object",
            properties: {
              countryCode: { type: "string", example: "KE" },
              currency: { type: "string", example: "KES" },
            },
          },
          pv: {
            type: "object",
            properties: {
              dcKwp: { type: "number", example: 30.0 },
            },
          },
          inverter: {
            type: "object",
            properties: {
              acKw: { type: "number", example: 25.0 },
            },
          },
          battery: {
            type: "object",
            properties: {
              usableKwh: { type: "number", example: 50.0 },
              maxChargeKw: { type: "number", example: 25.0 },
              maxDischargeKw: { type: "number", example: 25.0 },
            },
          },
          loadKwByHour: {
            type: "array",
            items: { type: "number" },
            description: "24 hourly average demand values in kW",
          },
        },
      },
      SimulateResponse: {
        type: "object",
        properties: {
          data: {
            type: "object",
            properties: {
              dispatch: {
                type: "object",
                properties: {
                  solarKwhDay: { type: "number" },
                  loadKwhDay: { type: "number" },
                  gridImportKwhDay: { type: "number" },
                  gridExportKwhDay: { type: "number" },
                  unservedKwhDay: { type: "number" },
                  renewableFrac: { type: "number", nullable: true },
                },
              },
              financial: {
                type: "object",
                properties: {
                  savingsDayMinor: { type: "number" },
                  savingsYear1Minor: { type: "number" },
                  simplePaybackYears: { type: "number", nullable: true },
                  npvMinor: { type: "number" },
                },
              },
            },
          },
          meta: { type: "object" },
          requestId: { type: "string" },
        },
      },
      BatteryHealthRequest: {
        type: "object",
        required: ["usableKwh"],
        properties: {
          usableKwh: { type: "number", minimum: 0, example: 50 },
          maxChargeKw: { type: "number", minimum: 0, example: 25 },
          maxDischargeKw: { type: "number", minimum: 0, example: 25 },
          ambientTempC: { type: "number", minimum: -30, maximum: 65, default: 25, example: 30 },
          chemistry: { type: "string", enum: ["LFP", "NMC", "LeadAcid"], default: "LFP" },
          capexMinor: { type: "integer", minimum: 0, example: 250000000 },
          socByHour: {
            type: "array",
            items: { type: "number", minimum: 0, maximum: 1 },
            description: "State-of-charge trajectory (fractions 0 to 1)",
          },
        },
      },
      BatteryHealthResponse: {
        type: "object",
        properties: {
          data: {
            type: "object",
            properties: {
              healthScore: { type: "integer", example: 88 },
              healthGrade: { type: "string", enum: ["Excellent", "Good", "Fair", "Degraded"] },
              chemistry: { type: "string", example: "LFP" },
              remainingUsefulLifeYears: { type: "number", example: 11.2 },
              recommendedReplacementYear: { type: "integer", nullable: true, example: 12 },
              retentionAtYear10: { type: "number", example: 0.825 },
              efcPerYear: { type: "number", example: 310 },
              thermalAccelerationFactor: { type: "number", example: 1.34 },
              lcosThroughputMinor: { type: "integer", nullable: true, example: 1420 },
              warrantyRiskLevel: { type: "string", enum: ["LOW", "MODERATE", "HIGH", "CRITICAL"] },
              degradationCurve: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    year: { type: "integer" },
                    retentionFrac: { type: "number" },
                    remainingKwh: { type: "number" },
                  },
                },
              },
            },
          },
          meta: { type: "object" },
          requestId: { type: "string" },
        },
      },
      TariffProfile: {
        type: "object",
        properties: {
          slug: { type: "string" },
          utility: { type: "string" },
          customerClass: { type: "string" },
          currency: { type: "string" },
          structure: {
            type: "object",
            properties: {
              energyWindows: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    startHour: { type: "integer" },
                    endHour: { type: "integer" },
                    pricePerKwhMinor: { type: "integer" },
                  },
                },
              },
            },
          },
        },
      },
      ApiError: {
        type: "object",
        properties: {
          error: {
            type: "object",
            properties: {
              code: { type: "string" },
              message: { type: "string" },
            },
          },
          requestId: { type: "string" },
        },
      },
    },
  },
} as const;
