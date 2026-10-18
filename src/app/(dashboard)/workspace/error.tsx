"use client";

import { WorkspaceError } from "@/features/workspace/components/workspace-error";

/** Catches any workspace page error below the layout, so the sidebar stays in place. */
export default function WorkspacePageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkspaceError error={error} retry={retry} area="Workspace" />;
}
