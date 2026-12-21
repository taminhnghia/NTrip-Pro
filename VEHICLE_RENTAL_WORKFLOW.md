# Vehicle Rental Workflow (v1.4.0)

16-status lifecycle: `DRAFT` → `HELD` → `PENDING_CONFIRMATION` → `CONFIRMED` → `READY_FOR_HANDOVER` → `HANDED_OVER` → `IN_USE` → `RETURN_OVERDUE` → `RETURNED` → `INSPECTED` → `SETTLED` → `COMPLETED` (plus `CANCELLED`, `REJECTED`, `DISPUTED`, `NO_SHOW`).

Includes hybrid internal+partner allocation (`allocateHybridFleet`), handover/return checklists, automatic hourly late fees, before/after comparison, and damage dispute resolution at `/:locale/app/vehicle-rentals`, `/:locale/app/vehicle-handover`, and `/:locale/app/vehicle-returns`.
