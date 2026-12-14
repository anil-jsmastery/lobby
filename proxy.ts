import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { SIGN_IN, SIGN_UP, WELCOME } from "@/lib/clerk-urls";

// The landing page, sign-in, sign-up and the no-team step are open, and so is Backblaze's
// webhook, which checks its own signature. Everything else needs a team.
const isPublic = createRouteMatcher(["/", `${SIGN_IN}(.*)`, `${SIGN_UP}(.*)`, WELCOME, "/api/b2/events"]);

export default clerkMiddleware(
  async (auth, req) => {
    if (isPublic(req)) return;
    const { isAuthenticated, sessionStatus, redirectToSignIn } = await auth();
    // Signed in but no active team: Clerk marks the session pending. /welcome sorts that out.
    if (sessionStatus === "pending") return NextResponse.redirect(new URL(WELCOME, req.url));
    if (!isAuthenticated) return redirectToSignIn({ returnBackUrl: req.url });
  },
  // Without these, redirectToSignIn() sends people to Clerk's hosted page.
  { signInUrl: SIGN_IN, signUpUrl: SIGN_UP },
);

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
