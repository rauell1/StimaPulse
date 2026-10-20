import { redirect } from "next/navigation";
import { WATER_PUMPING_AVAILABLE } from "@/features/workspace/systems";

/** The Water pages stay out of reach while water pumping is hidden. */
export default function WaterLayout({ children }: { children: React.ReactNode }) {
  if (!WATER_PUMPING_AVAILABLE) redirect("/workspace/projects");
  return children;
}
