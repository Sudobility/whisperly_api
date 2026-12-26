/**
 * @fileoverview Input fields shared by several tool files.
 */

import { z } from "zod";
import type { ToolArgs, ToolCallContext } from "@sudobility/mcp_service";

export const entitySlugArg = z
  .string()
  .min(1)
  .max(255)
  .describe(
    "Entity (workspace) slug, the `entitySlug` field from list_entities"
  );

export const projectIdArg = z
  .string()
  .uuid()
  .describe("Project UUID, the `id` field from list_projects");

export const languageCodeArg = z
  .string()
  .min(2)
  .max(10)
  .describe("Language code such as 'en', 'ja' or 'zh-hant'");

export const testModeArg = z
  .boolean()
  .optional()
  .describe(
    "true evaluates subscriptions against RevenueCat sandbox purchases instead of production ones. Leave unset in normal use."
  );

export const userIdArg = z
  .string()
  .min(1)
  .max(128)
  .optional()
  .describe(
    "Firebase UID of the user. Must be the caller's own; omit it to use the signed-in user."
  );

/**
 * The `/users/:userId` routes answer 403 unless `userId` is the caller's own
 * Firebase UID, so tools default it to whoever approved the connection.
 */
export function ownUserId(args: ToolArgs, ctx: ToolCallContext): string {
  const userId = args.userId ?? ctx.userId;
  if (!userId) {
    throw new Error(
      "userId is required: this connection is not signed in as a user."
    );
  }
  return String(userId);
}
