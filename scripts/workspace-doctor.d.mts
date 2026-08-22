export type WorkspaceCheck = {
  level: "pass" | "warn" | "fail";
  label: string;
  detail?: string;
};

export function inspectWorkspace(options?: {
  nodeVersion?: string;
  environment?: Record<string, string | undefined>;
  git?: (args: string[]) => string;
}): WorkspaceCheck[];

export function summarizeChecks(checks: WorkspaceCheck[]): {
  failures: number;
  warnings: number;
};
