/**
 * The job lifecycle as a pure, table-driven state machine.
 *
 * This is the single source of truth for which role may move a job from which
 * state to which state. The API, tests and the synopsis "role-by-state
 * transition matrix" are all generated from TRANSITIONS below.
 */

export type JobStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETION_SUBMITTED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED'
  | 'RESOLVED';

export type Role = 'CUSTOMER' | 'PROVIDER' | 'ADMIN';

export type JobAction =
  | 'start'
  | 'submitCompletion'
  | 'confirmCompletion'
  | 'requestRework'
  | 'cancel'
  | 'openDispute'
  | 'resolveDispute';

export interface Transition {
  action: JobAction;
  from: readonly JobStatus[];
  to: JobStatus;
  roles: readonly Role[];
  /** Customer/provider must be a party to this job. Admins act on any job. */
  requiresParty: boolean;
}

export const TRANSITIONS: readonly Transition[] = [
  { action: 'start', from: ['SCHEDULED'], to: 'IN_PROGRESS', roles: ['PROVIDER'], requiresParty: true },
  { action: 'submitCompletion', from: ['IN_PROGRESS'], to: 'COMPLETION_SUBMITTED', roles: ['PROVIDER'], requiresParty: true },
  { action: 'confirmCompletion', from: ['COMPLETION_SUBMITTED'], to: 'COMPLETED', roles: ['CUSTOMER'], requiresParty: true },
  { action: 'requestRework', from: ['COMPLETION_SUBMITTED'], to: 'IN_PROGRESS', roles: ['CUSTOMER'], requiresParty: true },
  { action: 'cancel', from: ['SCHEDULED'], to: 'CANCELLED', roles: ['CUSTOMER', 'PROVIDER', 'ADMIN'], requiresParty: true },
  { action: 'cancel', from: ['IN_PROGRESS'], to: 'CANCELLED', roles: ['ADMIN'], requiresParty: false },
  {
    action: 'openDispute',
    from: ['IN_PROGRESS', 'COMPLETION_SUBMITTED', 'COMPLETED'],
    to: 'DISPUTED',
    roles: ['CUSTOMER', 'PROVIDER'],
    requiresParty: true,
  },
  { action: 'resolveDispute', from: ['DISPUTED'], to: 'RESOLVED', roles: ['ADMIN'], requiresParty: false },
];

export const TERMINAL_STATES: readonly JobStatus[] = ['COMPLETED', 'CANCELLED', 'RESOLVED'];

export interface Actor {
  id: string;
  role: Role;
}

export interface JobParties {
  customerId: string;
  /** The provider's *user* id (not profile id). */
  providerUserId: string;
}

export type TransitionResult =
  | { ok: true; to: JobStatus; transition: Transition }
  | { ok: false; reason: 'UNKNOWN_ACTION' | 'INVALID_STATE' | 'ROLE_NOT_ALLOWED' | 'NOT_A_PARTY'; message: string };

function isParty(actor: Actor, parties: JobParties): boolean {
  if (actor.role === 'CUSTOMER') return actor.id === parties.customerId;
  if (actor.role === 'PROVIDER') return actor.id === parties.providerUserId;
  return false;
}

/** Decide whether `actor` may perform `action` on a job currently in `from`. */
export function decideTransition(
  from: JobStatus,
  action: string,
  actor: Actor,
  parties: JobParties,
): TransitionResult {
  const forAction = TRANSITIONS.filter((t) => t.action === action);
  if (forAction.length === 0) {
    return { ok: false, reason: 'UNKNOWN_ACTION', message: `Unknown action "${action}"` };
  }
  const forState = forAction.filter((t) => t.from.includes(from));
  if (forState.length === 0) {
    return { ok: false, reason: 'INVALID_STATE', message: `Cannot ${action} a job that is ${from}` };
  }
  const forRole = forState.filter((t) => t.roles.includes(actor.role));
  if (forRole.length === 0) {
    return { ok: false, reason: 'ROLE_NOT_ALLOWED', message: `${actor.role} cannot ${action} a job that is ${from}` };
  }
  const t = forRole.find((x) => actor.role === 'ADMIN' || !x.requiresParty || isParty(actor, parties));
  if (!t) {
    return { ok: false, reason: 'NOT_A_PARTY', message: 'Only the customer or provider of this job can do that' };
  }
  return { ok: true, to: t.to, transition: t };
}

/** Actions a given role could take from a given state (used to render buttons). */
export function availableActions(from: JobStatus, role: Role): JobAction[] {
  const set = new Set<JobAction>();
  for (const t of TRANSITIONS) if (t.from.includes(from) && t.roles.includes(role)) set.add(t.action);
  return [...set];
}
