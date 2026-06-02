const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: 1,
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'unit',
      testMatch: /tests\/unit\/.*.spec\.js/,
    },
    {
      name: 'api',
      testMatch: /tests\/api\/.*.spec\.js/,
    },
    {
      name: 'e2e',
      testMatch: /tests\/e2e\/.*.spec\.js/,
      use: { browserName: 'chromium' },
    },
  ],
  reporter: [['html', { open: 'never' }], ['list']],
});