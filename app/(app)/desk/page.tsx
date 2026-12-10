import type { Metadata } from "next";
import { TeamScreen } from "@/components/team-screen";
import { FrontDesk } from "@/components/front-desk";

export const metadata: Metadata = { title: "Front desk" };

export default function Page() {
  return (
    <TeamScreen>
      <FrontDesk />
    </TeamScreen>
  );
}
