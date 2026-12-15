import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

// One pool per server process. In dev, keep it across hot reloads.
const g = globalThis as unknown as { lobbyPool?: Pool };
const pool = (g.lobbyPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }));

export const db = drizzle(pool, { schema });

/** For one-off processes like the cron job, which must close their connections to exit. */
export const closeDb = () => pool.end();
