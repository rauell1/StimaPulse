"use client";

import { WorkspaceError } from "@/features/workspace/components/workspace-error";

export default function DecisionsError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkspaceError error={error} retry={retry} area="Quotes and costs" title="Quotes and costs could not be loaded." />;
}
