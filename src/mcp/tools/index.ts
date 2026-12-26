/**
 * @fileoverview Every MCP tool, one per API route, grouped by route file.
 *
 * KEEP IN SYNC with `src/routes/` and the health routes in `src/app.ts`:
 * a route added, changed, or removed needs the same change here
 * (`tests/mcp/coverage.test.ts` fails otherwise).
 */

import type { ToolSpec } from "@sudobility/mcp_service";
import { analyticsTools } from "./analytics";
import { dictionaryTools } from "./dictionary";
import { entityTools } from "./entities";
import { healthTools } from "./health";
import { invitationTools } from "./invitations";
import { projectLanguageTools } from "./project-languages";
import { projectTools } from "./projects";
import { rateLimitTools } from "./ratelimits";
import { translateTools } from "./translate";
import { userTools } from "./users";

export const mcpToolSpecs: ToolSpec[] = [
  ...userTools,
  ...entityTools,
  ...invitationTools,
  ...projectTools,
  ...projectLanguageTools,
  ...dictionaryTools,
  ...translateTools,
  ...analyticsTools,
  ...rateLimitTools,
  ...healthTools,
];
