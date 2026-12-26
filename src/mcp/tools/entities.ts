/**
 * @fileoverview Entity (workspace / organization), member, and entity-side
 * invitation tools (`src/routes/entities.ts`).
 *
 * An entity is the tenant that owns projects. Every user gets one `personal`
 * entity and can create `organization` entities (creator role: owner). The
 * entity slug is the `:entitySlug` path segment everywhere else in the API,
 * and the first segment of a project's public translate URL.
 *
 * Roles: owner (everything), manager (edit the entity, create and change
 * projects and dictionaries), member (read-only).
 *
 * These routes parse the JSON body by hand (no Zod schema); the inputs below
 * follow what the handlers and @sudobility/entity_service read from it.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { entitySlugArg } from "./shared";

const ENTITIES = "/api/v1/entities";

const newSlugArg = z
  .string()
  .regex(/^[a-z0-9]{8,12}$/)
  .optional();

const memberIdArg = z
  .string()
  .min(1)
  .describe(
    "Firebase UID of the member (the `userId` field from list_entity_members), not the membership row id"
  );

const invitationIdArg = z
  .string()
  .min(1)
  .describe("Invitation UUID (the `id` field from list_entity_invitations)");

export const entityTools: ToolSpec[] = [
  {
    name: "list_entities",
    description:
      `List every entity (personal workspace and organizations) the signed-in user belongs to (GET ${ENTITIES}). ` +
      "Each item has id, entitySlug, entityType ('personal' or 'organization'), displayName, " +
      "description, avatarUrl and the caller's userRole. Start here to find the slug the other " +
      "tools need.",
    route: `GET ${ENTITIES}`,
  },
  {
    name: "create_entity",
    description:
      `Create an organization entity (POST ${ENTITIES}). The caller becomes its owner. Returns the ` +
      "new entity, including its entitySlug. Personal entities are created automatically and " +
      "cannot be created here.",
    route: `POST ${ENTITIES}`,
    input: {
      displayName: z
        .string()
        .min(1)
        .describe("Human-readable name, e.g. 'Acme Localization'"),
      entitySlug: newSlugArg.describe(
        "Desired slug: 8 to 12 lowercase letters or digits, globally unique. Generated when omitted."
      ),
      description: z.string().optional().describe("Optional description"),
    },
  },
  {
    name: "get_entity",
    description:
      `Get one entity by slug along with the caller's role (GET ${ENTITIES}/:entitySlug). ` +
      "403 when the caller is not a member.",
    route: `GET ${ENTITIES}/:entitySlug`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "update_entity",
    description:
      `Update an entity's display name, description, avatar or slug (PUT ${ENTITIES}/:entitySlug). ` +
      "Only the fields you pass are changed; returns the updated entity. Changing the slug " +
      "changes the public translate URL of every project in the entity and breaks callers using " +
      "the old one, so confirm with the user first. Requires owner or manager role.",
    route: `PUT ${ENTITIES}/:entitySlug`,
    input: {
      entitySlug: entitySlugArg,
      displayName: z.string().min(1).optional().describe("New display name"),
      description: z.string().optional().describe("New description"),
      avatarUrl: z.string().optional().describe("New avatar image URL"),
      newEntitySlug: newSlugArg.describe(
        "New slug: 8 to 12 lowercase letters or digits, globally unique. Omit to keep the current slug."
      ),
    },
    run: (args, api) => {
      const { entitySlug, newEntitySlug, ...fields } = args;
      const body: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) body[key] = value;
      }
      if (newEntitySlug !== undefined) body.entitySlug = newEntitySlug;
      return api.put(`/api/v1/entities/${api.seg(entitySlug)}`, { body });
    },
  },
  {
    name: "delete_entity",
    description:
      `Delete an organization entity (DELETE ${ENTITIES}/:entitySlug). Owner only. Personal ` +
      "entities cannot be deleted. Irreversible: its projects, dictionaries, usage records, " +
      "members and invitations are deleted with it. Confirm with the user first.",
    route: `DELETE ${ENTITIES}/:entitySlug`,
    input: { entitySlug: entitySlugArg },
  },

  // Members
  {
    name: "list_entity_members",
    description:
      `List the members of an entity with their roles (GET ${ENTITIES}/:entitySlug/members). ` +
      "Each item has userId (the Firebase UID the member tools take), role, isActive, joinedAt " +
      "and user (email, displayName). Any member of the entity may call this.",
    route: `GET ${ENTITIES}/:entitySlug/members`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "update_member_role",
    description:
      `Change a member's role (PUT ${ENTITIES}/:entitySlug/members/:memberId). Returns the updated ` +
      "member. The owner role cannot be assigned here, and roles cannot be changed in a personal " +
      "entity. Requires owner role.",
    route: `PUT ${ENTITIES}/:entitySlug/members/:memberId`,
    input: {
      entitySlug: entitySlugArg,
      memberId: memberIdArg,
      role: z
        .enum(["manager", "member"])
        .describe(
          "manager: edit the entity and manage projects and dictionaries; member: read-only"
        ),
    },
  },
  {
    name: "remove_entity_member",
    description:
      `Remove a member from an entity (DELETE ${ENTITIES}/:entitySlug/members/:memberId). The ` +
      "person loses access immediately and must be invited again to return. Not possible in a " +
      "personal entity. Requires owner role.",
    route: `DELETE ${ENTITIES}/:entitySlug/members/:memberId`,
    input: { entitySlug: entitySlugArg, memberId: memberIdArg },
  },

  // Invitations (entity side)
  {
    name: "list_entity_invitations",
    description:
      `List the invitations sent for an entity (GET ${ENTITIES}/:entitySlug/invitations). Each ` +
      "item has id, email, role, status, token, expiresAt. Requires owner role.",
    route: `GET ${ENTITIES}/:entitySlug/invitations`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "invite_member",
    description:
      `Invite someone to an entity by email (POST ${ENTITIES}/:entitySlug/invitations). Sends an ` +
      "invitation email (when email delivery is configured on the server) and returns the " +
      "invitation, including the `token` the invitee accepts with. Fails when the address already " +
      "belongs to a member or has a pending invitation. Requires owner role.",
    route: `POST ${ENTITIES}/:entitySlug/invitations`,
    input: {
      entitySlug: entitySlugArg,
      email: z.string().email().describe("Email address to invite"),
      role: z
        .enum(["owner", "manager", "member"])
        .describe(
          "Role given on acceptance. owner: everything, including members; manager: edit the " +
            "entity and manage projects and dictionaries; member: read-only"
        ),
    },
  },
  {
    name: "renew_invitation",
    description:
      `Renew a pending invitation with a fresh 14-day expiry and send the email again (PUT ${ENTITIES}/:entitySlug/invitations/:invitationId). ` +
      "Returns the renewed invitation. Only pending invitations can be renewed. Requires owner role.",
    route: `PUT ${ENTITIES}/:entitySlug/invitations/:invitationId`,
    input: { entitySlug: entitySlugArg, invitationId: invitationIdArg },
  },
  {
    name: "cancel_invitation",
    description:
      `Cancel an invitation so it can no longer be accepted (DELETE ${ENTITIES}/:entitySlug/invitations/:invitationId). ` +
      "Requires owner role.",
    route: `DELETE ${ENTITIES}/:entitySlug/invitations/:invitationId`,
    input: { entitySlug: entitySlugArg, invitationId: invitationIdArg },
  },
];
