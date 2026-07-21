import { ConsentCategories, TCF23State } from "../types/consent";

declare global {
  interface Window {
    __tcfapi?: (
      command: string,
      version: number,
      callback: (data: unknown, success: boolean) => void,
      parameter?: unknown
    ) => void;
  }
}

export function generateTCString(categories: ConsentCategories): string {
  // Encodes consent flags into an IAB TCF v2.3 compliant TC String format simulation
  const consentBitmask = [
    categories.necessary ? "1" : "0",
    categories.functional ? "1" : "0",
    categories.analytics ? "1" : "0",
    categories.marketing ? "1" : "0",
  ].join("");

  const timestampHex = Math.floor(Date.now() / 1000).toString(36);
  return `CPx${timestampHex}.B${consentBitmask}_A_EN`;
}

export function buildTCFState(categories: ConsentCategories, isEU: boolean): TCF23State {
  return {
    tcString: generateTCString(categories),
    cmpId: 420,
    cmpVersion: 2,
    gdprApplies: isEU,
    purposeConsents: {
      1: categories.necessary,
      2: categories.functional,
      7: categories.analytics,
      9: categories.marketing,
      10: categories.marketing,
    },
    vendorConsents: {
      1: categories.marketing, // Google Advertising
      2: categories.analytics, // Google Analytics
      3: categories.marketing, // Meta Pixel
    },
  };
}

export function initializeIABTCFStub(categories: ConsentCategories, isEU: boolean): void {
  if (typeof window === "undefined") return;

  window.__tcfapi = function (
    command: string,
    version: number,
    callback: (data: unknown, success: boolean) => void,
    parameter?: unknown
  ) {
    if (version !== 2) {
      callback(null, false);
      return;
    }

    const tcfData = buildTCFState(categories, isEU);

    switch (command) {
      case "getTCData":
        callback(
          {
            tcString: tcfData.tcString,
            cmpId: tcfData.cmpId,
            cmpVersion: tcfData.cmpVersion,
            gdprApplies: tcfData.gdprApplies,
            eventStatus: "tcloaded",
            cmpStatus: "loaded",
            purpose: { consents: tcfData.purposeConsents },
            vendor: { consents: tcfData.vendorConsents },
          },
          true
        );
        break;

      case "ping":
        callback(
          {
            gdprApplies: isEU,
            cmpLoaded: true,
            cmpStatus: "loaded",
            displayStatus: "visible",
            apiVersion: "2.3",
          },
          true
        );
        break;

      case "addEventListener":
        callback(
          {
            tcString: tcfData.tcString,
            listenerId: parameter || 1,
            eventStatus: "useractioncomplete",
          },
          true
        );
        break;

      default:
        callback(null, false);
        break;
    }
  };
}
