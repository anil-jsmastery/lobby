// Runs once when a server starts. On Railway, points Backblaze's event notifications at
// this deploy's public address. Locally there's no public address, so it does nothing.
export async function register() {
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  if (process.env.NEXT_RUNTIME !== "nodejs" || !domain) return;
  const { ensureBucketRule, WEBHOOK_PATH } = await import("@/lib/bucket-rule");
  const url = `https://${domain}${WEBHOOK_PATH}`;
  // Don't hold up start-up on Backblaze: the drive works without the rule.
  ensureBucketRule(url).then(
    (r) => console.log(`Backblaze event notifications: rule ${r === "set" ? "set" : "already set"} for ${url}.`),
    (error) => console.error(`Backblaze event notifications: couldn't set the rule for ${url}.`, error),
  );
}
