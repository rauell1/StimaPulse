import { PageSkeleton } from "@/features/workspace/components/page-skeleton";

export default function ProjectOptionLoading() {
  return <PageSkeleton label="Loading this project option" stepper stats={3} cards={2} />;
}
