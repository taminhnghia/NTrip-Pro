# Known Limitations (Mega Implementation Release 03)

1. **Non-atomic cross-supplier checkout**: `atomicAcrossSuppliers = false`. Each venue in a multi-venue cart receives an independent supplier order; true distributed saga/2PC requires a backend orchestrator.
2. **Client-side DEMO persistence**: Data lives in browser IndexedDB (`ntrip_pro_db`) and is not synced across devices or browsers. `BroadcastChannel` notifies sibling tabs of revision changes but does not enforce multi-tab transactional locks.
3. **Simulated financials & FX**: `VND` is canonical. `USD`, `CNY`, and `JPY` use static simulated DEMO conversion rates. No real payments, bank payouts, tax e-invoices, or commercial billing exist.
4. **No real external auth/RBAC**: Demo guards and 9 role workspaces demonstrate UX segregation only and do not protect sensitive server data.
5. **Local AI only**: Navi Pro V3 uses strictly deterministic `RULE_BASED_LOCAL` logic; no paid LLM API calls are made.
6. **Custom domains & maps**: Custom domain provisioning, embed widget auth, and Nearby map distances are local interface placeholders/synthetic demo data.
7. **Browser smoke testing**: No headless Playwright/Chromium binary was invoked in this environment; verification relies on `tsc --noEmit`, `vite build`, `check:i18n`, and Vitest unit/integration suites.
8. **Pre-existing Vite config warning**: `__dirname` in `vite.config.ts:22:40` emits a benign future-default native loader warning.
9. **Baseline version retained**: `package.json` and `src/config/app.ts` remain at `1.8.0` pending manual browser QA sign-off before bumping to `1.9.0`.
