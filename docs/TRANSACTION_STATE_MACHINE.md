# Transaction State Machine Specification (Release 05)

Implemented in `src/services/domainStateMachineV5.ts` for all 15 `CanonicalItemType15` types.

## 5-Axis Lifecycle Separation
Every transaction derives five independent axes via `deriveFiveAxisLifecycle`:
1. **Booking Axis**: `DRAFT | HELD | CONFIRMED | CANCELLED | EXPIRED | REJECTED`
2. **Financial Axis**: `UNPAID | PARTIALLY_PAID | PAID_SIMULATED | PARTIALLY_REFUNDED | REFUNDED | DEPOSIT_HELD | DEPOSIT_RELEASED`
3. **Service Execution Axis**: `NOT_STARTED | CHECKED_IN | IN_PROGRESS | COMPLETED | NO_SHOW | ABORTED`
4. **Resource Axis**: `UNALLOCATED | HELD | ALLOCATED | IN_USE | RELEASED | CONSUMED`
5. **Entitlement Axis**: `NOT_APPLICABLE | PENDING | ACTIVE | PARTIALLY_USED | EXHAUSTED | REVOKED | EXPIRED`

## Legal Transition Table
| From Status | Allowed Actions → To Status | Explicitly Blocked |
| --- | --- | --- |
| `HELD` | `CONFIRM → CONFIRMED`, `RELEASE_HOLD → RELEASED`, `EXPIRE_HOLD → RELEASED`, `CANCEL → CANCELLED` | `FULFILL`, `REFUND` |
| `CONFIRMED` | `CHECK_IN/START → CONFIRMED`, `FULFILL → FULFILLED`, `CANCEL → CANCELLED`, `REFUND → REFUNDED`, `RELEASE_RESOURCE → RELEASED`, `REVOKE_ENTITLEMENT → CANCELLED` | Duplicate `CONFIRM` |
| `FULFILLED` | `REFUND → REFUNDED`, `PARTIAL_REFUND → FULFILLED` (**preserves completed service & does NOT restore consumed resources**) | `FULFILL` (`DUPLICATE_FULFILL`), `CANCEL`, `RELEASE_HOLD` |
| `CANCELLED` | `REFUND → REFUNDED`, `PARTIAL_REFUND → CANCELLED` | `CONFIRM`, `FULFILL`, `RELEASE_RESOURCE` |
| `RELEASED` | *(terminal)* | `RELEASE_HOLD`/`RELEASE_RESOURCE` (`DUPLICATE_RELEASE`), `CONFIRM`, `FULFILL` |
| `REFUNDED` | *(terminal)* | `CONFIRM`, `FULFILL`, `CANCEL`, duplicate `REFUND` |

## Actor Guards
- `CONFIRM`, `CHECK_IN`, `START`, `FULFILL`, `PARTIAL_FULFILL`, `EXPIRE_HOLD`, `RELEASE_RESOURCE`: `EMPLOYEE | MANAGER | ADMIN`
- `REFUND`, `PARTIAL_REFUND`, `REVOKE_ENTITLEMENT`: `MANAGER | FINANCE | ADMIN`
- `RELEASE_HOLD`, `CANCEL`: `CUSTOMER | EMPLOYEE | MANAGER | ADMIN`
- Cross-venue mutations blocked for non-`ADMIN` actors.
- Every attempted transition (allowed or denied) writes a `DomainTransitionAuditEntry`.
