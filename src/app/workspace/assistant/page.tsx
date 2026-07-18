import { AssistantChat } from "@/features/assistant/assistant-chat";

export const metadata = { title: "Energy assistant | SafariCharge V2" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const query = await searchParams;
  return <main className="workspace-content assistant-page"><header><p className="eyebrow"><span /> Assistant</p><h1>Understand the system, not just the numbers.</h1><p>Grounded explanations for solar, storage, electric mobility and saved SafariCharge calculations.</p></header><AssistantChat runId={query.run} /></main>;
}
