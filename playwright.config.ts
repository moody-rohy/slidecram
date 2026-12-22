import { defineConfig, devices } from "@playwright/test";

const PORT = 3123;
const SUPABASE_PORT = 54331;
const GEMINI_PORT = 54332;

/** Runs the built app (`npm run build` first) against stand-ins for Supabase and Gemini. */
export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    serviceWorkers: "block",
    trace: "retain-on-failure",
    // PW_CHANNEL=msedge or chrome uses a browser you already have.
    channel: process.env.PW_CHANNEL,
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL } },
  ],
  webServer: [
    {
      command: "node e2e/fakes.mjs",
      url: `http://127.0.0.1:${GEMINI_PORT}`,
      env: { SUPABASE_PORT: String(SUPABASE_PORT), GEMINI_PORT: String(GEMINI_PORT) },
    },
    {
      command: `npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}/about`,
      // Set here so a real .env.local is never used by the test.
      env: {
        SUPABASE_URL: `http://127.0.0.1:${SUPABASE_PORT}`,
        SUPABASE_SERVICE_ROLE_KEY: "fake",
        GEMINI_API_KEY: "fake",
        GOOGLE_GEMINI_BASE_URL: `http://127.0.0.1:${GEMINI_PORT}`,
      },
    },
  ],
});
