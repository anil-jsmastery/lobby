// Lobby's cron job. Railway runs it every 15 minutes (service lobby-cron) with `npm run cron`.
// Marks passes that ran out of time, deletes pass keys that should be gone, and syncs the
// folders agents could write to in the last hour. Prints counts only, never secrets.
// It must exit when done, or Railway skips the next runs.
import { closeDb } from "@/lib/db";
import { syncFolder } from "@/lib/folder-sync";
import { deleteSpentKeys, expirePasses, recentlyWritableFolders } from "@/lib/pass-upkeep";

const now = new Date();
let failed = false;

// Each step runs even if an earlier one failed.
async function step(name: string, run: () => Promise<string>) {
  try {
    console.log(`${name}: ${await run()}`);
  } catch (error) {
    failed = true;
    console.error(`${name}: failed.`, error);
  }
}

await step("Expired passes", async () => `${await expirePasses(now)} marked.`);
await step("Pass keys", async () => `${await deleteSpentKeys(now)} deleted from Backblaze.`);
await step("Folder sync", async () => {
  const list = await recentlyWritableFolders(now);
  let changed = 0;
  let errors = 0;
  for (const folder of list) {
    try {
      changed += await syncFolder(folder.teamId, folder);
    } catch (error) {
      errors++;
      console.error(`Folder sync: folder ${folder.id} failed.`, error);
    }
  }
  if (errors) failed = true;
  return `${list.length} folders, ${changed} files changed${errors ? `, ${errors} failed` : ""}.`;
});

await closeDb();
process.exit(failed ? 1 : 0);
