import { CookieItem } from "../types/consent";

const KNOWN_TRACKERS: Record<string, Partial<CookieItem>> = {
  "_ga": { category: "analytics", provider: "Google Analytics", description: "Used to distinguish users and session activity." },
  "_gid": { category: "analytics", provider: "Google Analytics", description: "Used to store and update a unique value for each page visited." },
  "_gat": { category: "analytics", provider: "Google Analytics", description: "Used to throttle request rate." },
  "_fbp": { category: "marketing", provider: "Meta / Facebook", description: "Used by Facebook to deliver behavioral advertising products." },
  "_gcl_au": { category: "marketing", provider: "Google AdSense", description: "Used by Google AdSense for experimenting with advertisement efficiency." },
  "safaricharge-analytics-consent-v1": { category: "necessary", provider: "SafariCharge", description: "Stores your cookie consent preferences." },
  "neon-auth-session": { category: "necessary", provider: "Neon Auth", description: "Secures authentication state and user sessions." },
};

export class CookieScannerEngine {
  public scanInventory(): CookieItem[] {
    const items: CookieItem[] = [];

    if (typeof window === "undefined" || typeof document === "undefined") return items;

    // 1. Scan document.cookie
    const rawCookies = document.cookie.split(";");
    for (const raw of rawCookies) {
      const trimmed = raw.trim();
      if (!trimmed) continue;

      const [name, ...valParts] = trimmed.split("=");
      const known = KNOWN_TRACKERS[name] || {};

      items.push({
        id: `cookie-${name}`,
        name,
        domain: window.location.hostname,
        duration: name.startsWith("_ga") ? "2 years" : "Session",
        category: known.category || (name.includes("auth") || name.includes("session") ? "necessary" : "uncategorized"),
        description: known.description || "Discovered browser cookie.",
        type: "cookie",
        provider: known.provider || window.location.hostname,
        security: {
          secure: window.location.protocol === "https:",
          sameSite: "Lax",
        },
      });
    }

    // 2. Scan LocalStorage
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        const known = KNOWN_TRACKERS[key] || {};

        items.push({
          id: `ls-${key}`,
          name: key,
          domain: window.location.hostname,
          duration: "Persistent",
          category: known.category || (key.includes("token") || key.includes("session") ? "necessary" : "functional"),
          description: known.description || "Local storage key used for application state.",
          type: "localStorage",
          provider: known.provider || "SafariCharge Application",
        });
      }
    } catch {
      // LocalStorage access restricted
    }

    // 3. Scan dynamic script tags
    const scripts = document.querySelectorAll<HTMLScriptElement>("script[src]");
    scripts.forEach((s, idx) => {
      try {
        const url = new URL(s.src, window.location.origin);
        if (url.hostname !== window.location.hostname) {
          let cat: CookieItem["category"] = "uncategorized";
          let provider = url.hostname;

          if (url.hostname.includes("google") || url.hostname.includes("analytics")) {
            cat = "analytics";
            provider = "Google LLC";
          } else if (url.hostname.includes("facebook") || url.hostname.includes("doubleclick")) {
            cat = "marketing";
            provider = "Meta / Google Ads";
          } else if (url.hostname.includes("vercel") || url.hostname.includes("font")) {
            cat = "functional";
            provider = "Infrastructure Provider";
          }

          items.push({
            id: `script-${idx}-${url.hostname}`,
            name: url.pathname.split("/").pop() || "script.js",
            domain: url.hostname,
            duration: "N/A (External Script)",
            category: cat,
            description: `External JavaScript library loaded from ${url.hostname}`,
            type: "script",
            provider,
          });
        }
      } catch {
        // Invalid URL
      }
    });

    return items;
  }
}
