import { Header } from "@/components/header";
import { IssueDialog } from "@/components/issue-dialog";
import { PassDialog } from "@/components/pass-dialog";
import { Toast } from "@/components/toast";

/** The signed-in app: header, screens, dialogs. The landing page at / has its own top bar. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="page">{children}</main>
      <IssueDialog />
      <PassDialog />
      <Toast />
    </>
  );
}
