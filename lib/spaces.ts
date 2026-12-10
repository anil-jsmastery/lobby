/**
 * The name of the space Lobby makes for someone with no team.
 * Clerk makes the same one at sign-up: keep the dashboard's naming template
 * ("{{user.first_name}}'s space", fallback "My space") in step with this.
 */
export function spaceName(firstName: string | null | undefined) {
  const first = firstName?.trim();
  return first ? `${first}'s space` : "My space";
}
