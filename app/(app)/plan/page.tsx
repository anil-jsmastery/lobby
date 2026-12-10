import type { Metadata } from "next";
import { Seeded } from "@/components/seeded";
import { Plans } from "@/components/plans";

export const metadata: Metadata = { title: "Plan" };

export default function Page() {
  return (
    <Seeded>
      <Plans />
    </Seeded>
  );
}
