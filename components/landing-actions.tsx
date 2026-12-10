import Link from "next/link";
import { Suspense } from "react";
import { Show } from "@clerk/nextjs";
import { ArrowRight, Users } from "lucide-react";
import { HOME, SIGN_IN, SIGN_UP } from "@/lib/clerk-urls";

/**
 * The landing page's Sign in and Create your team buttons, or Open Lobby for
 * someone already signed in. Someone signed in without a team also gets
 * Open Lobby; the app then sends them to create one.
 */
export function LandingActions({ hero = false }: { hero?: boolean }) {
  const signedOut = hero ? (
    <>
      <Link className="btn yellow" href={SIGN_UP}><Users className="ic" aria-hidden />Create your team</Link>
      <Link className="btn outline" href={SIGN_IN}>Sign in</Link>
    </>
  ) : (
    <>
      <Link className="btn ghost" href={SIGN_IN}>Sign in</Link>
      <Link className="btn yellow" href={SIGN_UP}>Create your team</Link>
    </>
  );
  return (
    <Suspense fallback={signedOut}>
      <Show when="signed-in" treatPendingAsSignedOut={false} fallback={signedOut}>
        <Link className="btn yellow" href={HOME}>Open Lobby<ArrowRight className="ic" aria-hidden /></Link>
      </Show>
    </Suspense>
  );
}
