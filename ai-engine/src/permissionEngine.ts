import {
  Agent,
  PermissionCheckItem,
  PermissionCheckResult,
  PermissionPolicy,
  StructuredActionPlan,
  isValidSolanaPublicKey,
} from '@solagent/shared';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Computes effective daily transaction count, resetting automatically after 24 hours.
 */
export function getEffectiveDailyCount(policy: PermissionPolicy, now: Date = new Date()): number {
  const windowStart = new Date(policy.dailyWindowStart).getTime();
  if (!Number.isFinite(windowStart) || now.getTime() - windowStart >= MS_PER_DAY) {
    return 0;
  }
  return policy.dailyTxCount;
}

/**
 * Deterministic Permission Engine.
 * Independently validates every AI-proposed action against strict security policies.
 */
export function evaluatePermissions(
  agent: Agent,
  policy: PermissionPolicy,
  plan: StructuredActionPlan,
  now: Date = new Date()
): PermissionCheckResult {
  const checks: PermissionCheckItem[] = [];
  const reasons: string[] = [];

  // 1. Agent lifecycle status
  const agentActive = agent.status === 'active';
  checks.push({
    rule: 'Agent Active Status',
    passed: agentActive,
    detail: agentActive
      ? `Agent "${agent.name}" is active.`
      : `Agent "${agent.name}" is currently ${agent.status} and cannot execute actions.`,
  });
  if (!agentActive) {
    reasons.push(`Agent status is "${agent.status}" (must be "active").`);
  }

  // 2. Mandatory human approval gate
  const requiresApproval = policy.requireUserApproval === true;
  checks.push({
    rule: 'Mandatory User Approval',
    passed: requiresApproval,
    detail: requiresApproval
      ? 'Owner wallet signature required before any Solana submission.'
      : 'Security violation: requireUserApproval must be true.',
  });
  if (!requiresApproval) {
    reasons.push('Agent policy violated mandatory user approval invariant.');
  }

  // 3. Policy expiration check
  const notExpired = policy.expiresAt === null || new Date(policy.expiresAt).getTime() > now.getTime();
  checks.push({
    rule: 'Permission Expiration',
    passed: notExpired,
    detail: policy.expiresAt
      ? notExpired
        ? `Permissions valid until ${policy.expiresAt}.`
        : `Permissions expired at ${policy.expiresAt}.`
      : 'No policy expiration configured.',
  });
  if (!notExpired) {
    reasons.push(`Agent permission policy expired on ${policy.expiresAt}.`);
  }

  // 4. Program allowlist check
  const programAllowed = policy.allowedPrograms.includes(plan.targetProgram);
  checks.push({
    rule: 'Allowed Solana Program',
    passed: programAllowed,
    detail: programAllowed
      ? `Target program ${plan.targetProgram} is on the allowlist.`
      : `Target program ${plan.targetProgram} is NOT in allowedPrograms.`,
  });
  if (!programAllowed) {
    reasons.push(`Program ${plan.targetProgram} is not permitted by this agent's policy.`);
  }

  // 5. Instruction allowlist check
  const instructionAllowed = policy.allowedInstructions.includes(plan.instructionType);
  checks.push({
    rule: 'Allowed Instruction Type',
    passed: instructionAllowed,
    detail: instructionAllowed
      ? `Instruction "${plan.instructionType}" is permitted.`
      : `Instruction "${plan.instructionType}" is NOT in allowedInstructions.`,
  });
  if (!instructionAllowed) {
    reasons.push(`Instruction "${plan.instructionType}" is not permitted by this agent's policy.`);
  }

  // 6. Per-transaction lamport limit
  const withinLamportLimit = plan.lamports >= 0 && plan.lamports <= policy.maxLamportsPerTx;
  checks.push({
    rule: 'Per-Transaction Value Limit',
    passed: withinLamportLimit,
    detail: withinLamportLimit
      ? `${plan.lamports} lamports <= cap of ${policy.maxLamportsPerTx} lamports.`
      : `${plan.lamports} lamports exceeds maxLamportsPerTx (${policy.maxLamportsPerTx}).`,
  });
  if (!withinLamportLimit) {
    reasons.push(
      `Requested ${plan.lamports} lamports exceeds limit of ${policy.maxLamportsPerTx} lamports.`
    );
  }

  // 7. Daily activity quota
  const effectiveDailyCount = getEffectiveDailyCount(policy, now);
  const remainingDailyTxs = Math.max(0, policy.maxDailyTxs - effectiveDailyCount);
  const withinDailyQuota = effectiveDailyCount < policy.maxDailyTxs;
  checks.push({
    rule: 'Daily Transaction Quota',
    passed: withinDailyQuota,
    detail: withinDailyQuota
      ? `${effectiveDailyCount}/${policy.maxDailyTxs} daily executions used.`
      : `Daily limit reached (${effectiveDailyCount}/${policy.maxDailyTxs}).`,
  });
  if (!withinDailyQuota) {
    reasons.push(`Daily transaction quota reached (${effectiveDailyCount}/${policy.maxDailyTxs}).`);
  }

  // 8. Scope & target validity guard
  const validScope =
    !plan.outOfScopeDetected &&
    (plan.instructionType !== 'system:transfer' ||
      (Boolean(plan.recipientAddress) && isValidSolanaPublicKey(plan.recipientAddress!)));

  checks.push({
    rule: 'AI Scope & Target Integrity',
    passed: validScope,
    detail: validScope
      ? 'Action parameters passed scope and address integrity validation.'
      : 'Action flagged as out-of-scope or missing valid Solana target address.',
  });
  if (!validScope) {
    reasons.push('Action flagged out-of-scope or failed target address integrity check.');
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    checks,
    remainingDailyTxs,
  };
}
