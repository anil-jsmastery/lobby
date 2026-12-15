import type { Metadata } from "next";
import { TeamScreen } from "@/components/team-screen";
import { Plans } from "@/components/plans";

export const metadata: Metadata = { title: "Plan" };

export default function Page() {
  return (
    <TeamScreen>
      <Plans />
    </TeamScreen>
  );
}
