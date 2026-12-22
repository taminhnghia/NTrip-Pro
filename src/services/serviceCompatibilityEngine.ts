import type { ServiceCompatibilityRule } from '../types/multiService';

export interface CompatibilityValidationResult {
  valid: boolean;
  hasCycle: boolean;
  orderedServiceIds: string[];
  errors: string[];
  parallelAllowedPairs: Array<[string, string]>;
  sameEmployeePairs: Array<[string, string]>;
  differentEmployeePairs: Array<[string, string]>;
  sameRoomPairs: Array<[string, string]>;
  dedicatedRoomServiceIds: string[];
  minWaitIntervals: Map<string, number>; // key: "A->B"
  prepRecoveryIntervals: Map<string, number>; // key: "A->B"
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Check if two services are explicitly permitted to run in parallel.
 * Never assumes parallel compatibility without explicit rule approval.
 */
export function canServicesRunInParallel(
  serviceIdA: string,
  serviceIdB: string,
  rules: ServiceCompatibilityRule[]
): boolean {
  if (serviceIdA === serviceIdB) return false;
  const active = rules.filter((r) => r.active);
  const blocks = active.some(
    (r) =>
      (r.kind === 'CANNOT_RUN_PARALLEL' || r.kind === 'MUST_BEFORE' || r.kind === 'MUST_AFTER' || r.kind === 'DEDICATED_ROOM') &&
      ((r.serviceIdA === serviceIdA && r.serviceIdB === serviceIdB) ||
        (r.serviceIdA === serviceIdB && r.serviceIdB === serviceIdA))
  );
  if (blocks) return false;
  return active.some(
    (r) =>
      r.kind === 'CAN_RUN_PARALLEL' &&
      ((r.serviceIdA === serviceIdA && r.serviceIdB === serviceIdB) ||
        (r.serviceIdA === serviceIdB && r.serviceIdB === serviceIdA))
  );
}

/**
 * Detect directed cycles in MUST_BEFORE / MUST_AFTER precedence graph using DFS.
 */
export function detectDependencyCycle(
  serviceIds: string[],
  rules: ServiceCompatibilityRule[]
): { hasCycle: boolean; cyclePath: string[] } {
  const selected = new Set(serviceIds);
  const adj = new Map<string, string[]>();
  for (const id of serviceIds) adj.set(id, []);

  for (const r of rules) {
    if (!r.active) continue;
    if (!selected.has(r.serviceIdA) || !selected.has(r.serviceIdB)) continue;
    if (r.kind === 'MUST_BEFORE') {
      adj.get(r.serviceIdA)?.push(r.serviceIdB);
    } else if (r.kind === 'MUST_AFTER') {
      adj.get(r.serviceIdB)?.push(r.serviceIdA);
    }
  }

  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=visited
  const stack: string[] = [];

  function dfs(node: string): string[] | null {
    state.set(node, 1);
    stack.push(node);
    for (const nxt of adj.get(node) ?? []) {
      const s = state.get(nxt) ?? 0;
      if (s === 1) {
        const idx = stack.indexOf(nxt);
        return [...stack.slice(idx), nxt];
      }
      if (s === 0) {
        const found = dfs(nxt);
        if (found) return found;
      }
    }
    stack.pop();
    state.set(node, 2);
    return null;
  }

  for (const id of serviceIds) {
    if ((state.get(id) ?? 0) === 0) {
      const cycle = dfs(id);
      if (cycle) return { hasCycle: true, cyclePath: cycle };
    }
  }
  return { hasCycle: false, cyclePath: [] };
}

/**
 * Topological sort respecting MUST_BEFORE / MUST_AFTER rules while preserving preferred order.
 */
export function topologicalOrderServices(
  serviceIds: string[],
  rules: ServiceCompatibilityRule[]
): { ok: boolean; ordered: string[]; cyclePath: string[] } {
  const cycle = detectDependencyCycle(serviceIds, rules);
  if (cycle.hasCycle) {
    return { ok: false, ordered: serviceIds, cyclePath: cycle.cyclePath };
  }

  const selected = new Set(serviceIds);
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  const priority = new Map<string, number>();

  serviceIds.forEach((id, idx) => {
    inDegree.set(id, 0);
    adj.set(id, []);
    if (!priority.has(id)) priority.set(id, idx);
  });

  const seenEdges = new Set<string>();
  for (const r of rules) {
    if (!r.active) continue;
    if (!selected.has(r.serviceIdA) || !selected.has(r.serviceIdB)) continue;
    let from = '';
    let to = '';
    if (r.kind === 'MUST_BEFORE') {
      from = r.serviceIdA;
      to = r.serviceIdB;
    } else if (r.kind === 'MUST_AFTER') {
      from = r.serviceIdB;
      to = r.serviceIdA;
    } else {
      continue;
    }
    const ek = `${from}->${to}`;
    if (seenEdges.has(ek)) continue;
    seenEdges.add(ek);
    adj.get(from)?.push(to);
    inDegree.set(to, (inDegree.get(to) ?? 0) + 1);
  }

  const ready: string[] = Array.from(selected).filter((id) => (inDegree.get(id) ?? 0) === 0);
  const result: string[] = [];

  while (ready.length > 0) {
    ready.sort((a, b) => (priority.get(a) ?? 0) - (priority.get(b) ?? 0));
    const current = ready.shift()!;
    result.push(current);
    for (const nxt of adj.get(current) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) ready.push(nxt);
    }
  }

  return { ok: true, ordered: result, cyclePath: [] };
}

/**
 * Full compatibility validation for a set of selected services.
 */
export function validateServiceCombination(
  serviceIds: string[],
  rules: ServiceCompatibilityRule[]
): CompatibilityValidationResult {
  const uniqueIds = Array.from(new Set(serviceIds));
  const errors: string[] = [];
  const parallelAllowedPairs: Array<[string, string]> = [];
  const sameEmployeePairs: Array<[string, string]> = [];
  const differentEmployeePairs: Array<[string, string]> = [];
  const sameRoomPairs: Array<[string, string]> = [];
  const dedicatedRoomSet = new Set<string>();
  const minWaitIntervals = new Map<string, number>();
  const prepRecoveryIntervals = new Map<string, number>();

  const topo = topologicalOrderServices(uniqueIds, rules);
  if (!topo.ok) {
    errors.push(`Cyclic service dependency detected: ${topo.cyclePath.join(' → ')}`);
  }

  const active = rules.filter(
    (r) => r.active && uniqueIds.includes(r.serviceIdA) && uniqueIds.includes(r.serviceIdB)
  );

  // Check conflicting parallel vs non-parallel
  const parallelSet = new Set<string>();
  const blockedSet = new Set<string>();
  for (const r of active) {
    const pk = pairKey(r.serviceIdA, r.serviceIdB);
    if (r.kind === 'CAN_RUN_PARALLEL') {
      parallelSet.add(pk);
      parallelAllowedPairs.push([r.serviceIdA, r.serviceIdB]);
    } else if (r.kind === 'CANNOT_RUN_PARALLEL') {
      blockedSet.add(pk);
    } else if (r.kind === 'SAME_EMPLOYEE') {
      sameEmployeePairs.push([r.serviceIdA, r.serviceIdB]);
    } else if (r.kind === 'DIFFERENT_EMPLOYEE') {
      differentEmployeePairs.push([r.serviceIdA, r.serviceIdB]);
    } else if (r.kind === 'SAME_ROOM') {
      sameRoomPairs.push([r.serviceIdA, r.serviceIdB]);
    } else if (r.kind === 'DEDICATED_ROOM') {
      dedicatedRoomSet.add(r.serviceIdA);
      dedicatedRoomSet.add(r.serviceIdB);
    } else if (r.kind === 'MIN_WAIT_INTERVAL') {
      minWaitIntervals.set(`${r.serviceIdA}->${r.serviceIdB}`, r.intervalMinutes ?? 0);
    } else if (r.kind === 'PREP_RECOVERY_INTERVAL') {
      prepRecoveryIntervals.set(`${r.serviceIdA}->${r.serviceIdB}`, r.intervalMinutes ?? 0);
    }
  }

  for (const pk of parallelSet) {
    if (blockedSet.has(pk)) {
      errors.push(`Conflicting compatibility rules for pair ${pk}: marked both parallel and non-parallel.`);
    }
  }

  // Check same vs different employee conflict
  for (const [a, b] of sameEmployeePairs) {
    if (differentEmployeePairs.some(([x, y]) => pairKey(a, b) === pairKey(x, y))) {
      errors.push(`Conflicting staff rules for ${a} and ${b}: requires both same and different employee.`);
    }
  }

  return {
    valid: errors.length === 0,
    hasCycle: !topo.ok,
    orderedServiceIds: topo.ordered,
    errors,
    parallelAllowedPairs,
    sameEmployeePairs,
    differentEmployeePairs,
    sameRoomPairs,
    dedicatedRoomServiceIds: Array.from(dedicatedRoomSet),
    minWaitIntervals,
    prepRecoveryIntervals,
  };
}
