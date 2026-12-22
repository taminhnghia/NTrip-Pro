# NTrip Pro — Service Compatibility Engine

Implemented in `src/services/serviceCompatibilityEngine.ts`.

## Supported Rule Kinds (10)
- `CAN_RUN_PARALLEL`
- `CANNOT_RUN_PARALLEL`
- `MUST_BEFORE`
- `MUST_AFTER`
- `SAME_EMPLOYEE`
- `DIFFERENT_EMPLOYEE`
- `SAME_ROOM`
- `DEDICATED_ROOM`
- `MIN_WAIT_INTERVAL`
- `PREP_RECOVERY_INTERVAL`

## Safety Checks
- **Explicit Parallel Approval**: `canServicesRunInParallel` returns `false` unless an active `CAN_RUN_PARALLEL` rule exists and no blocking rule (`CANNOT_RUN_PARALLEL`, `MUST_BEFORE`, `MUST_AFTER`, `DEDICATED_ROOM`) applies.
- **Cycle Detection**: `detectDependencyCycle` performs 3-state DFS across `MUST_BEFORE` / `MUST_AFTER` edges and returns the exact `cyclePath`.
- **Topological Ordering**: `topologicalOrderServices` computes deterministic precedence order while preserving user preference on ties.
- **Conflicting Rule Detection**: Rejects pairs marked both parallel and non-parallel, or both `SAME_EMPLOYEE` and `DIFFERENT_EMPLOYEE`.
