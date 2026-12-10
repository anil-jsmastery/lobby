import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateOrganization } from "@clerk/nextjs";
import { HOME } from "@/lib/clerk-urls";

export const metadata: Metadata = { title: "Create a team" };

/** Reached from Create team in the team switcher. First spaces are made by Clerk at sign-up. */
export default function CreateTeamPage() {
  return (
    <Suspense>
      <CreateOrganization afterCreateOrganizationUrl={HOME} skipInvitationScreen={false} />
    </Suspense>
  );
}
