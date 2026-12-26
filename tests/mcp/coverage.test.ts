/**
 * The MCP server must cover the API, route for route.
 *
 * This is what enforces "when the API changes, the MCP server changes with
 * it": a route added without a tool, or a tool left pointing at a route that
 * was renamed or removed, fails here. Fix it by updating the tool in
 * `src/mcp/tools/`, not by growing `ignore`.
 *
 * `src/app.ts` is the real application (`src/index.ts` only adds the database
 * init and the listener), so this reads the route table production serves.
 */

import { describe, expect, test } from "vitest";
import {
  assertRouteCoverage,
  checkRouteCoverage,
  listAppRoutes,
  MCP_OWN_ROUTES,
} from "@sudobility/mcp_service/testing";
import { app } from "../../src/app";
import { mcpTools } from "../../src/mcp";

/** The API's own routes: everything served except what the MCP package mounts. */
function apiRoutes(): string[] {
  return listAppRoutes(app).filter(route => {
    const path = route.slice(route.indexOf(" ") + 1);
    return !MCP_OWN_ROUTES.some(pattern => pattern.test(path));
  });
}

describe("MCP route coverage", () => {
  test("has a tool for every route, and no tool for a route that is gone", () => {
    // Guard against a vacuous pass if route listing ever stops working.
    expect(apiRoutes().length).toBeGreaterThanOrEqual(40);
    // Every entry in `ignore` needs a comment saying why. There are none:
    // every route, including the public translate route, has a tool.
    assertRouteCoverage(app, mcpTools, { ignore: [] });
    expect(checkRouteCoverage(app, mcpTools)).toEqual({
      missing: [],
      stale: [],
    });
  });

  test("wraps each route with exactly one tool", () => {
    const declared = mcpTools.routes();
    expect(new Set(declared).size).toBe(declared.length);
    expect(declared.length).toBe(apiRoutes().length);
    expect(mcpTools.list().length).toBe(apiRoutes().length);
  });

  test("gives every tool and every input field a description", () => {
    for (const tool of mcpTools.list()) {
      expect(tool.description.length, tool.name).toBeGreaterThan(20);
      for (const [field, schema] of Object.entries(tool.input ?? {})) {
        expect(
          (schema as { description?: string }).description,
          `${tool.name}.${field}`
        ).toBeTruthy();
      }
    }
  });

  test("mounts the MCP endpoints", () => {
    const paths = new Set(listAppRoutes(app));
    for (const route of [
      "POST /mcp",
      "GET /mcp/info",
      "GET /mcp/plugin.zip",
      "GET /.well-known/oauth-authorization-server",
      "POST /oauth/token",
    ]) {
      expect(paths.has(route), route).toBe(true);
    }
  });
});
