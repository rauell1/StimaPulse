import { describe, expect, it } from "vitest";
import {
  resolveAssessmentAutosaveState,
  resolveDocumentAutoFillState,
  resolveProposalVideoPanelState,
} from "./state-machines";

describe("workspace state machines", () => {
  it("resolves document AI auto-fill lifecycle without post-apply ambiguity", () => {
    expect(
      resolveDocumentAutoFillState({
        loading: false,
        status: "scanning",
        retryable: true,
        hasResult: false,
        reviewed: false,
        applied: false,
      }),
    ).toMatchObject({
      phase: "scanning",
      buttonLabel: "Checking file safety...",
      disabled: true,
      shouldPoll: true,
    });

    expect(
      resolveDocumentAutoFillState({
        loading: false,
        status: "completed",
        retryable: true,
        hasResult: true,
        reviewed: false,
        applied: false,
      }),
    ).toMatchObject({
      phase: "awaiting-review",
      buttonLabel: "Use these details",
      disabled: true,
      action: "none",
    });

    expect(
      resolveDocumentAutoFillState({
        loading: false,
        status: "completed",
        retryable: true,
        hasResult: true,
        reviewed: true,
        applied: false,
      }),
    ).toMatchObject({
      phase: "ready-to-apply",
      buttonLabel: "Use these details",
      disabled: false,
      action: "apply",
    });

    expect(
      resolveDocumentAutoFillState({
        loading: false,
        status: "completed",
        retryable: true,
        hasResult: true,
        reviewed: true,
        applied: true,
      }),
    ).toMatchObject({
      phase: "applied",
      buttonLabel: "Applied to assessment",
      disabled: true,
      action: "none",
    });
  });

  it("resolves assessment autosave states including dirty-after-save transitions", () => {
    expect(
      resolveAssessmentAutosaveState({
        ready: false,
        status: "loading",
        dirty: false,
        paused: false,
        inFlight: false,
        message: "",
      }),
    ).toMatchObject({
      phase: "loading",
      canScheduleSave: false,
    });

    // When status is "saved" from a previous PUT but the user has made new edits (dirty = true),
    // the machine deterministically transitions to "dirty-pending" instead of staying "saved".
    expect(
      resolveAssessmentAutosaveState({
        ready: true,
        status: "saved",
        dirty: true,
        paused: false,
        inFlight: false,
        message: "",
      }),
    ).toMatchObject({
      phase: "dirty-pending",
      label: "Unsaved changes",
      canScheduleSave: true,
      shouldWarnBeforeLeave: true,
    });

    expect(
      resolveAssessmentAutosaveState({
        ready: true,
        status: "conflict",
        dirty: true,
        paused: false,
        inFlight: false,
        message: "A newer draft is saved.",
      }),
    ).toMatchObject({
      phase: "conflict",
      conflict: true,
      canScheduleSave: false,
    });
  });

  it("resolves proposal video panel phases and polling flags", () => {
    expect(
      resolveProposalVideoPanelState({
        free: true,
        blockedReason: null,
        videos: [],
        chosen: { vertical: true, landscape: true },
        busy: false,
      }),
    ).toMatchObject({
      phase: "upgrade-required",
      canCreate: false,
      shouldPoll: false,
    });

    expect(
      resolveProposalVideoPanelState({
        free: false,
        blockedReason: null,
        videos: [{ format: "vertical", status: "rendering", message: null }],
        chosen: { vertical: true, landscape: true },
        busy: false,
      }),
    ).toMatchObject({
      phase: "rendering",
      availableFormats: ["landscape"],
      selectedFormats: ["landscape"],
      shouldPoll: true,
      canCreate: true,
    });
  });
});
