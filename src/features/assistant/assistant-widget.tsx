"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AssistantChat } from "./assistant-chat";

export function AssistantWidget() {
  const searchParams = useSearchParams();
  const runId = searchParams.get("run") ?? undefined;
  const autoOpen = Boolean(runId || searchParams.get("ai") === "true");
  const [userToggled, setUserToggled] = useState<boolean | null>(null);

  const isOpen = userToggled ?? autoOpen;

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        type="button"
        className="no-print"
        onClick={() => setUserToggled(!isOpen)}
        aria-expanded={isOpen}
        aria-label="Toggle SafariCharge AI Assistant"
        style={{
          position: "fixed",
          bottom: "24px",
          right: "24px",
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "12px 20px",
          borderRadius: "999px",
          background: "var(--ink, #0f271d)",
          color: "#fff",
          border: "1px solid rgba(255,255,255,0.15)",
          boxShadow: "0 12px 36px rgba(0,0,0,0.22)",
          fontFamily: "var(--font-body)",
          fontSize: "13px",
          fontWeight: 700,
          cursor: "pointer",
          transition: "transform 0.2s ease, box-shadow 0.2s ease",
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
        <span>{isOpen ? "Close Assistant" : "SafariCharge AI"}</span>
      </button>

      {/* Floating Popup Drawer / Modal */}
      {isOpen && (
        <div
          role="dialog"
          className="no-print"
          aria-label="SafariCharge AI Assistant"
          style={{
            position: "fixed",
            bottom: "84px",
            right: "24px",
            width: "min(420px, calc(100vw - 32px))",
            height: "min(620px, calc(100vh - 110px))",
            zIndex: 10000,
            display: "flex",
            flexDirection: "column",
            background: "#ffffff",
            border: "1px solid var(--line, #e2e8f0)",
            borderRadius: "16px",
            boxShadow: "0 24px 64px rgba(0, 0, 0, 0.22)",
            overflow: "hidden",
            animation: "assistant-popup-fade 0.2s ease-out",
          }}
        >
          {/* Header */}
          <header
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 18px",
              background: "var(--ink, #0f271d)",
              color: "#ffffff",
              borderBottom: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  display: "inline-block",
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: "#a8bf2a",
                }}
              />
              <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#ffffff" }}>
                SafariCharge AI
              </h3>
              <small style={{ opacity: 0.7, fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Assistant
              </small>
            </div>
            <button
              type="button"
              onClick={() => setUserToggled(false)}
              aria-label="Close assistant panel"
              style={{
                background: "transparent",
                border: 0,
                color: "#ffffff",
                fontSize: "18px",
                cursor: "pointer",
                padding: "2px 8px",
                lineHeight: 1,
                opacity: 0.8,
              }}
            >
              ✕
            </button>
          </header>

          {/* Assistant Chat Body */}
          <div style={{ flex: 1, overflowY: "auto", padding: "16px" }}>
            <AssistantChat
              runId={runId}
              compact
              suggestions={[
                "Why is battery discharging at 19:00?",
                "How is LCOE calculated?",
                "What cable size is recommended?",
              ]}
            />
          </div>
        </div>
      )}
    </>
  );
}
