"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TaskChooseOrganization, useOrganizationList, useUser } from "@clerk/nextjs";
import { HOME } from "@/lib/clerk-urls";
import { spaceName } from "@/lib/spaces";

/**
 * Someone is signed in with no active team. Clerk makes a first space at sign-up,
 * but not for people who sign in later without one. Quietly put them on a team:
 * one they already belong to, else one they're invited to, else a new space of
 * their own, where Clerk makes them admin. Then go to the drive.
 */
export function SetUpSpace() {
  const router = useRouter();
  const { user } = useUser();
  const { isLoaded, userMemberships, userInvitations, createOrganization, setActive } = useOrganizationList({
    userMemberships: true,
    userInvitations: { status: "pending" },
  });
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isLoaded || !user || userMemberships.isLoading || userInvitations.isLoading || started.current) return;
    started.current = true;
    (async () => {
      const member = userMemberships.data?.[0]?.organization.id;
      const invite = userInvitations.data?.[0];
      const orgId =
        member ??
        (invite && (await invite.accept()).publicOrganizationData.id) ??
        (await createOrganization({ name: spaceName(user.firstName) })).id;
      await setActive({ organization: orgId });
      router.replace(HOME);
    })().catch((err) => {
      console.error("Couldn't set up a space", err);
      setFailed(true);
    });
  }, [isLoaded, user, userMemberships, userInvitations, createOrganization, setActive, router]);

  // If that fails, fall back to Clerk's own choose-or-create step rather than a dead end.
  return failed ? <TaskChooseOrganization redirectUrlComplete={HOME} /> : null;
}
