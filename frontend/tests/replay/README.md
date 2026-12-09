# Replay Verification

Run recorded session replay and recovery suites against the real DSH Host:

```bash
PLAYWRIGHT_BROWSERS_PATH=C:/Users/LH/AppData/Local/ms-playwright vp -C frontend test run --config vitest.web.config.ts apps/web/tests/session-replay-portable.e2e.ts
```
