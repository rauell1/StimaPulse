import { describe, expect, it, vi } from "vitest";
import { formatWhatsAppMessage } from "./share-proposal";

describe("share-proposal", () => {
  describe("formatWhatsAppMessage", () => {
    it("formats a solar proposal summary with key financial figures and system chips", () => {
      const message = formatWhatsAppMessage({
        title: "Kakamega Poultry Farm",
        figures: [
          { label: "Upfront cost", value: "KES 1,200,000" },
          { label: "First-year saving", value: "KES 340,000" },
          { label: "Payback", value: "3.5 years" },
        ],
        chips: ["15.0 kW of solar", "20.0 kWh battery"],
        url: "https://stimapulse.com/workspace/projects/1/proposal/2",
      });

      expect(message).toContain("*Solar Proposal: Kakamega Poultry Farm*");
      expect(message).toContain("• Upfront cost: KES 1,200,000");
      expect(message).toContain("• First-year saving: KES 340,000");
      expect(message).toContain("• Payback: 3.5 years");
      expect(message).toContain("• System: 15.0 kW of solar | 20.0 kWh battery");
      expect(message).toContain("https://stimapulse.com/workspace/projects/1/proposal/2");
    });

    it("formats custom text such as video proposal announcements", () => {
      const message = formatWhatsAppMessage({
        title: "Proposal Video",
        customText: "Watch our 45-second solar proposal video:",
        url: "https://stimapulse.com/api/runs/1/videos/vertical",
      });

      expect(message).toBe(
        "Watch our 45-second solar proposal video:\n\nhttps://stimapulse.com/api/runs/1/videos/vertical",
      );
    });

    it("handles missing optional figures or url gracefully", () => {
      const message = formatWhatsAppMessage({
        title: "Quick Proposal",
      });

      expect(message).toBe("*Solar Proposal: Quick Proposal*");
    });
  });
});
