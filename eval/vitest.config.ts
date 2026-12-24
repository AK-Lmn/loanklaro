import { defineConfig } from 'vitest/config'

// Calls the real AI, so it only runs with "npm run eval". The scores must print even when it passes.
export default defineConfig({
  test: { include: ['eval/**/*.eval.ts'], silent: false, disableConsoleIntercept: true },
})
