/**
 * The MCP server as mounted on the real app, without a database: discovery,
 * the sign-in challenge, the plugin download, and tools reaching routes
 * in-process. (The OAuth flow itself needs the `mcp_oauth_*` tables and is
 * covered by @sudobility/mcp_service's own suite.)
 */

import { describe, expect, test } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { app } from "../../src/app";
import { mcpTools } from "../../src/mcp";

const BASE = "http://localhost:3000";

const call = (path: string, init?: RequestInit) =>
  app.fetch(new Request(BASE + path, init));

/** Connect the way a headless client holding a project API key would. */
async function connectWithProjectKey() {
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { authorization: "Bearer wh_0123456789abcdef" } },
    fetch: (input, init) => app.fetch(new Request(input as any, init)),
  });
  const client = new Client({ name: "unit", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

const text = (result: any): string => result.content[0].text;

describe("MCP server", () => {
  test("refuses an unauthenticated client and points it at sign-in", async () => {
    const res = await call("/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      "/.well-known/oauth-protected-resource/mcp"
    );

    const meta = await (
      await call("/.well-known/oauth-authorization-server")
    ).json();
    expect(meta.authorization_endpoint).toMatch(/\/oauth\/authorize$/);
    expect(meta.token_endpoint).toMatch(/\/oauth\/token$/);
  });

  test("does not accept a Firebase-looking bearer token as an MCP session", async () => {
    const res = await call("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer eyJhbGciOiJSUzI1NiJ9.e30.x",
      },
      body: "{}",
    });
    expect(res.status).toBe(401);
  });

  test("describes itself for the web app", async () => {
    const info = (await (await call("/mcp/info")).json()).data;
    expect(info.name).toBe("whisperly");
    expect(info.title).toBe("Whisperly");
    expect(info.auth).toBe("oauth");
    expect(info.mcp_url).toMatch(/\/mcp$/);
    expect(info.tool_count).toBe(mcpTools.list().length);
    expect(info.skills.map((s: any) => s.name).sort()).toEqual([
      "whisperly-projects",
      "whisperly-translate",
    ]);
  });

  test("serves the plugin with the skills and this server's URL", async () => {
    const zip = await call("/mcp/plugin.zip");
    expect(zip.status).toBe(200);
    const bytes = Buffer.from(await zip.arrayBuffer());
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
    // Stored file names are plain bytes in the archive.
    for (const name of [
      "whisperly/.claude-plugin/plugin.json",
      "whisperly/.mcp.json",
      "whisperly/skills/whisperly-translate/SKILL.md",
      "whisperly/skills/whisperly-projects/SKILL.md",
    ]) {
      expect(bytes.includes(name), name).toBe(true);
    }
    // Placeholders are filled in at download time.
    expect(bytes.includes("{{MCP_URL}}")).toBe(false);
  });

  test("lists every tool and calls routes in-process", async () => {
    const client = await connectWithProjectKey();

    const { tools } = await client.listTools();
    expect(tools.map(t => t.name).sort()).toEqual(
      mcpTools
        .list()
        .map(t => t.name)
        .sort()
    );

    // The tool reaches its route in-process with the caller's credential. A
    // project key opens nothing but the translate route, so an authenticated
    // route refuses it exactly as the REST API does. (Chosen because it is
    // answered before any database access: unit tests must not query one.)
    const refused = await client.callTool({
      name: "list_available_languages",
      arguments: {},
    });
    expect(refused.isError).toBe(true);
    expect(text(refused)).toMatch(/Whisperly API error \(HTTP 401\)/);

    // Bad input is stopped by the tool's own schema, before any route runs.
    const invalid = await client.callTool({
      name: "create_project",
      arguments: {
        entitySlug: "acme1234",
        project_name: "Not A Slug",
        display_name: "x",
      },
    });
    expect(invalid.isError).toBe(true);
    expect(text(invalid)).toMatch(/project_name/);

    await client.close();
  });
});
