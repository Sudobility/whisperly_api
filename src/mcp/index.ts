/**
 * @fileoverview Whisperly's MCP server
 * @description Served by this API at `/mcp` (@sudobility/mcp_service). Every
 * tool wraps one route and calls it in-process with the caller's credential,
 * so the MCP surface is the REST API, nothing more.
 *
 * KEEP THE TOOLS IN SYNC WITH THE ROUTES: `tests/mcp/coverage.test.ts` fails
 * when a route has no tool or a tool names a route that is gone.
 *
 * Two ways in:
 *  - OAuth: the client sends the user to the web app to approve, and then acts
 *    as that user (the same reach as a Firebase ID token).
 *  - A project API key (`Authorization: Bearer wh_...`) is passed straight
 *    through, for headless use. It only opens what it opens on the REST API:
 *    the public translate route of the project it belongs to.
 */

import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import {
  createMcpService,
  createPgOAuthStore,
  createToolRegistry,
  drizzleRunner,
  type AppFetch,
} from "@sudobility/mcp_service";
import pkg from "../../package.json" with { type: "json" };
import { db } from "../db";
import { getEnv } from "../lib/env-helper";
import { verifyIdToken } from "../services/firebase";
import { mcpToolSpecs } from "./tools";

/** PostgreSQL schema holding `mcp_oauth_{clients,requests,tokens}`. */
export const MCP_OAUTH_SCHEMA = "whisperly";

/** Production web app origin, used when APP_URL is unset. */
const DEFAULT_APP_URL = "https://whisperly.io";

export const mcpTools =
  createToolRegistry("Whisperly API").addAll(mcpToolSpecs);

let appFetch: AppFetch | undefined;

/** Called once by `app.ts` with the root app's fetch. */
export function setMcpAppFetch(fetch: AppFetch): void {
  appFetch = fetch;
}

/** A project API key as the bearer token, the form the translate route accepts. */
const PROJECT_KEY_BEARER = /^Bearer wh_/;

export const mcp = createMcpService({
  name: "whisperly",
  title: "Whisperly",
  version: pkg.version,
  description:
    "Whisperly is a localization platform: translation projects with per-project dictionaries (glossaries) that keep product terms consistent across languages. These tools manage workspaces, projects, dictionaries and languages, translate text, and read usage and rate limits.",
  instructions:
    "Start with list_entities to find the workspace (entity slug) to work in. " +
    "Hierarchy: entity -> projects -> dictionary terms and languages. " +
    "To translate, call translate with the entity slug and the project's project_name; " +
    "if the project has an API key (the api_key field of get_project), pass it as api_key. " +
    "Add dictionary terms before translating when product names or fixed wording must stay consistent.",
  fetch: () => {
    if (!appFetch) throw new Error("MCP: app fetch not set");
    return appFetch;
  },
  tools: mcpTools,
  publicUrl: getEnv("API_URL"),
  auth: {
    oauth: {
      store: createPgOAuthStore({
        run: drizzleRunner(db, sql),
        schema: MCP_OAUTH_SCHEMA,
      }),
      // The original verifier: approving a connection takes a real login.
      // The route middleware wraps it (src/middleware/firebaseAuth.ts).
      verifyIdToken: token => verifyIdToken(token),
      consentUrl: `${(getEnv("APP_URL") ?? DEFAULT_APP_URL).replace(/\/+$/, "")}/oauth/authorize`,
    },
    passthrough: header =>
      PROJECT_KEY_BEARER.test(header("authorization") ?? ""),
  },
  plugin: {
    description:
      "Whisperly localization: manage translation projects and dictionaries, and translate text with consistent terminology, from Claude.",
    author: { name: "Sudobility", email: "support@sudobility.com" },
    homepage: DEFAULT_APP_URL,
    license: pkg.license,
    skillsDir: resolve(process.cwd(), "skills"),
  },
});
