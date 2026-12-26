import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    // Database-backed suites are never collected here. This is what keeps CI
    // off a database — not a runtime skip inside the tests.
    exclude: ["**/node_modules/**", "**/dist/**", "**/*.db.test.ts"],
    deps: {
      interopDefault: true,
    },
    server: {
      deps: {
        inline: [
          "@sudobility/mcp_service",
          "@sudobility/subscription_service",
        ],
      },
    },
  },
  resolve: {
    alias: {
      "@sudobility/ratelimit_service": new URL(
        "./tests/__mocks__/ratelimit_service.ts",
        import.meta.url
      ).pathname,
      "@sudobility/auth_service": new URL(
        "./tests/__mocks__/auth_service.ts",
        import.meta.url
      ).pathname,
      "@sudobility/entity_service": new URL(
        "./tests/__mocks__/entity_service.ts",
        import.meta.url
      ).pathname,
    },
  },
});
