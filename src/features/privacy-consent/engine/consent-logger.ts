import { ConsentCategories, ConsentLogRecord, ConsentRegion, SupportedLanguage } from "../types/consent";
import { categoriesToGCMv2 } from "./google-consent-v2";
import { generateTCString } from "./iab-tcf";

const LOG_STORAGE_KEY = "safaricharge-consent-audit-logs-v1";

export class ConsentLoggerEngine {
  public static logConsent(
    categories: ConsentCategories,
    region: ConsentRegion,
    language: SupportedLanguage,
    ccpaOptOut: boolean
  ): ConsentLogRecord {
    const record: ConsentLogRecord = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `log-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      timestamp: new Date().toISOString(),
      anonymizedIp: "192.168.x.x (Anonymized)",
      region,
      categories: { ...categories },
      language,
      gcmV2State: categoriesToGCMv2(categories),
      tcf23TcString: generateTCString(categories),
      ccpaOptOut,
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "Server",
    };

    if (typeof window !== "undefined") {
      try {
        const existing = ConsentLoggerEngine.getLogs();
        existing.unshift(record);
        // Keep up to 200 most recent records locally
        const trimmed = existing.slice(0, 200);
        localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(trimmed));
      } catch {
        // LocalStorage fallback
      }
    }

    return record;
  }

  public static getLogs(): ConsentLogRecord[] {
    if (typeof window === "undefined") return [];

    try {
      const raw = localStorage.getItem(LOG_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Parse error
    }

    return [
      {
        id: "demo-log-001",
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        anonymizedIp: "197.232.x.x (Anonymized)",
        region: "EU",
        categories: { necessary: true, functional: true, analytics: true, marketing: false, uncategorized: false },
        language: "en",
        gcmV2State: { ad_storage: "denied", analytics_storage: "granted", ad_user_data: "denied", ad_personalization: "denied", functionality_storage: "granted", personalization_storage: "granted", security_storage: "granted" },
        tcf23TcString: "CPx1a2b3c.B1110_A_EN",
        ccpaOptOut: false,
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      },
      {
        id: "demo-log-002",
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        anonymizedIp: "104.28.x.x (Anonymized)",
        region: "US-CA",
        categories: { necessary: true, functional: true, analytics: false, marketing: false, uncategorized: false },
        language: "en",
        gcmV2State: { ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", functionality_storage: "granted", personalization_storage: "granted", security_storage: "granted" },
        tcf23TcString: "CPx1a2b3d.B1100_A_EN",
        ccpaOptOut: true,
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      },
    ];
  }

  public static exportToJSON(logs: ConsentLogRecord[] = ConsentLoggerEngine.getLogs()): string {
    return JSON.stringify(logs, null, 2);
  }

  public static exportToCSV(logs: ConsentLogRecord[] = ConsentLoggerEngine.getLogs()): string {
    const headers = [
      "Consent ID",
      "Timestamp",
      "Region",
      "Language",
      "Necessary",
      "Functional",
      "Analytics",
      "Marketing",
      "CCPA Opt-Out",
      "TCF 2.3 String",
      "GCM v2 Analytics",
      "GCM v2 Ads",
    ];

    const rows = logs.map((l) => [
      l.id,
      l.timestamp,
      l.region,
      l.language,
      l.categories.necessary ? "TRUE" : "FALSE",
      l.categories.functional ? "TRUE" : "FALSE",
      l.categories.analytics ? "TRUE" : "FALSE",
      l.categories.marketing ? "TRUE" : "FALSE",
      l.ccpaOptOut ? "TRUE" : "FALSE",
      l.tcf23TcString,
      l.gcmV2State.analytics_storage,
      l.gcmV2State.ad_storage,
    ]);

    return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  }

  public static getAnalyticsSummary(logs: ConsentLogRecord[] = ConsentLoggerEngine.getLogs()) {
    const total = logs.length;
    if (total === 0) {
      return { total: 0, optInRate: 0, optOutRate: 0, regionalBreakdown: {}, categoryRates: {} };
    }

    let optInCount = 0;
    let optOutCount = 0;

    const regionalBreakdown: Record<string, number> = {};
    const categoryCounts = { functional: 0, analytics: 0, marketing: 0 };

    for (const log of logs) {
      if (log.categories.analytics && log.categories.marketing) {
        optInCount++;
      } else if (!log.categories.analytics && !log.categories.marketing) {
        optOutCount++;
      }

      regionalBreakdown[log.region] = (regionalBreakdown[log.region] || 0) + 1;

      if (log.categories.functional) categoryCounts.functional++;
      if (log.categories.analytics) categoryCounts.analytics++;
      if (log.categories.marketing) categoryCounts.marketing++;
    }

    return {
      total,
      optInRate: Math.round((optInCount / total) * 100),
      optOutRate: Math.round((optOutCount / total) * 100),
      regionalBreakdown,
      categoryRates: {
        functional: Math.round((categoryCounts.functional / total) * 100),
        analytics: Math.round((categoryCounts.analytics / total) * 100),
        marketing: Math.round((categoryCounts.marketing / total) * 100),
      },
    };
  }
}
