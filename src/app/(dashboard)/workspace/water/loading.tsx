import { PageSkeleton } from "@/features/workspace/components/page-skeleton";

export default function WaterLoading() {
  return <PageSkeleton label="Loading water and pumping" cards={2} />;
}
