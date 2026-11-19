"use client";

import { WorkspaceError } from "@/features/workspace/components/workspace-error";

export default function DecisionsError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkspaceError error={error} retry={retry} area="Project costs and tools" title="Project costs and tools could not be loaded." />;
}
