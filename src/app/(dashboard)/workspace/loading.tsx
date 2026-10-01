import { SkeletonCards } from "@/features/workspace/components/page-skeleton";

export default function WorkspaceLoading() {
  return (
    <main className="ws-loading">
      <div className="ws-header" aria-hidden="true">
        <div className="ws-skeleton-block ws-skeleton-title" />
      </div>
      <SkeletonCards label="Loading your workspace" />
    </main>
  );
}
