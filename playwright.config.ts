import { defineConfig, devices } from "@playwright/test";

// Tests run against the static files exactly as they are served.
// In a sandbox with a pre-installed browser, set PW_CHROMIUM_PATH to use it.
const PORT = 3200;
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  webServer: {
    command: `python3 -m http.server ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } } },
    { name: "phone", use: { ...devices["Pixel 7"], launchOptions: { executablePath } } },
    { name: "small-phone", use: { ...devices["Pixel 7"], viewport: { width: 320, height: 640 }, launchOptions: { executablePath } } },
  ],
});
