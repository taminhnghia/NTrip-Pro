# NTrip Pro — Known Limitations (`DEMO` / Vercel First)

1. **Local Persistence Only**: All data is persisted in browser IndexedDB (`ntrip_pro_db`) via non-destructive migrations. There is no real-time multi-device sync or cloud database active in `DEMO` mode.
2. **Client-Side Concurrency**: Resource allocation and idempotency keys operate deterministically within the browser session; distributed multi-user race protection requires backend database transactions in `PRODUCTION`.
3. **Simulated Integrations**: Payments, deposits, refunds, SMS/email/Zalo notifications, and e-invoicing are strictly simulated. No commercial transactions are executed.
4. **Deterministic Local Assistant**: Navi Pro (`answerMultiServiceNaviQuery`) is labeled `RULE_BASED_LOCAL` and performs local keyword/rule evaluation rather than calling external LLMs.
5. **Authentication**: Role switching and accounts are demonstration-only. Production OAuth/JWT verification is disabled in `DEMO` and `STAGING`.
6. **Build Warning**: Vite emits a benign warning about `__dirname` in `vite.config.ts:22:40`.
