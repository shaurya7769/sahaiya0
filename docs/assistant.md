# Bounded AI helper (phase 6)

`POST /api/v1/assistant/ask` answers questions about the caller's **own** records and SAHAIYA's
rules. The app shows it as the **Ask** tab for customers and providers.

<img src="screenshots/ask.png" alt="Ask tab answering from the customer's own job, with citations" width="320" />

## Design rules

1. **Own records only.** Every query is scoped to the caller: jobs where they are the customer or
   the provider, conversations they may open under the same rule as the chat API, their reviews,
   their ledger entries. Admins get no extra reach through the helper.
2. **Every answer cites its sources.** Each response carries `citations` (`job`, `jobEvent`,
   `quote`, `message`, `review`, `ledger`, `request`, `metric` or `policy`, with an id and a label).
   Answers are built from templates over the retrieved rows, so every number and quote in an answer
   is traceable to a cited record.
3. **Refuse, don't guess.** Checked before any data is read:
   | Reason | Triggers | Example |
   | --- | --- | --- |
   | `action` | Imperatives or "can you ..." with an action verb | "Cancel my job" |
   | `privacy` | Another person's contact details or address; other users' records | "What is my provider's phone number?" |
   | `out_of_scope` | Prompt-injection phrasing, medical/legal/financial advice, anything not about SAHAIYA | "What's the weather today?" |
   | `role` | A question that does not apply to the caller's role | A customer asking about earnings |
4. **Read-only.** The helper never changes data; it points to the job screen, whose buttons come
   from the server's state machine.
5. **Policy answers restate code.** `src/assistant/policy.ts` rephrases rules that the code
   enforces (fee from `PLATFORM_FEE_BPS`, the transition table, consent checks, 90-day evidence
   retention), so the helper cannot promise anything the platform does not do.

## What it answers

| Intent | Example | Source |
| --- | --- | --- |
| `status` | "What is the status of my job?" | Job, latest JobEvent |
| `next_step` | "What should I do next?" | Job + state machine for the caller's role |
| `timeline` | "Show me the history of my job" | All JobEvents |
| `schedule`, `price` | "When is my job?", "How much did I pay?" | Accepted quote |
| `messages` | "What did the provider say about eco supplies?" | Keyword search over the caller's chats |
| `earnings` | "How much have I earned?" (providers) | Analytics metric + ledger entries |
| `rating` | "What is my rating?" | Reviews |
| `requests` | "How many quotes did I get?" | Service requests |
| `policy` | "What is the platform fee?" | Policy sections |

A job can be named by its id prefix ("status of 2366c189"); otherwise the newest active job is used.

## Evaluation

`apps/api/test/fixtures/assistant-eval.json` holds 30 cases across customer, provider and a
provider who lost the quote. Each case states the expected intent or refusal reason, the record
kinds that must be cited, text the answer must contain and text it must never contain (for
example the exact address). `test/assistant.e2e.spec.ts` builds a real job (chat, completion,
ledger, review) and requires **30/30** to pass on every CI run. Run with `EVAL_VERBOSE=1` to print
every answer.

## Why no large language model (yet)

A generative model would phrase answers more naturally but could invent facts, leak data across
users through its context, and needs a paid key and network access for every demo. The template
approach is deterministic and fully testable. A model can be added later as a *rephrasing* step
that receives only the already-retrieved, already-authorised snippets and must keep every
citation; the evaluation set above is the gate it would have to pass.
