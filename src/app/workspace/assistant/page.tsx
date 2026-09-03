import { redirect } from "next/navigation";

export const metadata = { title: "Energy assistant" };

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const query = await searchParams;
  if (query.run) {
    redirect(`/workspace?run=${encodeURIComponent(query.run)}`);
  }
  redirect("/workspace?ai=true");
}
