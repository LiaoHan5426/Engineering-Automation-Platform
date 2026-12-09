# End-to-End Verification

Run real Host Web E2E suites (requires built frontend and `PLAYWRIGHT_BROWSERS_PATH`):

```bash
PLAYWRIGHT_BROWSERS_PATH=C:/Users/LH/AppData/Local/ms-playwright vp -C frontend test run --config vitest.web.config.ts apps/web/tests/plugin-config.e2e.ts apps/web/tests/home-whale.e2e.ts apps/web/tests/session-replay-portable.e2e.ts
```
