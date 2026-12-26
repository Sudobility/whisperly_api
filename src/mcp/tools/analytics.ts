/**
 * @fileoverview Usage analytics tool (`src/routes/analytics.ts`).
 *
 * KEEP IN SYNC with the route and `analyticsQuerySchema`.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { entitySlugArg } from "./shared";

const dateArg = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

export const analyticsTools: ToolSpec[] = [
  {
    name: "get_analytics",
    description:
      "Get translation usage for an entity (GET /api/v1/entities/:entitySlug/analytics). Returns " +
      "aggregate (total_requests, total_strings, total_characters, successful_requests, " +
      "failed_requests, success_rate from 0 to 1, period_start, period_end), by_project " +
      "(project_id, project_name, request_count, string_count, character_count, success_rate) " +
      "and by_date (date, request_count, string_count, character_count). Covers the last 30 days " +
      "unless dates are given. Any member of the entity may call this.",
    route: "GET /api/v1/entities/:entitySlug/analytics",
    input: {
      entitySlug: entitySlugArg,
      start_date: dateArg.describe(
        "First day of the period as YYYY-MM-DD. Default: 30 days ago."
      ),
      end_date: dateArg.describe(
        "Last day of the period (inclusive) as YYYY-MM-DD. Default: now."
      ),
      project_id: z
        .string()
        .uuid()
        .optional()
        .describe(
          "Limit the figures to one project (UUID from list_projects). 404 when it is not in this entity."
        ),
    },
  },
];
