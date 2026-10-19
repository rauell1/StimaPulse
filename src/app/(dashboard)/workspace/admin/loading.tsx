import { PageSkeleton } from "@/features/workspace/components/page-skeleton";

export default function AdminLoading() {
  return <PageSkeleton label="Loading the admin page" stats={5} cards={2} />;
}
