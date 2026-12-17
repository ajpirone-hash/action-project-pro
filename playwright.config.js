const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'tests',
  timeout: 30000,
  retries: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'node tests/serve.js', url: 'http://localhost:4173/index.html', reuseExistingServer: true },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true } },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
