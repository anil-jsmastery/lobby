/**
 * Who on a team may issue and void passes. Clerk holds the roles; this is the
 * only place that names the one that can. Every other member can look.
 * Used by the browser (lib/team-roles.ts) and by server actions (lib/actions.ts).
 */
export const PASS_ADMIN = { role: "org:admin" } as const;
