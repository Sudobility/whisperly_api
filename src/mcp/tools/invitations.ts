/**
 * @fileoverview Invitee-side invitation tools (`src/routes/invitations.ts`).
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";

const tokenArg = z
  .string()
  .min(1)
  .describe(
    "Invitation token, the `token` field from list_my_invitations or the invitation email link"
  );

export const invitationTools: ToolSpec[] = [
  {
    name: "list_my_invitations",
    description:
      "List the pending invitations addressed to the signed-in user's email (GET /api/v1/invitations). " +
      "Each item has id, entityId, email, role, status, token, expiresAt and the inviting entity. " +
      "Returns an empty list when the account has no email.",
    route: "GET /api/v1/invitations",
  },
  {
    name: "accept_invitation",
    description:
      "Accept an invitation and join the entity as the signed-in user, with the role the " +
      "invitation names (POST /api/v1/invitations/:token/accept). Fails when the invitation is " +
      "expired, cancelled or already used.",
    route: "POST /api/v1/invitations/:token/accept",
    input: { token: tokenArg },
  },
  {
    name: "decline_invitation",
    description:
      "Decline an invitation (POST /api/v1/invitations/:token/decline). It can no longer be " +
      "accepted afterwards; the entity's owner would have to invite again.",
    route: "POST /api/v1/invitations/:token/decline",
    input: { token: tokenArg },
  },
];
