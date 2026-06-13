import app from "./app";
import { logger } from "./lib/logger";
import cron from "node-cron";
import { checkAndUpdatePrices } from "./lib/marketPrices";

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

  // Run daily at 6:05 AM IST (00:35 UTC) — Indian fuel prices update at 6 AM IST
  cron.schedule("35 0 * * *", async () => {
    logger.info("Running daily fuel price market check");
    try {
      const result = await checkAndUpdatePrices();
      logger.info({ changes: result.changes.length }, "Daily price check complete");
    } catch (err) {
      logger.error({ err }, "Daily price check failed");
    }
  });

  logger.info("Daily fuel price check scheduled at 6:05 AM IST");
});
