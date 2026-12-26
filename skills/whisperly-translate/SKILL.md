---
name: whisperly-translate
description: Use when translating or localizing text with Whisperly - UI strings, locale/i18n JSON files, app store copy, documents, or any batch of strings that must keep product terms consistent across languages. Trigger on /whisperly-translate, "translate these strings", "localize my app", "translate en.json into German and Japanese", "add a new language to my locale files", "keep our product names untranslated", "add this term to the glossary", "why was this term translated wrong", "my translation returned 401/403/404/429", or "translate with whisperly".
---

# Whisperly Translate

Translate text through a Whisperly project so that the project's dictionary
(its glossary) and instructions are applied to every string. Everything goes
through the Whisperly MCP server hosted at `{{MCP_URL}}`.

For creating workspaces and projects, managing members, API keys, or reading
usage, use the `whisperly-projects` skill.

## How a translation works

```
translate(orgPath, projectName, strings, target_languages)
   1. dictionary terms found in the text are marked and protected
   2. {{placeholders}} are masked so the model cannot change them
   3. the translation model translates, guided by the project's instructions
   4. each protected term is replaced with its dictionary entry for the target
      language; placeholders are restored exactly
   -> { translations: { "<lang>": ["...", "..."] }, dictionary_terms_used, request_id }
```

- `translations[lang][i]` is the translation of `strings[i]`: same order, same
  length. Rebuild files by index.
- A dictionary term is one phrase in several languages
  (`{ "en": "Workspace", "de": "Arbeitsbereich" }`). Matching is whole-word and
  case-insensitive, longest term first, in any of the term's languages. If a
  term has no entry for the target language, the term is kept as written in the
  source text (it is not translated by the model).
- `{{name}}`-style placeholders come back unchanged. Other interpolation
  syntaxes (`%s`, `{0}`, `<b>`) are not masked: say how to treat them in
  `instructions`, and check them in the result.

## Workflow: translate strings

1. `list_entities` -> pick the workspace; note its `entitySlug`.
2. `list_projects({ entitySlug })` -> pick the project; note `project_name`,
   `id`, and whether `api_key` is set. No suitable project: create one with the
   `whisperly-projects` skill.
3. Optional but worth it for product copy: `list_dictionary_terms` to see what
   is already fixed, and add missing product names or fixed wording with
   `save_dictionary_term` (see below) *before* translating.
4. `list_available_languages` when unsure of a language code.
5. `translate({ orgPath: entitySlug, projectName: project_name, strings,
   target_languages, source_language?, instructions?, api_key? })`.
   - Pass `api_key` (the project's `api_key` from step 2) when the project has
     one. A project without a key needs none.
   - Up to 1000 strings and 50 target languages per call, 2 MB per request.
     For large files send batches of about 50 to 100 strings; a failed batch
     then costs little to retry.
   - `instructions` replaces the project's stored instructions for that call
     only. To change them for good, use `update_project`.
6. Check `dictionary_terms_used` against the terms you expected, spot-check
   placeholders and length-sensitive strings, then write the results.

## Workflow: localize a locale file (en.json -> other languages)

1. Read the source file and flatten it to an ordered list of
   `(key path, string)` pairs. Skip non-string values.
2. If a target file already exists, translate only the keys it is missing or
   whose source text changed; do not overwrite translations the user has
   reviewed.
3. Translate the string list in batches (step 5 above), all target languages
   in one call per batch.
4. Rebuild each target file with the same key structure and key order as the
   source, taking values by index from `translations[lang]`.
5. Report what was added per language, and anything left untranslated.

## Workflow: manage the dictionary

- Add or extend a term:
  `save_dictionary_term({ entitySlug, projectId, translations: { "en": "Workspace", "de": "Arbeitsbereich" } })`.
  If a term with the same English text exists, the given languages are merged
  into it; otherwise a new term is created. Always include `en` when you can:
  only English is checked for duplicates.
- A name that must never be translated: save it with only its source entry
  (`{ "en": "Whisperly" }`). A term with no entry for the target language is
  kept as written.
- Fix one language of a term: `find_dictionary_term` (exact, case-insensitive
  match on one language) or `list_dictionary_terms` to get its `dictionary_id`,
  then `update_dictionary_term` with just that language.
- Remove a term: `delete_dictionary_term` (irreversible; removes all its
  languages). A single language cannot be removed from a term: delete the term
  and save it again without that language.
- To generate dictionary entries by machine translation, call `translate` with
  `skip_dictionaries: true` so existing terms do not interfere, review the
  output with the user, then save the terms.
- Dictionary changes apply to the next `translate` call.

## Errors

| Symptom | Cause and fix |
|---|---|
| 401 "Invalid or missing API key" | The project has a key: pass it as `api_key` (from `get_project`). |
| 403 "IP address ... is not allowed" | The project has an IP allowlist and the calling address is not on it. The allowlist is set when the project is created. |
| 404 "Organization not found" | `orgPath` is not an entity slug. Use `entitySlug` from `list_entities`. |
| 404 "Project not found or inactive" | `projectName` must be the project's `project_name` (not its id or display name), and the project must be active (`update_project` with `is_active: true`). |
| 429 | The workspace's hourly, daily or monthly limit is used up. `get_rate_limits` shows the limits and current usage; the plan is changed in the Whisperly web app. |
| 500 "Translation failed: ..." | The translation model call failed. Retry the batch once; if it persists, send fewer strings per call. |
| A term was translated by the model instead of taken from the dictionary | It is not in the dictionary, or the text differs from the term (matching is whole-word). Check with `find_dictionary_term`. |
| A term stayed in the source language | The term has no entry for that target language. Add one with `update_dictionary_term`. |

## Rules

- Never translate by yourself in place of the tool when the user asked for
  Whisperly: the dictionary and usage accounting only apply through `translate`.
- Each `translate` call counts against the workspace's rate limit. Batch
  strings rather than calling once per string.
- Do not print a project's `api_key` in full unless the user asks for it.

## MCP server used

The **Whisperly** MCP server at `{{MCP_URL}}`, served by the Whisperly API
itself; nothing runs locally. On first use the client opens a browser page
where the user signs in to Whisperly and approves the connection; after that
the tools act as that user. If the tools are missing, the server is not
connected: ask the user to enable the Whisperly plugin (or add `{{MCP_URL}}` as
an HTTP MCP server) and stop.

Tools this skill uses: `list_entities`, `list_projects`, `get_project`,
`list_available_languages`, `translate`, `list_dictionary_terms`,
`find_dictionary_term`, `save_dictionary_term`, `update_dictionary_term`,
`delete_dictionary_term`, `get_rate_limits`.
