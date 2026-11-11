"use client";

import { useSyncExternalStore } from "react";
import type { PreviewAssistantContext } from "./preview-context";

/**
 * The design currently on screen, shared with the assistant drawer.
 *
 * The drawer lives in the workspace layout and the Design studio lives in a
 * page, so they cannot pass props to each other. The Studio publishes its
 * latest calculated design here and clears it when it leaves the screen.
 */
let current: PreviewAssistantContext | null = null;
const listeners = new Set<() => void>();

export function publishAssistantPreview(next: PreviewAssistantContext | null): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

export function subscribeAssistantPreview(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const currentAssistantPreview = () => current;
const readOnServer = () => null;

/** The live design, or null when no design is on screen. */
export function useAssistantPreview(): PreviewAssistantContext | null {
  return useSyncExternalStore(subscribeAssistantPreview, currentAssistantPreview, readOnServer);
}
