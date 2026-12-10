import type { Metadata } from "next";
import { Seeded } from "@/components/seeded";
import { Logbook } from "@/components/logbook";

export const metadata: Metadata = { title: "Logbook" };

export default function Page() {
  return (
    <Seeded>
      <Logbook />
    </Seeded>
  );
}
