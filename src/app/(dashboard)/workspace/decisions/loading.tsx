import { PageSkeleton } from "@/features/workspace/components/page-skeleton";

export default function DecisionsLoading() {
  return <PageSkeleton label="Loading project costs and tools" stepper tabs={5} />;
}
