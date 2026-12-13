import { platformFeeBps } from '../ledger/ledger';

export interface PolicySection {
  id: string;
  title: string;
  /** Words that point a question at this section. */
  keywords: RegExp;
  text: () => string;
}

/**
 * The only general knowledge the helper may use. Each section restates a rule that the code
 * enforces (job-state.ts, ledger.ts, the consent checks), so an answer never promises something
 * the platform does not do.
 */
export const POLICIES: PolicySection[] = [
  {
    id: 'fees',
    title: 'Platform fee',
    keywords: /\b(fee|fees|commission|platform cut)\b/,
    text: () =>
      `SAHAIYA keeps a ${platformFeeBps() / 100}% platform fee from the accepted quote amount when the customer confirms completion. ` +
      'The provider receives the rest. Every amount is recorded in the job ledger in paise.',
  },
  {
    id: 'cancellation',
    title: 'Cancelling a job',
    keywords: /\b(cancel|cancell?ation|cancelling)\b/,
    text: () =>
      'The customer or the provider can cancel a job while it is SCHEDULED. Once work has started, only an admin can cancel it; ' +
      'either side can open a dispute instead.',
  },
  {
    id: 'disputes',
    title: 'Disputes',
    keywords: /\b(dispute|disputes|disputed|complain|complaint)\b/,
    text: () =>
      'Either party can open a dispute while the job is in progress, after completion is submitted, or after it is completed. ' +
      'An admin reviews the job timeline, chat and evidence, then resolves it, optionally with a refund. ' +
      "The provider's payout for a disputed job is held until it is resolved.",
  },
  {
    id: 'refunds',
    title: 'Refunds',
    keywords: /\b(refund|refunds|money back)\b/,
    text: () =>
      'Refunds are only issued by an admin when resolving a dispute. The refund is recorded in the ledger and reduces the provider payout.',
  },
  {
    id: 'location',
    title: 'Who sees your address',
    keywords: /\b(address|location|where i live|privacy|private)\b/,
    text: () =>
      'Providers only see an approximate area when they quote. The exact address is shown only to the provider of an active job, ' +
      'and only while the customer has not revoked location sharing for that job.',
  },
  {
    id: 'evidence',
    title: 'Proof photos and evidence',
    keywords: /\b(evidence|proof|photos?|pictures?|media)\b/,
    text: () =>
      'A provider can attach proof media only if the customer has given PROOF_MEDIA consent for that job. ' +
      'Evidence is kept for 90 days and is hidden as soon as the customer revokes consent.',
  },
  {
    id: 'reviews',
    title: 'Reviews',
    keywords: /\b(review|reviews|rate|rating policy)\b/,
    text: () => 'The customer can leave one 1-5 star review per job, only after confirming completion.',
  },
  {
    id: 'quotes',
    title: 'Quotes and revisions',
    keywords: /\b(revis\w*|change (the|my) quote|new quote|quote works|quotes work)\b/,
    text: () =>
      'A provider can revise a quote; each revision is kept and earlier ones are marked superseded. ' +
      'Accepting a quote creates the job and fixes its price and schedule.',
  },
];
