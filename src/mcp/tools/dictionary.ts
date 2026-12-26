/**
 * @fileoverview Dictionary tools (`src/routes/dictionary.ts`).
 *
 * A project's dictionary is a list of terms. One term is one "dictionary"
 * row: the same word or phrase in several languages, e.g.
 * `{ "en": "Workspace", "de": "Arbeitsbereich" }`. During translation, text
 * matching a term (whole word, case-insensitive, in any of its languages) is
 * protected from the model and replaced with the term's entry for the target
 * language.
 *
 * KEEP IN SYNC with the routes and `dictionaryCreateSchema` /
 * `dictionaryUpdateSchema` in `src/schemas/index.ts`. The routes take the
 * language map as the whole request body, so the tools that write use `run`.
 */

import { z } from "zod";
import type { ToolSpec } from "@sudobility/mcp_service";
import { entitySlugArg, languageCodeArg, projectIdArg } from "./shared";

const DICTIONARY =
  "/api/v1/entities/:entitySlug/projects/:projectId/dictionary";

const dictionaryIdArg = z
  .string()
  .uuid()
  .describe(
    "UUID of the term, the `dictionary_id` field from list_dictionary_terms or find_dictionary_term"
  );

const translationsArg = z
  .record(z.string().min(2).max(10), z.string().min(1))
  .describe(
    "The term in each language, keyed by language code, e.g. " +
      '{ "en": "Workspace", "de": "Arbeitsbereich", "ja": "ワークスペース" }'
  );

export const dictionaryTools: ToolSpec[] = [
  {
    name: "list_dictionary_terms",
    description:
      `List every dictionary term of a project (GET ${DICTIONARY}). Each item has dictionary_id, ` +
      "translations (language code -> text), created_at, updated_at. Not paginated. Any member " +
      "of the entity may call this.",
    route: `GET ${DICTIONARY}`,
    input: { entitySlug: entitySlugArg, projectId: projectIdArg },
  },
  {
    name: "find_dictionary_term",
    description:
      `Look up the dictionary term whose entry in one language equals a text (GET ${DICTIONARY}/search/:language_code/:text). ` +
      "The match is exact and case-insensitive, not a substring search. Returns dictionary_id " +
      "and all of the term's translations; 404 when no term matches. Any member of the entity " +
      "may call this.",
    route: `GET ${DICTIONARY}/search/:language_code/:text`,
    input: {
      entitySlug: entitySlugArg,
      projectId: projectIdArg,
      language_code: languageCodeArg.describe(
        "Language code of the text to look up, e.g. 'en'"
      ),
      text: z.string().min(1).describe("The exact term text in that language"),
    },
  },
  {
    name: "save_dictionary_term",
    description:
      `Add a term to a project's dictionary (POST ${DICTIONARY}). If a term with the same English ` +
      "('en') text already exists (case-insensitive), that term is updated instead: the given " +
      "languages are added or overwritten and its other languages are kept. Returns dictionary_id " +
      "and the term's translations. Include 'en' whenever possible, since only English is checked " +
      "for duplicates. Takes effect on the next translation. Requires owner or manager role.",
    route: `POST ${DICTIONARY}`,
    input: {
      entitySlug: entitySlugArg,
      projectId: projectIdArg,
      translations: translationsArg,
    },
    run: (args, api) =>
      api.post(
        `/api/v1/entities/${api.seg(args.entitySlug)}/projects/${api.seg(args.projectId)}/dictionary`,
        { body: args.translations }
      ),
  },
  {
    name: "update_dictionary_term",
    description:
      `Add or change languages of an existing dictionary term (PUT ${DICTIONARY}/:dictionaryId). ` +
      "Languages in `translations` are added or overwritten; languages not mentioned are kept " +
      "(a single language cannot be removed; delete the term and save it again instead). " +
      "Returns dictionary_id and the term's full translations. Requires owner or manager role.",
    route: `PUT ${DICTIONARY}/:dictionaryId`,
    input: {
      entitySlug: entitySlugArg,
      projectId: projectIdArg,
      dictionaryId: dictionaryIdArg,
      translations: translationsArg,
    },
    run: (args, api) =>
      api.put(
        `/api/v1/entities/${api.seg(args.entitySlug)}/projects/${api.seg(args.projectId)}/dictionary/${api.seg(args.dictionaryId)}`,
        { body: args.translations }
      ),
  },
  {
    name: "delete_dictionary_term",
    description:
      `Delete a dictionary term with all of its languages (DELETE ${DICTIONARY}/:dictionaryId). ` +
      "Irreversible. Returns the deleted term's dictionary_id and translations. Requires owner " +
      "or manager role.",
    route: `DELETE ${DICTIONARY}/:dictionaryId`,
    input: {
      entitySlug: entitySlugArg,
      projectId: projectIdArg,
      dictionaryId: dictionaryIdArg,
    },
  },
];
