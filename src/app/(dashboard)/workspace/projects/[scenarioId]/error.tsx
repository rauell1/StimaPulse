"use client";

import { WorkspaceError } from "@/features/workspace/components/workspace-error";

export default function ProjectOptionError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkspaceError error={error} retry={retry} area="Project" title="This project option could not be loaded." />;
}
