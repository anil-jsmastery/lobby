import { Brand } from "@/components/brand";

/** Clerk's sign-in, sign-up and create-team pages, framed like the landing page. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="l-top"><Brand /></div>
      <main className="auth">{children}</main>
    </>
  );
}
