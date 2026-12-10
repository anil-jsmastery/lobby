import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { NowProvider } from "@/lib/store";

/**
 * Renders with the time of this request on the server, so a fresh load shows
 * the content without waiting for hydration. For the landing page's demo pass.
 */
export function Seeded({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <WithRequestTime>{children}</WithRequestTime>
    </Suspense>
  );
}

async function WithRequestTime({ children }: { children: ReactNode }) {
  await connection();
  // eslint-disable-next-line react-hooks/purity -- read once per request, after connection()
  const now = Date.now();
  return <NowProvider now={now}>{children}</NowProvider>;
}
