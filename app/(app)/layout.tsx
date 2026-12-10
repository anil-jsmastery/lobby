import { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { Header } from "@/components/header";
import { SIGN_IN, WELCOME } from "@/lib/clerk-urls";
import { IssueDialog } from "@/components/issue-dialog";
import { PassDialog } from "@/components/pass-dialog";
import { Toast } from "@/components/toast";

/**
 * The proxy already redirects, but that's navigation, not protection:
 * every page here checks again for a signed-in person on a team.
 */
async function TeamOnly({ children }: { children: React.ReactNode }) {
  const { userId, orgId } = await auth({ treatPendingAsSignedOut: false });
  if (!userId) redirect(SIGN_IN);
  if (!orgId) redirect(WELCOME);
  return children;
}

/** The signed-in app: header, screens, dialogs. The landing page at / has its own top bar. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="page">
        <Suspense>
          <TeamOnly>{children}</TeamOnly>
        </Suspense>
      </main>
      <IssueDialog />
      <PassDialog />
      <Toast />
    </>
  );
}
