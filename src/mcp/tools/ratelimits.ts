/**
 * @fileoverview Rate limit tools (`src/routes/ratelimits.ts`).
 *
 * Limits are per entity and follow the entity's RevenueCat subscription tier.
 * The route's `:rateLimitUserId` path segment is the entity slug in Whisperly.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { testModeArg } from "./shared";

const RATELIMITS = "/api/v1/ratelimits/:rateLimitUserId";

const rateLimitUserIdArg = z
  .string()
  .min(1)
  .describe(
    "The entity slug (the `entitySlug` field from list_entities). Despite the name, this is " +
      "not a user id: Whisperly's limits are per entity."
  );

export const rateLimitTools: ToolSpec[] = [
  {
    name: "get_rate_limits",
    description:
      `Get an entity's translation rate limits and current usage (GET ${RATELIMITS}). Returns ` +
      "tiers (every subscription tier with its hourly, daily and monthly limits; null means " +
      "unlimited), currentEntitlement, currentLimits and currentUsage for the hour, day and " +
      "month. Any member of the entity may call this. When subscriptions are not configured on " +
      "the server, the free tier with zero usage is returned.",
    route: `GET ${RATELIMITS}`,
    input: { rateLimitUserId: rateLimitUserIdArg, testMode: testModeArg },
  },
  {
    name: "get_rate_limit_history",
    description:
      `Get an entity's past translation request counts per period (GET ${RATELIMITS}/history/:periodType). ` +
      "Returns periodType, entries (one per hour, day or month, with its request count and " +
      "limit) and totalEntries. Any member of the entity may call this. When subscriptions are " +
      "not configured on the server, the history is empty.",
    route: `GET ${RATELIMITS}/history/:periodType`,
    input: {
      rateLimitUserId: rateLimitUserIdArg,
      periodType: z
        .enum(["hour", "day", "month"])
        .describe("Granularity of the history entries"),
      testMode: testModeArg,
    },
  },
];
