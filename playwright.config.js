import { defineConfig } from '@playwright/test';

// Browser tests of the built site (npm run build first). Software WebGL is slow, hence the long timeouts.
export default defineConfig({
  testDir: 'e2e',
  timeout: 480_000,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
