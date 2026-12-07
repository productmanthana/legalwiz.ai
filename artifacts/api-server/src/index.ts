import app from "./app";
import { logger } from "./lib/logger";
import { seedDemoAccounts, seedLegalLibrary } from "./lib/demo";
import { seedSuperAdmins } from "./lib/superAdmin";
import { runDueWatches } from "./lib/legalWatch";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  // Make sure the starter legal library exists; only missing entries are added.
  seedLegalLibrary().catch((e) => logger.error({ err: e }, "Seeding legal library failed"));

  // Ready-to-use demo logins (lawyer + Lokayukta client) with a labelled demo case.
  seedDemoAccounts().catch((e) => logger.error({ err: e }, "Seeding demo accounts failed"));

  // The two platform super admins (legal-search spend, billing, full audit history).
  seedSuperAdmins().catch((e) => logger.error({ err: e }, "Seeding super admins failed"));

  // Case-watch alerts: one automatic Indian Kanoon search a day per enabled watch.
  // The 23-hour guard means a restart never repeats a paid search.
  const runWatches = () => runDueWatches().catch((e) => logger.error({ err: e }, "Case watch run failed"));
  setTimeout(runWatches, 60_000).unref();
  setInterval(runWatches, 60 * 60 * 1000).unref();
});
