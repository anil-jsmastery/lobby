import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { SeedProvider } from "@/lib/fake/seed-provider";

/**
 * Renders a screen with the fake data on the server, seeded with the time of
 * this request, so a fresh load shows the content without waiting for hydration.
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
  return <SeedProvider now={now}>{children}</SeedProvider>;
}
