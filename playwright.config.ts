import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 20000,
  use: { baseURL: 'http://127.0.0.1:43871', timezoneId: 'Europe/Amsterdam', trace: 'retain-on-failure' },
  webServer: {
    // The test preview is independent of the interactive preview on 43169.
    command: 'npm run preview -- --host 127.0.0.1 --port 43871 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:43871',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'iphone',
      use: { ...devices['iPhone 14'], browserName: 'webkit', launchOptions: { timeout: 12000 } },
    },
  ],
})
