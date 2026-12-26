/**
 * @fileoverview Whisperly API entry point
 * @description Initializes the database on startup and serves the Hono application
 * assembled in `app.ts` (middleware, health checks, API routes, MCP server).
 */

import { app } from "./app";
import { initDatabase } from "./db";
import { getEnv } from "./lib/env-helper";

// Initialize database and start server
const port = parseInt(getEnv("PORT", "3000")!);

initDatabase()
  .then(() => {
    console.log(`Whisperly API running on http://localhost:${port}`);
  })
  .catch(err => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });

export default {
  port,
  fetch: app.fetch,
};

// Export app for testing
export { app };
