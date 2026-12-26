/**
 * @fileoverview Project tools (`src/routes/projects.ts`).
 *
 * A project belongs to one entity and is what a translation request is sent
 * to: `POST /api/v1/translate/:entitySlug/:project_name`. It holds the
 * translation instructions, an optional API key (`wh_...`) and an optional IP
 * allowlist that guard that public route, and owns the dictionary.
 *
 * KEEP IN SYNC with the routes and `projectCreateSchema` /
 * `projectUpdateSchema` in `src/schemas/index.ts`.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { entitySlugArg, projectIdArg } from "./shared";

const PROJECTS = "/api/v1/entities/:entitySlug/projects";

const PROJECT_FIELDS =
  "id, entity_id, project_name, display_name, description, instructions, " +
  "default_source_language, default_target_languages, ip_allowlist, api_key, is_active, " +
  "created_at, updated_at";

const projectNameArg = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/)
  .describe(
    "URL name of the project: lowercase letters, digits and hyphens, not starting or ending " +
      "with a hyphen, unique within the entity. It is the last segment of the translate URL."
  );

export const projectTools: ToolSpec[] = [
  {
    name: "list_projects",
    description:
      `List the translation projects of an entity (GET ${PROJECTS}). Each item has ${PROJECT_FIELDS}. ` +
      "`api_key` is the project's translate key in clear text, or null when the project is open. " +
      "Any member of the entity may call this.",
    route: `GET ${PROJECTS}`,
    input: { entitySlug: entitySlugArg },
  },
  {
    name: "get_project",
    description:
      `Get one project by UUID (GET ${PROJECTS}/:projectId). Returns ${PROJECT_FIELDS}. ` +
      "Any member of the entity may call this. 404 when the project is not in this entity.",
    route: `GET ${PROJECTS}/:projectId`,
    input: { entitySlug: entitySlugArg, projectId: projectIdArg },
  },
  {
    name: "create_project",
    description:
      `Create a translation project in an entity (POST ${PROJECTS}). Returns the new project ` +
      "(including its `id`). The project starts active and without an API key, so its translate " +
      "URL is open until generate_project_api_key is called. 409 when project_name is already " +
      "used in the entity. Requires owner or manager role. Note: default_source_language, " +
      "default_target_languages and ip_allowlist can only be set here; update_project does not " +
      "change them.",
    route: `POST ${PROJECTS}`,
    input: {
      entitySlug: entitySlugArg,
      project_name: projectNameArg,
      display_name: z
        .string()
        .min(1)
        .max(255)
        .describe("Human-readable name, e.g. 'Marketing site'"),
      description: z
        .string()
        .max(1000)
        .nullish()
        .describe("What the project is for (up to 1000 characters)"),
      instructions: z
        .string()
        .max(10000)
        .nullish()
        .describe(
          "Context sent to the translation model with every request: product, audience, tone, " +
            "wording rules (up to 10000 characters)"
        ),
      default_source_language: z
        .string()
        .min(2)
        .max(10)
        .nullish()
        .describe("Language code the source strings are written in, e.g. 'en'"),
      default_target_languages: z
        .array(z.string().min(2).max(10))
        .nullish()
        .describe("Language codes the project usually translates into"),
      ip_allowlist: z
        .array(z.string())
        .nullish()
        .describe(
          "Exact client IP addresses allowed to call the project's translate URL. Empty or " +
            "omitted allows any address."
        ),
    },
  },
  {
    name: "update_project",
    description:
      `Update a project (PUT ${PROJECTS}/:projectId). Only the fields you pass are changed; ` +
      "returns the updated project. Renaming project_name changes the project's public " +
      "translate URL and breaks callers using the old one. is_active: false makes the translate " +
      "URL answer 404. A field cannot be cleared to empty through this route (a null is ignored), " +
      "and the default languages and IP allowlist are not changed by it. 409 when the new " +
      "project_name is already used. Requires owner or manager role.",
    route: `PUT ${PROJECTS}/:projectId`,
    input: {
      entitySlug: entitySlugArg,
      projectId: projectIdArg,
      project_name: projectNameArg.optional(),
      display_name: z
        .string()
        .min(1)
        .max(255)
        .optional()
        .describe("New human-readable name"),
      description: z
        .string()
        .max(1000)
        .optional()
        .describe("New description (up to 1000 characters)"),
      instructions: z
        .string()
        .max(10000)
        .optional()
        .describe(
          "New translation context sent to the model with every request (up to 10000 characters)"
        ),
      is_active: z
        .boolean()
        .optional()
        .describe(
          "false disables the project's translate URL without deleting anything"
        ),
    },
  },
  {
    name: "delete_project",
    description:
      `Delete a project (DELETE ${PROJECTS}/:projectId). Irreversible: its dictionary, language ` +
      "selection and usage records are deleted with it, and its translate URL stops working. " +
      "Returns the deleted project. Confirm with the user first. Requires owner or manager role.",
    route: `DELETE ${PROJECTS}/:projectId`,
    input: { entitySlug: entitySlugArg, projectId: projectIdArg },
  },
  {
    name: "generate_project_api_key",
    description:
      `Generate the project's API key, or replace the existing one (POST ${PROJECTS}/:projectId/api-key). ` +
      "Returns the project with the new `api_key` (wh_ followed by 32 hex characters). From then " +
      "on the translate URL requires that key (as `Authorization: Bearer wh_...` or `?api_key=`). " +
      "Replacing a key is irreversible and immediately breaks every caller using the old one, so " +
      "confirm with the user first when the project already has a key. Requires owner or manager role.",
    route: `POST ${PROJECTS}/:projectId/api-key`,
    input: { entitySlug: entitySlugArg, projectId: projectIdArg },
  },
  {
    name: "delete_project_api_key",
    description:
      `Remove the project's API key (DELETE ${PROJECTS}/:projectId/api-key). Returns the project ` +
      "with `api_key: null`. The translate URL then accepts requests without any key (only the " +
      "IP allowlist and the entity's rate limit still apply), so confirm with the user first. " +
      "Requires owner or manager role.",
    route: `DELETE ${PROJECTS}/:projectId/api-key`,
    input: { entitySlug: entitySlugArg, projectId: projectIdArg },
  },
];
