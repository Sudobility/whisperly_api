/**
 * @fileoverview User tools (`src/routes/users.ts`, `src/routes/settings.ts`).
 *
 * The `/users/:userId` routes require `userId` to be the caller's own Firebase
 * UID (403 otherwise), so the tools default it to the signed-in user, which is
 * why each one has a `run`.
 *
 * KEEP IN SYNC with the routes and `settingsUpdateSchema`.
 */

import { z } from "zod";
import { compact, type ToolSpec } from "@sudobility/mcp_service";
import { ownUserId, testModeArg, userIdArg } from "./shared";

export const userTools: ToolSpec[] = [
  {
    name: "get_current_user",
    description:
      "Identify the signed-in user (GET /api/v1/users/:userId): their Firebase UID, email, " +
      "display name and whether they are a site admin (site-admin-owned entities are exempt " +
      "from rate limits). Use it to confirm which account this connection acts as.",
    route: "GET /api/v1/users/:userId",
    input: { userId: userIdArg },
    run: (args, api, ctx) =>
      api.get(`/api/v1/users/${api.seg(ownUserId(args, ctx))}`),
  },
  {
    name: "get_user_subscription",
    description:
      "Get the signed-in user's own subscription from RevenueCat (GET /api/v1/users/:userId/subscriptions): " +
      "hasSubscription, entitlements, subscriptionStartedAt, platform, productIdentifier, " +
      "expiresDate, willRenew, managementUrl. Translation limits are resolved per entity, so " +
      "use get_rate_limits for effective quotas. Fails with HTTP 500 when subscriptions are not " +
      "configured on the server.",
    route: "GET /api/v1/users/:userId/subscriptions",
    input: { userId: userIdArg, testMode: testModeArg },
    run: (args, api, ctx) =>
      api.get(`/api/v1/users/${api.seg(ownUserId(args, ctx))}/subscriptions`, {
        query: { testMode: args.testMode ? "true" : undefined },
      }),
  },
  {
    name: "get_user_settings",
    description:
      "Get the signed-in user's settings (GET /api/v1/users/:userId/settings): organization_name, " +
      "organization_path, is_default (true when nothing has been saved yet and the path shown is " +
      "the generated default), created_at, updated_at. These are legacy per-user settings; " +
      "projects are addressed by entity slug, not by organization_path.",
    route: "GET /api/v1/users/:userId/settings",
    input: { userId: userIdArg },
    run: (args, api, ctx) =>
      api.get(`/api/v1/users/${api.seg(ownUserId(args, ctx))}/settings`),
  },
  {
    name: "update_user_settings",
    description:
      "Create or update the signed-in user's settings (PUT /api/v1/users/:userId/settings). Only " +
      "the fields you pass are changed; returns the saved settings. 409 when organization_path " +
      "is already taken by another user. These are legacy per-user settings and do not rename " +
      "an entity (use update_entity for that).",
    route: "PUT /api/v1/users/:userId/settings",
    input: {
      userId: userIdArg,
      organization_name: z
        .string()
        .min(1)
        .max(255)
        .optional()
        .describe("Organization display name"),
      organization_path: z
        .string()
        .min(1)
        .max(255)
        .regex(/^[a-zA-Z0-9_]+$/)
        .optional()
        .describe(
          "Organization path: letters, digits and underscores only, unique across users"
        ),
    },
    run: (args, api, ctx) => {
      const { userId: _userId, ...body } = args;
      return api.put(
        `/api/v1/users/${api.seg(ownUserId(args, ctx))}/settings`,
        { body: compact(body) }
      );
    },
  },
];
