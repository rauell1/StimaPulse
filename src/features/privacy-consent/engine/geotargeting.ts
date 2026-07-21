import { ConsentRegion } from "../types/consent";

const EU_TIMEZONES = [
  "Europe/", "Atlantic/Canary", "Atlantic/Faroe", "Atlantic/Madeira", "Atlantic/Reykjavik"
];

const EU_COUNTRY_CODES = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR",
  "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK",
  "SI", "ES", "SE", "GB", "IS", "LI", "NO", "CH"
];

const CA_TIMEZONES = [
  "America/Los_Angeles", "PST8PDT"
];

let simulatedRegion: ConsentRegion | null = null;

export function setSimulatedRegion(region: ConsentRegion | null): void {
  simulatedRegion = region;
  if (typeof window !== "undefined") {
    if (region) {
      localStorage.setItem("safaricharge-simulated-region", region);
    } else {
      localStorage.removeItem("safaricharge-simulated-region");
    }
  }
}

export function detectUserRegion(): ConsentRegion {
  if (typeof window !== "undefined") {
    const storedSim = localStorage.getItem("safaricharge-simulated-region") as ConsentRegion | null;
    if (storedSim && ["EU", "US-CA", "GLOBAL"].includes(storedSim)) {
      return storedSim;
    }
  }

  if (simulatedRegion) return simulatedRegion;

  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    
    if (CA_TIMEZONES.some(tz => timeZone.includes(tz))) {
      return "US-CA";
    }

    if (EU_TIMEZONES.some(tz => timeZone.startsWith(tz))) {
      return "EU";
    }

    if (typeof navigator !== "undefined") {
      const languages = navigator.languages || [navigator.language];
      for (const lang of languages) {
        const parts = lang.split("-");
        if (parts.length > 1) {
          const country = parts[1].toUpperCase();
          if (EU_COUNTRY_CODES.includes(country)) {
            return "EU";
          }
        }
      }
    }
  } catch {
    // Default fallback
  }

  return "GLOBAL";
}
