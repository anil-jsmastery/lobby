import type { Metadata } from "next";
import { TeamScreen } from "@/components/team-screen";
import { Logbook } from "@/components/logbook";

export const metadata: Metadata = { title: "Logbook" };

export default function Page() {
  return (
    <TeamScreen>
      <Logbook />
    </TeamScreen>
  );
}
