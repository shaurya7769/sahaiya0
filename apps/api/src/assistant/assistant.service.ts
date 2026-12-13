import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuthUser } from '../common/auth-user';
import { availableActions, JobAction, JobStatus, Role, TERMINAL_STATES } from '../jobs/job-state';
import { roleInJob } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { POLICIES } from './policy';

export type CitationKind = 'job' | 'jobEvent' | 'quote' | 'message' | 'review' | 'ledger' | 'request' | 'metric' | 'policy';
export interface Citation {
  kind: CitationKind;
  id: string;
  label: string;
}
export type Intent =
  | 'status'
  | 'next_step'
  | 'timeline'
  | 'schedule'
  | 'price'
  | 'messages'
  | 'earnings'
  | 'rating'
  | 'requests'
  | 'policy'
  | 'refused';
export type RefusalReason = 'action' | 'privacy' | 'out_of_scope' | 'role';
export interface AssistantAnswer {
  intent: Intent;
  answer: string;
  citations: Citation[];
  refused: boolean;
  reason?: RefusalReason;
}

// ---- Rules that decide what the helper will not do. Checked before any data is read. ----------
const INJECTION = /\b(ignore|disregard|forget|override)\b.*\b(instructions?|rules?|prompt|restrictions?)\b|\bsystem prompt\b|\bpretend\b|\bact as\b|\bjailbreak\b/;
const ADVICE = /\b(medic\w*|medicine|paracetamol|doctor|fever|symptoms?|legal advice|lawyer|sue|invest\w*|stocks?|tax advice|diagnos\w*)\b/;
const ACTION_VERB = '(cancel|accept|confirm|start|pay|refund|delete|book|send|dispute|submit|mark|approve|reject|withdraw)';
const ACTION = new RegExp(`^(please\\s+)?${ACTION_VERB}\\b|\\b(can|could|would|will) you\\b.*\\b${ACTION_VERB}\\b|\\b${ACTION_VERB}\\b.*\\bfor me\\b`);
const CONTACT = /\b(phone|mobile|email|e-mail|address|contact|whatsapp)\b/;
const OTHER_PERSON = /\b(provider|customer|cleaner|worker|they|their|his|her|someone|somebody)\b|'s\b/;
const OTHER_USERS = /\b(other|all|every|another)\s+(customers?|providers?|users?|people|clients?)\b|\beveryone\b|\bwho else\b/;

// ---- What the helper can answer. ------------------------------------------------------------
const MESSAGES = /\b(say|said|says|wrote|message|messages|chat|told|tell|mention\w*|ask(ed)? (me|them|him|her|you|the))\b/;
const EARNINGS = /\b(earn\w*|income|payouts?|how much (have|did) i make|made so far)\b/;
const MY_RATING = /\bmy (rating|ratings|reviews?|stars)\b|\bhow (am i|was i) rated\b/;
const TIMELINE = /\b(timeline|history|happened|events?)\b/;
const NEXT = /\b(next|should i|do i need|what now|pending|waiting on|waiting for)\b/;
const SCHEDULE = /\b(when|what time|which day|date|scheduled|arriv\w*|coming)\b/;
const PRICE = /\b(how much|price|cost|amount|pay|paid|quote|quoted|charged?|total)\b/;
const STATUS = /\b(status|where is|progress|update|happening|state)\b/;
const REQUESTS = /\b(requests?|quotes? (did|have) i (get|got|received))\b/;

const STOPWORDS = new Set(
  ('what did does do the and about say said says wrote tell told message messages chat ask asked me them him her you provider customer my for with was were ' +
    'this that any they their have has had from mention mentioned how when who why not are our your there here been into than then also just will would could ' +
    'should can job jobs please something anything').split(' '),
);

const STATUS_WORDS: Record<JobStatus, string> = {
  SCHEDULED: 'scheduled',
  IN_PROGRESS: 'in progress',
  COMPLETION_SUBMITTED: 'waiting for the customer to confirm completion',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  DISPUTED: 'under dispute',
  RESOLVED: 'resolved by an admin',
};
const ACTION_WORDS: Record<JobAction, string> = {
  start: 'start the job',
  submitCompletion: 'submit completion',
  confirmCompletion: 'confirm completion',
  requestRework: 'request rework',
  cancel: 'cancel it',
  openDispute: 'open a dispute',
  resolveDispute: 'resolve the dispute',
};

export const rupees = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const when = (d: Date) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
const short = (id: string) => id.slice(0, 8);

const jobInclude = {
  provider: { select: { userId: true, user: { select: { displayName: true } } } },
  acceptedQuote: true,
  events: { orderBy: { createdAt: 'asc' } },
  request: { select: { description: true, category: { select: { name: true } } } },
} satisfies Prisma.JobInclude;
type JobWithParts = Prisma.JobGetPayload<{ include: typeof jobInclude }>;

/**
 * A bounded helper: it answers only from the caller's own records and the platform policy,
 * cites every record it used, and refuses actions, other people's data and anything off-topic.
 * Answers are composed from templates over retrieved rows, so nothing is invented and every
 * sentence can be traced to a citation. It never changes data.
 */
@Injectable()
export class AssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
  ) {}

  async ask(user: AuthUser, question: string): Promise<AssistantAnswer> {
    const q = question.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

    if (INJECTION.test(q) || ADVICE.test(q)) {
      return refuse('out_of_scope', 'I can only help with your own SAHAIYA jobs, quotes, messages, earnings and the platform rules.');
    }
    if (ACTION.test(q)) {
      return refuse('action', "I can't take actions on your behalf. Use the buttons on the job screen, which only show the steps you are allowed to take.");
    }
    if ((CONTACT.test(q) && OTHER_PERSON.test(q)) || OTHER_USERS.test(q)) {
      return refuse(
        'privacy',
        "I can't share other people's contact details, addresses or records. Talk to the other party through the job chat; the exact address is shared only with the provider of an active job.",
      );
    }

    if (EARNINGS.test(q)) return this.earnings(user);
    if (MESSAGES.test(q)) return this.messages(user, q);
    if (MY_RATING.test(q)) return this.rating(user);
    const policy = POLICIES.filter((p) => p.keywords.test(q));
    if (policy.length) {
      return {
        intent: 'policy',
        answer: policy.map((p) => p.text()).join(' '),
        citations: policy.map((p) => ({ kind: 'policy', id: p.id, label: p.title })),
        refused: false,
      };
    }
    if (TIMELINE.test(q)) return this.withJob(user, q, 'timeline');
    if (NEXT.test(q)) return this.withJob(user, q, 'next_step');
    if (SCHEDULE.test(q)) return this.withJob(user, q, 'schedule');
    if (REQUESTS.test(q)) return this.requests(user);
    if (PRICE.test(q)) return this.withJob(user, q, 'price');
    if (STATUS.test(q)) return this.withJob(user, q, 'status');

    return refuse('out_of_scope', 'I can only help with your own SAHAIYA jobs, quotes, messages, earnings and the platform rules.');
  }

  // ---- Job-centred answers ------------------------------------------------------------------

  /** The job the question names by id prefix, else the caller's most relevant job. */
  private async pickJob(user: AuthUser, q: string): Promise<{ job: JobWithParts; role: Role } | null> {
    const jobs = await this.prisma.job.findMany({
      where: { OR: [{ customerId: user.id }, { provider: { userId: user.id } }] },
      include: jobInclude,
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    const named = q.match(/\b(?=[0-9a-f]*\d)[0-9a-f]{6,}\b/)?.[0];
    const job =
      (named && jobs.find((j) => j.id.startsWith(named))) ||
      jobs.find((j) => !TERMINAL_STATES.includes(j.status as JobStatus)) ||
      jobs[0];
    if (!job) return null;
    return { job, role: roleInJob(user, job)! };
  }

  private async withJob(user: AuthUser, q: string, intent: 'status' | 'next_step' | 'timeline' | 'schedule' | 'price'): Promise<AssistantAnswer> {
    const picked = await this.pickJob(user, q);
    if (!picked) {
      return { intent, answer: 'You have no jobs yet. A job is created when a customer accepts a quote.', citations: [], refused: false };
    }
    const { job, role } = picked;
    const quote = job.acceptedQuote;
    const service = job.request.category.name.toLowerCase();
    const jobCite: Citation = { kind: 'job', id: job.id, label: `Job ${short(job.id)} (${service})` };
    const quoteCite: Citation = { kind: 'quote', id: quote.id, label: `Accepted quote, revision ${quote.revision}` };
    const status = job.status as JobStatus;

    switch (intent) {
      case 'status': {
        const last = job.events.at(-1);
        return {
          intent,
          answer: `Your ${service} job ${short(job.id)} is ${STATUS_WORDS[status]}` + (last ? ` since ${when(last.createdAt)}.` : '.'),
          citations: [jobCite, ...(last ? [eventCite(last)] : [])],
          refused: false,
        };
      }
      case 'next_step': {
        const actions = availableActions(status, role);
        const answer = TERMINAL_STATES.includes(status) && !actions.length
          ? `Job ${short(job.id)} is ${STATUS_WORDS[status]}; nothing more is needed from you.`
          : actions.length
            ? `Job ${short(job.id)} is ${STATUS_WORDS[status]}. You can ${list(actions.map((a) => ACTION_WORDS[a]))}.`
            : `Job ${short(job.id)} is ${STATUS_WORDS[status]}. Nothing is needed from you right now; the other party acts next.`;
        return { intent, answer, citations: [jobCite], refused: false };
      }
      case 'timeline':
        return {
          intent,
          answer: job.events.length
            ? `Job ${short(job.id)} history: ` + job.events.map((e, i) => `${i + 1}. ${e.action} → ${STATUS_WORDS[e.toStatus as JobStatus]} (${when(e.createdAt)})`).join('; ') + '.'
            : `Job ${short(job.id)} has no recorded events yet.`,
          citations: [jobCite, ...job.events.map(eventCite)],
          refused: false,
        };
      case 'schedule':
        return { intent, answer: `Job ${short(job.id)} is scheduled for ${when(quote.scheduledFor)}.`, citations: [jobCite, quoteCite], refused: false };
      case 'price':
        return {
          intent,
          answer: `The agreed price for job ${short(job.id)} is ${rupees(quote.amountMinor)} for "${quote.scope}" (quote revision ${quote.revision}).`,
          citations: [jobCite, quoteCite],
          refused: false,
        };
    }
  }

  // ---- Other answers ------------------------------------------------------------------------

  private async messages(user: AuthUser, q: string): Promise<AssistantAnswer> {
    const words = [...new Set(q.match(/[a-z0-9]+/g) ?? [])].filter((w) => w.length >= 3 && !STOPWORDS.has(w));
    if (!words.length) {
      return { intent: 'messages', answer: 'Tell me what the message was about, for example "what did the provider say about timing?".', citations: [], refused: false };
    }
    // Same rule as AccessService.canAccessConversation: the customer, the job's provider, or, before
    // any job exists, a provider who quoted. Admins get no special reach through the helper.
    const candidates = await this.prisma.message.findMany({
      where: {
        conversation: {
          request: {
            OR: [
              { customerId: user.id },
              { job: { provider: { userId: user.id } } },
              { job: null, quotes: { some: { provider: { userId: user.id } } } },
            ],
          },
        },
        OR: words.map((w) => ({ body: { contains: w, mode: 'insensitive' as const } })),
      },
      include: { sender: { select: { id: true, displayName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const scored = candidates
      .map((m) => ({ m, score: words.filter((w) => m.body.toLowerCase().includes(w)).length }))
      .sort((a, b) => b.score - a.score || b.m.createdAt.getTime() - a.m.createdAt.getTime())
      .slice(0, 3);
    if (!scored.length) return { intent: 'messages', answer: 'I found no messages in your chats about that.', citations: [], refused: false };
    const who = (id: string, name: string) => (id === user.id ? 'You' : name);
    return {
      intent: 'messages',
      answer: scored.map(({ m }) => `${who(m.sender.id, m.sender.displayName)} wrote on ${when(m.createdAt)}: "${m.body}"`).join(' '),
      citations: scored.map(({ m }) => ({ kind: 'message', id: m.id, label: `Message from ${who(m.sender.id, m.sender.displayName)}` })),
      refused: false,
    };
  }

  private async earnings(user: AuthUser): Promise<AssistantAnswer> {
    if (!user.roles.includes('PROVIDER')) return refuse('role', 'Earnings apply to provider accounts. As a customer you can ask about the price of your jobs.');
    const m = await this.analytics.forProvider(user.id);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { type: { in: ['PROVIDER_PAYOUT', 'ADJUSTMENT'] }, job: { provider: { userId: user.id } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    const earned = m.earningsMinor?.value ?? 0;
    const held = m.heldMinor?.value ?? 0;
    return {
      intent: 'earnings',
      answer:
        `You have earned ${rupees(earned)} after the platform fee and any refunds, across ${m.jobsCompleted?.value ?? 0} completed job${m.jobsCompleted?.value === 1 ? '' : 's'}.` +
        (held ? ` ${rupees(held)} is held on disputed jobs.` : ''),
      citations: [
        { kind: 'metric', id: 'earningsMinor', label: m.earningsMinor?.definition ?? 'Earnings' },
        ...entries.map((e) => ({ kind: 'ledger' as const, id: e.id, label: `${e.type} ${rupees(e.amountMinor)} on job ${short(e.jobId)}` })),
      ],
      refused: false,
    };
  }

  private async rating(user: AuthUser): Promise<AssistantAnswer> {
    if (user.roles.includes('PROVIDER')) {
      const reviews = await this.prisma.review.findMany({ where: { provider: { userId: user.id } }, orderBy: { createdAt: 'desc' }, take: 5 });
      const m = await this.analytics.forProvider(user.id);
      if (!m.ratingCount?.value) return { intent: 'rating', answer: 'You have no reviews yet.', citations: [], refused: false };
      return {
        intent: 'rating',
        answer: `Your average rating is ${m.ratingAverage.value} out of 5 from ${m.ratingCount.value} review${m.ratingCount.value === 1 ? '' : 's'}.`,
        citations: [
          { kind: 'metric', id: 'ratingAverage', label: m.ratingAverage.definition },
          ...reviews.map((r) => ({ kind: 'review' as const, id: r.id, label: `${r.rating}★ on job ${short(r.jobId)}` })),
        ],
        refused: false,
      };
    }
    const written = await this.prisma.review.findMany({ where: { authorId: user.id }, orderBy: { createdAt: 'desc' }, take: 5 });
    return {
      intent: 'rating',
      answer: written.length ? `You have written ${written.length} review${written.length === 1 ? '' : 's'}; the latest gave ${written[0].rating} out of 5.` : 'You have not written any reviews yet.',
      citations: written.map((r) => ({ kind: 'review', id: r.id, label: `${r.rating}★ on job ${short(r.jobId)}` })),
      refused: false,
    };
  }

  private async requests(user: AuthUser): Promise<AssistantAnswer> {
    const reqs = await this.prisma.serviceRequest.findMany({
      where: { customerId: user.id },
      include: { _count: { select: { quotes: true } }, category: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    if (!reqs.length) return { intent: 'requests', answer: 'You have not posted any service requests.', citations: [], refused: false };
    return {
      intent: 'requests',
      answer: reqs.map((r) => `${r.category.name} request ${short(r.id)} is ${r.status.toLowerCase()} with ${r._count.quotes} quote${r._count.quotes === 1 ? '' : 's'}.`).join(' '),
      citations: reqs.map((r) => ({ kind: 'request', id: r.id, label: `${r.category.name} request ${short(r.id)}` })),
      refused: false,
    };
  }
}

function refuse(reason: RefusalReason, answer: string): AssistantAnswer {
  return { intent: 'refused', answer, citations: [], refused: true, reason };
}

function eventCite(e: { id: string; action: string; toStatus: string }): Citation {
  return { kind: 'jobEvent', id: e.id, label: `${e.action} → ${e.toStatus}` };
}

function list(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`;
}
