import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3100" },
  webServer: {
    command: "npm run build && npm run start -- --port 3100",
    url: "http://localhost:3100/en",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
