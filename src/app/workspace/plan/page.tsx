import { getWorkspaceContext } from "@/features/workspace/queries";
import { PlanStepper } from "@/features/workspace/components/plan-stepper";

export const dynamic = "force-dynamic";

export const metadata = { title: "Plan | SafariCharge V2" };

export default async function PlanPage() {
  const context = await getWorkspaceContext();
  if (!context?.organization) return null;

  return (
    <main>
      <header className="ws-header">
        <p className="eyebrow">
          <span /> Plan
        </p>
        <h1>One guided journey to a defensible decision.</h1>
      </header>
      <PlanStepper />
    </main>
  );
}
