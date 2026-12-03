import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'tests/browser',timeout:90_000,workers:1,retries:process.env.CI?1:0,
  use:{
    baseURL:process.env.APP_URL||'http://127.0.0.1:4187',
    channel:process.env.CHROME_CHANNEL||undefined,
    viewport:{width:960,height:680},reducedMotion:'reduce',
    launchOptions:{args:process.env.CI?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]},
    screenshot:'only-on-failure',
  },
  webServer:process.env.APP_URL?undefined:{
    command:'npm run preview -- --host 127.0.0.1 --port 4187 --strictPort',
    url:'http://127.0.0.1:4187',reuseExistingServer:!process.env.CI,
  },
});
