import type { Metadata } from "next";
import { TeamScreen } from "@/components/team-screen";
import { Drive } from "@/components/drive";

export const metadata: Metadata = { title: "Drive" };

export default function Page() {
  return (
    <TeamScreen>
      <Drive />
    </TeamScreen>
  );
}
