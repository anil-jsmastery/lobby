import type { Metadata } from "next";
import { Seeded } from "@/components/seeded";
import { FrontDesk } from "@/components/front-desk";

export const metadata: Metadata = { title: "Front desk" };

export default function Page() {
  return (
    <Seeded>
      <FrontDesk />
    </Seeded>
  );
}
