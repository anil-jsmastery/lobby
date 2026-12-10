import type { Metadata } from "next";
import { SetUpSpace } from "@/components/set-up-space";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage() {
  return <SetUpSpace />;
}
