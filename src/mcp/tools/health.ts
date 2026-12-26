/**
 * @fileoverview Tools for the health routes declared in `src/app.ts`.
 * Public, no authentication.
 */

import type { ToolSpec } from "@sudobility/mcp_service";

const HEALTH_RESULT =
  "Returns { status: 'healthy' | 'unhealthy', version, detail } where detail holds " +
  "database (status, latencyMs, error), translation_service, email_service and rate_limiting " +
  "(configured or not) and the process uptime in seconds. The HTTP status is 200 even when " +
  "unhealthy, so read `status`.";

export const healthTools: ToolSpec[] = [
  {
    name: "get_api_info",
    description:
      "Get the Whisperly API root payload (GET /), which mirrors the health check. " +
      HEALTH_RESULT +
      " Useful for confirming which deployment this MCP server belongs to. No authentication required.",
    route: "GET /",
  },
  {
    name: "check_api_health",
    description:
      "Check that the Whisperly API is up and can reach its database (GET /health). " +
      HEALTH_RESULT +
      " No authentication required.",
    route: "GET /health",
  },
];
