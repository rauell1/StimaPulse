"use client";

import { WorkspaceError } from "@/features/workspace/components/workspace-error";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkspaceError error={error} retry={retry} area="Admin" title="This admin page could not be loaded." />;
}
