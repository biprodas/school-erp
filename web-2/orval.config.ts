import { defineConfig } from "orval"

/**
 * Generates the typed API client (`npm run api:generate`) from the
 * backend's OpenAPI document, which `npm run openapi` writes in `backend/`
 * (doc/frontend-architecture.md 3.7). Request functions and TanStack Query
 * hooks, one file per Swagger tag, go through `orvalFetch` (envelope,
 * `ApiError`, the BFF). The output is committed, so builds don't need it.
 */
export default defineConfig({
  api: {
    input: { target: "../backend/openapi.json" },
    output: {
      mode: "tags",
      target: "src/api/generated/endpoints.ts",
      schemas: "src/api/generated/model",
      client: "react-query",
      httpClient: "fetch",
      clean: true,
      override: {
        mutator: { path: "src/lib/api/orval-fetch.ts", name: "orvalFetch" },
        // `orvalFetch` returns the payload, not `{ data, status, headers }`.
        fetch: { includeHttpResponseReturnType: false },
      },
    },
  },
})
