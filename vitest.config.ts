import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // The warehouse is in Auckland and the server used to run in Dublin, which
    // is how half the date problems in this codebase got found. Pinning it here
    // means a test that passes on your laptop passes on everyone's.
    env: { TZ: "Pacific/Auckland" },
  },
});
