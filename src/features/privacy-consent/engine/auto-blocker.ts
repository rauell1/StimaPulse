import { ConsentCategories } from "../types/consent";

const ESSENTIAL_COOKIE_PATTERNS = [
  "StimaPulse-", "neon-", "__Host-", "__Secure-", "session", "csrf", "auth"
];

export class AutoBlockerEngine {
  private observer: MutationObserver | null = null;
  private currentConsent: ConsentCategories;

  constructor(initialConsent: ConsentCategories) {
    this.currentConsent = initialConsent;
  }

  public updateConsent(consent: ConsentCategories): void {
    this.currentConsent = consent;
    this.processExistingScripts();
    this.purgeUnconsentedCookies();
  }

  public init(): void {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    this.processExistingScripts();

    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === "SCRIPT") {
            this.evaluateScriptTag(node as HTMLScriptElement);
          }
        });
      }
    });

    this.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    this.purgeUnconsentedCookies();
  }

  private evaluateScriptTag(script: HTMLScriptElement): void {
    const category = script.getAttribute("data-consent-category") as keyof ConsentCategories | null;
    if (!category) return;

    if (category === "necessary") return;

    if (!this.currentConsent[category]) {
      if(script.src) script.setAttribute("data-src",script.src);
      script.type = "text/plain";
      script.removeAttribute("src");
    } else if (script.type === "text/plain" && script.getAttribute("data-src")) {
      script.type = "text/javascript";
      script.src = script.getAttribute("data-src")!;
    }
  }

  private processExistingScripts(): void {
    if (typeof document === "undefined") return;

    const scripts = document.querySelectorAll<HTMLScriptElement>("script[data-consent-category]");
    scripts.forEach((script) => this.evaluateScriptTag(script));
  }

  public purgeUnconsentedCookies(): void {
    if (typeof document === "undefined") return;

    const cookies = document.cookie.split(";");
    for (const cookie of cookies) {
      const eqPos = cookie.indexOf("=");
      const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
      if (!name) continue;

      const isEssential = ESSENTIAL_COOKIE_PATTERNS.some(pattern => name.includes(pattern));
      if (isEssential) continue;

      // Check category permissions
      let isAllowed = true;
      if (name.includes("_ga") || name.includes("_gid") || name.includes("_cl")) {
        isAllowed = this.currentConsent.analytics;
      } else if (name.includes("_fbp") || name.includes("_gcl") || name.includes("meta")) {
        isAllowed = this.currentConsent.marketing;
      } else if (name.includes("pref") || name.includes("lang")) {
        isAllowed = this.currentConsent.functional;
      }

      if (!isAllowed) {
        this.deleteCookie(name);
      }
    }
  }

  private deleteCookie(name: string): void {
    // Analytics cookies may live on a parent domain (gtag.js uses cookie_domain "auto"),
    // so try every suffix; browsers ignore deletes aimed at a public suffix.
    const labels = window.location.hostname.split(".");
    const domains = labels.slice(0, -1).flatMap((_, index) => {
      const domain = labels.slice(index).join(".");
      return [domain, `.${domain}`];
    });
    const paths = ["/", "/workspace"];

    domains.forEach((domain) => {
      paths.forEach((path) => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}; domain=${domain}`;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}`;
      });
    });
  }

  public destroy(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}
