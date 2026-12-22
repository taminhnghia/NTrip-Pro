# Commercial Model Preparation (Simulated)

- **Files**: `src/services/affiliateAndCommercialService.ts`, `src/pages/mega/CommercialAndAdminV3Page.tsx`
- **Route**: `/:locale/app/commercial-plans`

## 5 Simulated Plans
| Plan | Monthly Fee (VND) | Venues | Business Units | Staff | Marketplace Comm | Booking Fee |
|---|---|---|---|---|---|---|
| Free | 0 | 1 | 2 | 5 | 12% | 5,000 ₫ |
| Starter | 299,000 | 2 | 6 | 20 | 9% | 3,000 ₫ |
| Business | 799,000 | 5 | 20 | 60 | 7% | 0 ₫ |
| Professional | 1,699,000 | 15 | 60 | 200 | 5% | 0 ₫ |
| Enterprise | Custom | ∞ | ∞ | ∞ | 3% | 0 ₫ |

## Status
- Entitlement checks implemented via `checkPlanEntitlement`.
- Subscription switches mutate local `release03.subscription` (`status: 'ACTIVE_DEMO'`) and append an audit log.
- Zero real billing, invoicing, or credit card charging is enabled.
