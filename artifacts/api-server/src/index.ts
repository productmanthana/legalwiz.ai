import app from "./app";
import { logger } from "./lib/logger";
import { seedDemoAccounts, seedLegalLibrary } from "./lib/demo";
import { seedSuperAdmins } from "./lib/superAdmin";
import { ensureFirms } from "./lib/firms";
import { runDueWatches } from "./lib/legalWatch";
import { resumeInterruptedReads } from "./lib/documentIndex";
import { resumePodcastVideos } from "./lib/podcastVideo";
import { runNewsDesk } from "./lib/newsDesk";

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

  // Ready-to-use demo logins (lawyer + Lokayukta client) with a labelled demo case, the platform
  // super admin, then a firm for every account that has none.
  (async () => {
    await seedDemoAccounts().catch((e) => logger.error({ err: e }, "Seeding demo accounts failed"));
    await seedSuperAdmins().catch((e) => logger.error({ err: e }, "Seeding super admins failed"));
    await ensureFirms().catch((e) => logger.error({ err: e }, "Placing accounts in firms failed"));
  })();

  // Documents whose reading was cut off by a restart are read again.
  resumeInterruptedReads().catch((e) => logger.error({ err: e }, "Resuming interrupted document readings failed"));
  resumePodcastVideos().catch((e) => logger.error({ err: e }, "Resuming podcast videos failed"));

  // Case-watch alerts: one automatic Indian Kanoon search a day per enabled watch.
  // The 23-hour guard means a restart never repeats a paid search.
  const runWatches = () => runDueWatches().catch((e) => logger.error({ err: e }, "Case watch run failed"));
  setTimeout(runWatches, 60_000).unref();
  setInterval(runWatches, 60 * 60 * 1000).unref();

  // Janata Kanoon News: in the live app the desk writes new stories every 6 hours (capped per day).
  // In development it runs only when a super admin presses "Write new stories now".
  if (process.env.NODE_ENV === "production") {
    const runNews = () => runNewsDesk().catch((e) => logger.error({ err: e }, "News desk run failed"));
    setTimeout(runNews, 5 * 60_000).unref();
    setInterval(runNews, 6 * 60 * 60 * 1000).unref();
  }
});
