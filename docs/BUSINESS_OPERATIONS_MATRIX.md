# Business Operations Matrix (Release 06)

## Preparation Task Workflow (`operationsAndVisitServiceV6.ts`)
- Legal statuses: `PENDING → ASSIGNED → IN_PROGRESS → READY → DELIVERED`, or `CANCELLED` (from unfulfilled states only).
- **Reschedule sync:** `syncPreparationTasksOnReschedule` updates `dueAt` for unfulfilled tasks without altering `DELIVERED` tasks.
- **Cancel sync:** `syncPreparationTasksOnCancel` cancels unfulfilled tasks while preserving `DELIVERED` tasks in the audit trail.

## Operational Station Queues (Live in `OperationsCommandCenterPage.tsx`)
| Station Queue | Source Item Types | Key Controls |
| --- | --- | --- |
| `COFFEE_BAR` | Coffee / espresso / tea / bakery F&B | Mark `ASSIGNED`, `IN_PROGRESS`, `READY`, `DELIVERED` |
| `KITCHEN` | Dining / restaurant F&B | Kitchen queue + preparation workflow |
| `TREATMENT_ROOM` | Spa / wellness / service packages | Therapist/room scheduling & fulfillment |
| `VEHICLE_HANDOVER` | Motorbike / car rentals | Interval conflict check, separate deposit liability |
| `EQUIPMENT_HANDOVER` | Sports / rental gear | Authoritative quantity capacity & return tracking |
| `TOUR_DEPARTURE` | Local tours, workshops, tickets | Exact seat/departure capacity tracking |
| `FRONT_DESK` | Stays, events, retail, table check-ins | Arrivals, walk-in queue, role-gated refunds |

## Security & Role Guards
- Client-side DEMO role selector enforces UX separation (`CUSTOMER` cannot release expired holds or transition preparation tasks).
- Domain state machines enforce explicit actor validation (`MISSING_ACTOR_CONTEXT`) without silent escalation to `ADMIN`.
