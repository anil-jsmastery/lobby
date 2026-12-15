import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { SIGN_IN, WELCOME } from "@/lib/clerk-urls";
import { loadTeam } from "@/lib/team-data";
import { planFor } from "@/lib/plans";
import { TeamProvider } from "@/lib/store";
import { IssueDialog } from "./issue-dialog";
import { LiveRefresh } from "./live-refresh";
import { NewFolderDialog } from "./new-folder-dialog";
import { PassDialog } from "./pass-dialog";
import { VoidDialog } from "./void-dialog";

/**
 * A signed-in screen with its team's data, read from the database on each
 * request. The first visit makes the team, with a General folder.
 */
export function TeamScreen({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <WithTeam>{children}</WithTeam>
    </Suspense>
  );
}

async function WithTeam({ children }: { children: ReactNode }) {
  await connection();
  // The proxy already redirects, but that's navigation, not protection.
  const { userId, orgId, has } = await auth({ treatPendingAsSignedOut: false });
  if (!userId) redirect(SIGN_IN);
  if (!orgId) redirect(WELCOME);
  // eslint-disable-next-line react-hooks/purity -- read once per request, after connection()
  const now = Date.now();
  const data = await loadTeam(orgId, now, planFor(has).id);
  return (
    <TeamProvider now={now} data={data}>
      {children}
      <IssueDialog />
      <PassDialog />
      <VoidDialog />
      <NewFolderDialog />
      <LiveRefresh />
    </TeamProvider>
  );
}
