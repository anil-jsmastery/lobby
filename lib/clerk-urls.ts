// Where Clerk's pages live in Lobby. The proxy and ClerkProvider both need these:
// the proxy's redirectToSignIn() can't see ClerkProvider's props.
// The Clerk dashboard's paths (home, sign_in, sign_up) must match them.
export const SIGN_IN = "/sign-in";
export const SIGN_UP = "/sign-up";
export const CREATE_TEAM = "/create-team";
/** Where Clerk sends someone signed in with no active team. Shows nothing; see components/set-up-space.tsx. */
export const WELCOME = "/welcome";
export const HOME = "/drive";
