import { TRANSITIONS, TERMINAL_STATES, availableActions, decideTransition, JobStatus, Role } from '../src/jobs/job-state';

const parties = { customerId: 'cust-1', providerUserId: 'prov-1' };
const customer = { id: 'cust-1', role: 'CUSTOMER' as const };
const provider = { id: 'prov-1', role: 'PROVIDER' as const };
const admin = { id: 'admin-1', role: 'ADMIN' as const };
const strangerCustomer = { id: 'cust-2', role: 'CUSTOMER' as const };
const strangerProvider = { id: 'prov-2', role: 'PROVIDER' as const };

const ALL_STATES: JobStatus[] = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETION_SUBMITTED', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'RESOLVED'];
const ALL_ROLES: Role[] = ['CUSTOMER', 'PROVIDER', 'ADMIN'];

describe('job state machine', () => {
  it('walks the happy path: scheduled to completed', () => {
    let s: JobStatus = 'SCHEDULED';
    for (const [action, actor] of [
      ['start', provider],
      ['submitCompletion', provider],
      ['confirmCompletion', customer],
    ] as const) {
      const r = decideTransition(s, action, actor, parties);
      expect(r.ok).toBe(true);
      if (r.ok) s = r.to;
    }
    expect(s).toBe('COMPLETED');
  });

  it('lets the customer request rework after a completion is submitted', () => {
    const r = decideTransition('COMPLETION_SUBMITTED', 'requestRework', customer, parties);
    expect(r).toMatchObject({ ok: true, to: 'IN_PROGRESS' });
  });

  it('rejects unknown actions', () => {
    expect(decideTransition('SCHEDULED', 'teleport', admin, parties)).toMatchObject({ ok: false, reason: 'UNKNOWN_ACTION' });
  });

  it('rejects a customer marking their own job complete before the provider submits', () => {
    expect(decideTransition('IN_PROGRESS', 'confirmCompletion', customer, parties)).toMatchObject({ ok: false, reason: 'INVALID_STATE' });
  });

  it('rejects a provider confirming their own completion', () => {
    expect(decideTransition('COMPLETION_SUBMITTED', 'confirmCompletion', provider, parties)).toMatchObject({ ok: false, reason: 'ROLE_NOT_ALLOWED' });
  });

  it('rejects people who are not parties to the job', () => {
    expect(decideTransition('SCHEDULED', 'start', strangerProvider, parties)).toMatchObject({ ok: false, reason: 'NOT_A_PARTY' });
    expect(decideTransition('SCHEDULED', 'cancel', strangerCustomer, parties)).toMatchObject({ ok: false, reason: 'NOT_A_PARTY' });
  });

  it('only lets an admin cancel a job already in progress', () => {
    expect(decideTransition('IN_PROGRESS', 'cancel', customer, parties)).toMatchObject({ ok: false, reason: 'ROLE_NOT_ALLOWED' });
    expect(decideTransition('IN_PROGRESS', 'cancel', admin, parties)).toMatchObject({ ok: true, to: 'CANCELLED' });
  });

  it('only lets an admin resolve a dispute', () => {
    expect(decideTransition('DISPUTED', 'resolveDispute', customer, parties)).toMatchObject({ ok: false, reason: 'ROLE_NOT_ALLOWED' });
    expect(decideTransition('DISPUTED', 'resolveDispute', admin, parties)).toMatchObject({ ok: true, to: 'RESOLVED' });
  });

  it('allows no action at all from cancelled or resolved jobs', () => {
    for (const role of ALL_ROLES) {
      expect(availableActions('CANCELLED', role)).toEqual([]);
      expect(availableActions('RESOLVED', role)).toEqual([]);
    }
  });

  it('only allows disputes out of a completed job', () => {
    for (const role of ALL_ROLES) {
      for (const a of availableActions('COMPLETED', role)) expect(a).toBe('openDispute');
    }
  });

  it('every transition targets a known state and every non-terminal state has a way out', () => {
    for (const t of TRANSITIONS) expect(ALL_STATES).toContain(t.to);
    for (const s of ALL_STATES.filter((x) => !TERMINAL_STATES.includes(x))) {
      const out = ALL_ROLES.flatMap((r) => availableActions(s, r));
      expect(out.length).toBeGreaterThan(0);
    }
  });

  // Exhaustive matrix: every (state, action, role) is either allowed exactly as the table says or rejected.
  it('matches the transition table for every state x action x role', () => {
    const actions = [...new Set(TRANSITIONS.map((t) => t.action))];
    const actorFor = { CUSTOMER: customer, PROVIDER: provider, ADMIN: admin };
    for (const s of ALL_STATES)
      for (const a of actions)
        for (const role of ALL_ROLES) {
          const expected = TRANSITIONS.find((t) => t.action === a && t.from.includes(s) && t.roles.includes(role));
          const r = decideTransition(s, a, actorFor[role], parties);
          expect(r.ok).toBe(Boolean(expected));
        }
  });
});
