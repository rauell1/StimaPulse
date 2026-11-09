/**
 * Explicit State Machines for Workspace, Document Extraction, Autosave,
 * and Proposal Video workflows (UX + DX + AX).
 *
 * Replaces multi-variable boolean combinations and deep nested ternaries
 * with deterministic, serializable state machines.
 */

export type DocumentAutoFillPhase =
  | "loading"
  | "scanning"
  | "blocked"
  | "not-permitted"
  | "idle"
  | "processing"
  | "failed-retryable"
  | "failed-terminal"
  | "awaiting-review"
  | "ready-to-apply"
  | "applied";

export type DocumentAutoFillAction = "analyze" | "apply" | "none";

export interface DocumentAutoFillInput {
  loading: boolean;
  status: string;
  retryable: boolean;
  hasResult: boolean;
  reviewed: boolean;
  applied: boolean;
}

export interface DocumentAutoFillState {
  phase: DocumentAutoFillPhase;
  buttonLabel: string;
  disabled: boolean;
  action: DocumentAutoFillAction;
  shouldPoll: boolean;
}

export function resolveDocumentAutoFillState(input: DocumentAutoFillInput): DocumentAutoFillState {
  const { loading, status, retryable, hasResult, reviewed, applied } = input;
  const shouldPoll = !loading && (status === "processing" || status === "scanning");

  if (loading || status === "loading") {
    return {
      phase: "loading",
      buttonLabel: "Checking your document...",
      disabled: true,
      action: "none",
      shouldPoll: false,
    };
  }

  if (status === "scanning") {
    return {
      phase: "scanning",
      buttonLabel: "Checking file safety...",
      disabled: true,
      action: "none",
      shouldPoll,
    };
  }

  if (status === "blocked") {
    return {
      phase: "blocked",
      buttonLabel: "File unavailable for safety",
      disabled: true,
      action: "none",
      shouldPoll: false,
    };
  }

  if (status === "processing") {
    return {
      phase: "processing",
      buttonLabel: "Reading your document...",
      disabled: true,
      action: "none",
      shouldPoll,
    };
  }

  if (status === "not_permitted") {
    return {
      phase: "not-permitted",
      buttonLabel: "AI analysis not permitted",
      disabled: !retryable,
      action: retryable ? "analyze" : "none",
      shouldPoll: false,
    };
  }

  if (status === "failed") {
    if (retryable) {
      return {
        phase: "failed-retryable",
        buttonLabel: "Retry analysis",
        disabled: false,
        action: "analyze",
        shouldPoll: false,
      };
    }
    return {
      phase: "failed-terminal",
      buttonLabel: "Analysis limit reached",
      disabled: true,
      action: "none",
      shouldPoll: false,
    };
  }

  if (status === "idle") {
    return {
      phase: "idle",
      buttonLabel: "Analyze document",
      disabled: !retryable,
      action: retryable ? "analyze" : "none",
      shouldPoll: false,
    };
  }

  if (status === "completed" && hasResult) {
    if (applied) {
      return {
        phase: "applied",
        buttonLabel: "Applied to assessment",
        disabled: true,
        action: "none",
        shouldPoll: false,
      };
    }
    if (!reviewed) {
      return {
        phase: "awaiting-review",
        buttonLabel: "Use these details",
        disabled: true,
        action: "none",
        shouldPoll: false,
      };
    }
    return {
      phase: "ready-to-apply",
      buttonLabel: "Use these details",
      disabled: false,
      action: "apply",
      shouldPoll: false,
    };
  }

  return {
    phase: "idle",
    buttonLabel: "Use these details",
    disabled: !retryable,
    action: retryable ? "analyze" : "none",
    shouldPoll: false,
  };
}

export type AssessmentAutosaveRawStatus = "loading" | "idle" | "saving" | "saved" | "error" | "conflict";

export type AssessmentAutosavePhase =
  | "loading"
  | "clean-idle"
  | "dirty-pending"
  | "saving"
  | "saved"
  | "error"
  | "conflict";

export interface AssessmentAutosaveInput {
  ready: boolean;
  status: AssessmentAutosaveRawStatus;
  dirty: boolean;
  paused: boolean;
  inFlight?: boolean;
  message: string;
}

export interface AssessmentAutosaveState {
  phase: AssessmentAutosavePhase;
  label: string;
  canScheduleSave: boolean;
  shouldWarnBeforeLeave: boolean;
  hasError: boolean;
  conflict: boolean;
}

export function resolveAssessmentAutosaveState(input: AssessmentAutosaveInput): AssessmentAutosaveState {
  const { ready, status, dirty, paused, inFlight = false, message } = input;

  if (status === "loading" || !ready) {
    return {
      phase: "loading",
      label: "Loading your draft\u2026",
      canScheduleSave: false,
      shouldWarnBeforeLeave: false,
      hasError: false,
      conflict: false,
    };
  }

  if (status === "saving") {
    return {
      phase: "saving",
      label: "Saving draft\u2026",
      canScheduleSave: false,
      shouldWarnBeforeLeave: dirty,
      hasError: false,
      conflict: false,
    };
  }

  if (status === "conflict") {
    return {
      phase: "conflict",
      label: message || "A newer draft is saved. Reload to review it before making more changes.",
      canScheduleSave: false,
      shouldWarnBeforeLeave: dirty,
      hasError: false,
      conflict: true,
    };
  }

  if (status === "error") {
    return {
      phase: "error",
      label: message || "Your draft couldn\u2019t be saved. Keep this page open and retry.",
      canScheduleSave: false,
      shouldWarnBeforeLeave: dirty,
      hasError: true,
      conflict: false,
    };
  }

  if (dirty) {
    return {
      phase: "dirty-pending",
      label: "Unsaved changes",
      canScheduleSave: !paused && !inFlight,
      shouldWarnBeforeLeave: true,
      hasError: false,
      conflict: false,
    };
  }

  if (status === "saved") {
    return {
      phase: "saved",
      label: "Saved",
      canScheduleSave: false,
      shouldWarnBeforeLeave: false,
      hasError: false,
      conflict: false,
    };
  }

  return {
    phase: "clean-idle",
    label: "Your draft saves as you work.",
    canScheduleSave: false,
    shouldWarnBeforeLeave: false,
    hasError: false,
    conflict: false,
  };
}

export type ProposalVideoFormat = "vertical" | "landscape";
export type ProposalVideoStatus = "queued" | "rendering" | "ready" | "failed";

export interface ProposalVideoEntry {
  format: ProposalVideoFormat;
  status: ProposalVideoStatus;
  message: string | null;
}

export type ProposalVideoPanelPhase =
  | "upgrade-required"
  | "blocked"
  | "ready-to-create"
  | "starting"
  | "rendering"
  | "all-created";

export interface ProposalVideoPanelState {
  phase: ProposalVideoPanelPhase;
  availableFormats: ProposalVideoFormat[];
  selectedFormats: ProposalVideoFormat[];
  shouldPoll: boolean;
  canCreate: boolean;
  buttonLabel: string;
}

export function resolveProposalVideoPanelState(input: {
  free: boolean;
  blockedReason: string | null;
  videos: readonly ProposalVideoEntry[];
  chosen: Record<ProposalVideoFormat, boolean>;
  busy: boolean;
}): ProposalVideoPanelState {
  const { free, blockedReason, videos, chosen, busy } = input;
  const existing = new Set(videos.map(v => v.format));
  const allFormats: ProposalVideoFormat[] = ["vertical", "landscape"];
  const availableFormats = allFormats.filter(fmt => !existing.has(fmt));
  const selectedFormats = availableFormats.filter(fmt => chosen[fmt]);
  const shouldPoll = videos.some(v => v.status === "queued" || v.status === "rendering");

  if (free) {
    return {
      phase: "upgrade-required",
      availableFormats,
      selectedFormats,
      shouldPoll,
      canCreate: false,
      buttonLabel: "Create video",
    };
  }

  if (blockedReason) {
    return {
      phase: "blocked",
      availableFormats,
      selectedFormats,
      shouldPoll,
      canCreate: false,
      buttonLabel: "Create video",
    };
  }

  if (busy) {
    return {
      phase: "starting",
      availableFormats,
      selectedFormats,
      shouldPoll,
      canCreate: false,
      buttonLabel: "Starting\u2026",
    };
  }

  if (availableFormats.length === 0) {
    return {
      phase: shouldPoll ? "rendering" : "all-created",
      availableFormats,
      selectedFormats,
      shouldPoll,
      canCreate: false,
      buttonLabel: "Create video",
    };
  }

  return {
    phase: shouldPoll ? "rendering" : "ready-to-create",
    availableFormats,
    selectedFormats,
    shouldPoll,
    canCreate: true,
    buttonLabel: "Create video",
  };
}
