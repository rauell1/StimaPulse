"use client";

import { WorkspaceError } from "@/features/workspace/components/workspace-error";

export default function WaterError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkspaceError error={error} retry={retry} area="Water and pumping" title="Water and pumping could not be loaded." />;
}
