---
name: whisperly-projects
description: Use when setting up or administering Whisperly - creating a workspace or translation project, writing project translation instructions, choosing project languages, generating or rotating a project API key, inviting teammates or changing their roles, or checking translation usage and rate limits. Trigger on /whisperly-projects, "create a whisperly project", "set up localization for this app", "get me an API key for translations", "rotate the whisperly key", "invite someone to my whisperly workspace", "how many translations did we use", "am I near my whisperly limit", or "why can't I edit this project (403)".
---

# Whisperly Projects & Workspaces

Set up and administer Whisperly through its MCP server hosted at `{{MCP_URL}}`.
For translating text and managing dictionary terms, use the
`whisperly-translate` skill.

## Object model

```
user
 └─ entity (workspace)            addressed by entitySlug; 'personal' or 'organization'
     ├─ members                   role: owner | manager | member
     ├─ invitations               by email, accepted with a token
     ├─ rate limit + usage        per entity, from its subscription tier
     └─ projects                  addressed by id (UUID); public name: project_name
         ├─ instructions          context sent with every translation
         ├─ api_key (wh_...)      optional; guards the project's translate URL
         ├─ ip_allowlist          optional; exact client IPs allowed to translate
         ├─ languages             the project's selected languages
         └─ dictionary            terms kept consistent across languages
```

A project's public translate URL is
`POST {{API_URL}}/api/v1/translate/<entitySlug>/<project_name>`. It is the one
route that does not use the user's login: it accepts the project's API key as
`Authorization: Bearer wh_...` or `?api_key=wh_...`, or no key at all when the
project has none.

Roles:

| Role | Can do |
|---|---|
| owner | Everything, including members, invitations, and deleting the entity |
| manager | Edit the entity; create, change and delete projects, API keys, languages and dictionary terms |
| member | Read only |

## Workflow: first-time setup

1. `get_current_user` -> confirm which account the connection acts as.
2. `list_entities` -> every user has a personal entity. For a team, create an
   organization: `create_entity({ displayName })` (the caller becomes owner).
3. `create_project({ entitySlug, project_name, display_name, instructions?,
   default_source_language?, default_target_languages?, ip_allowlist? })`.
   - `project_name`: lowercase letters, digits, hyphens; it becomes part of
     the public URL, so choose it to last.
   - `instructions`: what the product is, who reads it, tone, and wording
     rules. This has more effect on quality than anything else.
   - The default languages and `ip_allowlist` can only be set at creation;
     `update_project` does not change them.
4. `set_project_languages({ entitySlug, projectId, languages: "en,de,ja" })`
   with codes from `list_available_languages`. This replaces the whole
   selection.
5. For use from code or CI: `generate_project_api_key` and give the user the
   key together with the translate URL above. Until a key is generated the
   URL is open to anyone who knows it (rate limits still apply).
6. Add product terms to the dictionary (`whisperly-translate` skill).

## Workflow: rotate or remove a project API key

- `generate_project_api_key` on a project that already has a key replaces it;
  the old key stops working at once. Confirm first, then tell the user every
  place that needs the new key.
- `delete_project_api_key` makes the translate URL open. Confirm first.

## Workflow: change a project

- `update_project` changes `project_name`, `display_name`, `description`,
  `instructions`, `is_active`. Only passed fields change; a field cannot be
  cleared to empty through it.
- Renaming `project_name` (or the entity slug via `update_entity` with
  `newEntitySlug`) changes the public translate URL. Confirm first.
- `is_active: false` switches the translate URL off (404) without deleting
  anything; prefer it to `delete_project`, which is irreversible and removes
  the dictionary and usage history too.

## Workflow: team

1. `list_entity_members({ entitySlug })` and `list_entity_invitations`.
2. `invite_member({ entitySlug, email, role })`. An email is sent when the
   server has email delivery configured; the returned `token` is what the
   invitee accepts with.
3. The invitee, signed in with that email: `list_my_invitations`, then
   `accept_invitation({ token })` or `decline_invitation({ token })`.
4. `update_member_role` (manager or member; ownership cannot be assigned) and
   `remove_entity_member` take `memberId` = the member's `userId` from
   `list_entity_members`.
5. `renew_invitation` gives a pending invitation a fresh 14 days and sends
   the email again; `cancel_invitation` withdraws it.

Member and invitation management needs the owner role and is not available
in a personal entity.

## Workflow: usage and limits

- `get_analytics({ entitySlug, start_date?, end_date?, project_id? })`:
  requests, strings, characters and success rate, in total, per project and
  per day. Default period: the last 30 days.
- `get_rate_limits({ rateLimitUserId: entitySlug })`: the entity's tier, its
  hourly/daily/monthly limits (null = unlimited) and current usage, plus all
  tiers. `get_rate_limit_history` adds past periods (`hour`, `day`, `month`).
  The argument is called `rateLimitUserId` but takes the entity slug.
- Limits belong to the entity, not the user. Plans are purchased in the
  Whisperly web app; there is no tool that changes a subscription.

## Gotchas

- 403 "Your role does not have permission to create projects" on any write to
  a project, its languages, key or dictionary: the caller is a `member` there.
  An owner must raise the role.
- Tools take the project `id` (UUID) as `projectId`; only `translate` takes
  `project_name`.
- Entity slugs are 8 to 12 lowercase letters or digits and globally unique.
- `get_user_settings` / `update_user_settings` are legacy per-user settings
  (`organization_name`, `organization_path`); they do not rename an entity and
  do not affect translate URLs.
- `delete_entity`, `delete_project`, `delete_dictionary_term`, replacing or
  removing an API key, and removing a member cannot be undone. State what will
  be lost and get a clear yes before calling them.
- `list_projects` and `get_project` return the API key in clear text. Do not
  echo it unless the user asks.

## MCP server used

The **Whisperly** MCP server at `{{MCP_URL}}`, served by the Whisperly API
itself; nothing runs locally and there is nothing to configure. On first use
the client opens a browser page where the user signs in to Whisperly and
approves the connection; after that the tools act as that user, with exactly
that user's roles. If the tools are missing, the server is not connected: ask
the user to enable the Whisperly plugin (or add `{{MCP_URL}}` as an HTTP MCP
server) and stop.

| Group | Tools |
|---|---|
| Identity | `get_current_user`, `get_user_subscription`, `get_user_settings`, `update_user_settings` |
| Entities | `list_entities`, `create_entity`, `get_entity`, `update_entity`, `delete_entity` |
| Members | `list_entity_members`, `update_member_role`, `remove_entity_member` |
| Invitations | `list_entity_invitations`, `invite_member`, `renew_invitation`, `cancel_invitation`, `list_my_invitations`, `accept_invitation`, `decline_invitation` |
| Projects | `list_projects`, `get_project`, `create_project`, `update_project`, `delete_project`, `generate_project_api_key`, `delete_project_api_key` |
| Languages | `list_available_languages`, `get_project_languages`, `set_project_languages` |
| Dictionary | `list_dictionary_terms`, `find_dictionary_term`, `save_dictionary_term`, `update_dictionary_term`, `delete_dictionary_term` |
| Translation | `translate` |
| Usage | `get_analytics`, `get_rate_limits`, `get_rate_limit_history` |
| Health | `check_api_health`, `get_api_info` |
