import { PageSkeleton } from "@/features/workspace/components/page-skeleton";

export default function DecisionsLoading() {
  return <PageSkeleton label="Loading quotes and costs" stepper tabs={6} />;
}
