import { PageSkeleton } from "@/features/workspace/components/page-skeleton";

export default function WorkspaceLoading() {
  return <PageSkeleton label="Loading your workspace" stats={3} cards={2} />;
}
