/**
 * @fileoverview Project language tools (`src/routes/project-languages.ts`)
 * and the supported-language list (`src/routes/available-languages.ts`).
 *
 * KEEP IN SYNC with the routes and `projectLanguagesUpdateSchema`.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { entitySlugArg, projectIdArg } from "./shared";

const LANGUAGES = "/api/v1/entities/:entitySlug/projects/:projectId/languages";

export const projectLanguageTools: ToolSpec[] = [
  {
    name: "list_available_languages",
    description:
      "List the languages Whisperly supports (GET /api/v1/available-languages). Each item has " +
      "language_code, language (its native name) and flag (image URL). Use these codes for " +
      "target languages and dictionary entries. Requires a signed-in user.",
    route: "GET /api/v1/available-languages",
  },
  {
    name: "get_project_languages",
    description:
      `Get the languages selected for a project (GET ${LANGUAGES}). Returns project_id and ` +
      "languages, a comma-separated string of language codes such as 'en,de,ja'. A project " +
      "with no selection yet gets 'en' stored and returned. Any member of the entity may call this.",
    route: `GET ${LANGUAGES}`,
    input: { entitySlug: entitySlugArg, projectId: projectIdArg },
  },
  {
    name: "set_project_languages",
    description:
      `Replace the languages selected for a project (POST ${LANGUAGES}). The whole selection is ` +
      "overwritten, so include every language to keep. Returns project_id and languages. " +
      "Requires owner or manager role.",
    route: `POST ${LANGUAGES}`,
    input: {
      entitySlug: entitySlugArg,
      projectId: projectIdArg,
      languages: z
        .string()
        .min(2)
        .describe(
          "Comma-separated language codes without spaces, e.g. 'en,de,ja' (codes from list_available_languages)"
        ),
    },
  },
];
