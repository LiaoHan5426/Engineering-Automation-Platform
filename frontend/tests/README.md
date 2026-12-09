# Test Suites Overview (`frontend/tests/`)

Organized per architecture section 06 (`contract / replay / visual / e2e`):

- `contract/`: Slot / Component Factory / Store adapter & repository layout boundary checks.
- `replay/`: Recorded session and streaming replay verification (`vp -C frontend run test:web`).
- `visual/`: CSS token, elevation, radius, and v1 visual parity checks.
- `e2e/`: Real Host Playwright browser and CLI/Desktop E2E suites (`vitest.web.config.ts`, `vitest.e2e.config.ts`).
