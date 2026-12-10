import type { Metadata } from "next";
import { Seeded } from "@/components/seeded";
import { Drive } from "@/components/drive";

export const metadata: Metadata = { title: "Drive" };

export default function Page() {
  return (
    <Seeded>
      <Drive />
    </Seeded>
  );
}
