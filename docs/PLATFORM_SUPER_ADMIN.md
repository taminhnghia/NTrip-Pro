# Platform Super Admin V3

- **File**: `src/pages/mega/CommercialAndAdminV3Page.tsx`
- **Route**: `/:locale/app/super-admin-v3`
- **Existing Reuse**: `AdminPortalPage.tsx`, `AdminConfigCenterPage.tsx`, `DistributionCenterPage.tsx` preserved intact.

## Capabilities
- **15-Bucket Financial Integrity V3 Reconciliation**: Live balances and expected-vs-actual variance status.
- **Storefront Moderation**: Approve/Suspend venue storefronts with audit trail entries (`release03.adminAuditLogs`).
- **Feature Flags with Hard Safety Locks**: Toggle Release 03 DEMO flags while keeping `realPaymentsLockedFalse: false` and `realNotificationsLockedFalse: false`.
- **9 Role Workspaces**: UX preview across Owner, Branch Manager, Receptionist, Cashier, Service Staff, Warehouse, Finance, Partner, and Group Admin with explicit disclaimer that client-side DEMO roles are NOT production backend authorization.
- **Overdue Hold Sweep**: Button invoking `expireHoldsV3()`.
- **Navi Pro V3 (`RULE_BASED_LOCAL`)**: Deterministic insights grounded strictly in live DEMO data.
