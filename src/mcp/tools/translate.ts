/**
 * @fileoverview The translation tool (`src/routes/translate.ts`).
 *
 * The route is public: it is guarded by the project's own API key (when the
 * project has one) and IP allowlist, not by the user's login. The key travels
 * in the query string here because the Authorization header of a signed-in
 * MCP connection carries the user's token, which this route does not read.
 *
 * KEEP IN SYNC with the route and `translationRequestSchema`.
 */

import { z } from "zod";
import { compact, type ToolSpec } from "@sudobility/mcp_service";
import { testModeArg } from "./shared";

export const translateTools: ToolSpec[] = [
  {
    name: "translate",
    description:
      "Translate strings into one or more languages with a project's dictionary and instructions " +
      "(POST /api/v1/translate/:orgPath/:projectName). Returns translations (language code -> " +
      "array of strings, in the same order as `strings`), dictionary_terms_used, and request_id. " +
      "Dictionary terms found in the text are kept consistent, and {{placeholders}} are " +
      "preserved. If the project has an API key, pass it as api_key (the `api_key` field from " +
      "get_project) unless this connection itself was made with that key. Each call counts " +
      "against the entity's rate limit (429 when exhausted) and is recorded in analytics. 404 " +
      "when the project does not exist or is inactive; 403 when the project has an IP allowlist " +
      "that does not include the caller.",
    route: "POST /api/v1/translate/:orgPath/:projectName",
    input: {
      orgPath: z
        .string()
        .min(1)
        .max(255)
        .regex(/^[a-zA-Z0-9_-]+$/)
        .describe(
          "Entity slug that owns the project (the `entitySlug` field from list_entities)"
        ),
      projectName: z
        .string()
        .min(1)
        .max(255)
        .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/)
        .describe(
          "The project's `project_name` (from list_projects), not its UUID or display name"
        ),
      strings: z
        .array(z.string())
        .min(1)
        .max(1000)
        .describe(
          "Strings to translate (1 to 1000). The request body is limited to 2 MB."
        ),
      target_languages: z
        .array(z.string().min(2).max(10))
        .min(1)
        .max(50)
        .describe(
          "Language codes to translate into, e.g. ['de', 'ja'] (1 to 50)"
        ),
      source_language: z
        .string()
        .min(2)
        .max(10)
        .optional()
        .describe(
          "Language code the input strings are written in, e.g. 'en'. Optional."
        ),
      skip_dictionaries: z
        .boolean()
        .optional()
        .describe(
          "true translates without applying the project's dictionary (use when translating the " +
            "dictionary terms themselves). Default false."
        ),
      instructions: z
        .string()
        .max(10000)
        .optional()
        .describe(
          "Context for this request only; replaces the project's stored instructions (up to 10000 characters)"
        ),
      api_key: z
        .string()
        .optional()
        .describe(
          "The project's API key (wh_...). Required when the project has one and the connection " +
            "is a signed-in user; not needed for a project without a key."
        ),
      testMode: testModeArg.describe(
        "true checks the rate limit against RevenueCat sandbox purchases and adds a `debug` " +
          "object (model request details, dictionary matches) next to `data`. Leave unset in normal use."
      ),
    },
    run: (args, api) => {
      const { orgPath, projectName, api_key, testMode, ...body } = args;
      return api.post(
        `/api/v1/translate/${api.seg(orgPath)}/${api.seg(projectName)}`,
        {
          query: { api_key, testMode: testMode ? "true" : undefined },
          body: compact(body),
          // In test mode `debug` sits beside `data`, so keep the whole body.
          raw: testMode === true,
        }
      );
    },
  },
];
