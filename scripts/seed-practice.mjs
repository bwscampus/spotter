// npm run db:seed-practice -- --email you@example.com [--tz America/New_York]
//
// Loads the made-up practice teams (Ashford Glen Falcons and Kettle Creek
// Comets, lib/practice/basketball.json) into the account with that email, with
// their game on Dec 11 at 7:00 PM in --tz (default: this machine's zone).
// Sign in to the app once first so the account exists. Running it again
// replaces the two teams. Uses DATABASE_URL, like the app.
//
// testrun2 only with Jed's YES (docs/DEV_NOTES.md); never production.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import pg from "pg";
import { seedPractice } from "./seedPractice.mjs";
import { sslFor } from "./ssl.mjs";

const { values } = parseArgs({ options: { email: { type: "string" }, tz: { type: "string" } } });
const email = values.email?.trim().toLowerCase();
if (!email) {
  console.error("Say whose account: npm run db:seed-practice -- --email you@example.com");
  process.exit(1);
}
const timeZone = values.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const data = JSON.parse(readFileSync(new URL("../lib/practice/basketball.json", import.meta.url), "utf8"));
const client = new pg.Client({ connectionString, ssl: sslFor(connectionString) });
await client.connect();
try {
  const { rows } = await client.query("select id from users where lower(email) = $1", [email]);
  if (rows.length === 0) {
    console.error(`No account for ${email}. Sign in to the app once, then run this again.`);
    process.exitCode = 1;
  } else {
    const result = await seedPractice(client, rows[0].id, data, { timeZone });
    console.log(`Seeded the practice teams for ${email}: Ashford Glen Falcons and Kettle Creek Comets, and their game on Dec 11 at 7:00 PM (${timeZone}).`);
    console.log(result);
  }
} finally {
  await client.end();
}
