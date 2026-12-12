# warmwinter

Warm Winter's Gate evaluates a proposed action using the evidence available for
that kind of decision. Call it before acting. Your application owns permissions,
approvals, execution and any decision to use a different path.

| Verdict | Application handling |
| --- | --- |
| `act` | Consider the original proposal under your existing permissions, policy and approval requirements. |
| `escalate` | Route the proposal to an authorized reviewer or to a separately authorized assessment path. |
| `abstain` | Withhold the original proposal. Any later proposal needs its own evaluation and authorization. |

A synchronous `decide()` call is a network dependency in the application's
pre-action path. The service returns judgment metadata. The SDK's optional
`guard()` helper invokes caller-supplied callbacks in the application.

## Install and integrate

```sh
pip install warmwinter
npm install warmwinter
```

- [Python integration](python/README.md#route-a-proposal)
- [TypeScript integration](typescript/README.md#route-a-proposal)
- [Worked recipes for RAG, repository changes, tools and support](RECIPES.md)

The SDK defaults to `https://api.warmwinter.io`. For an explicitly selected API
origin, set Python's `base_url` or TypeScript's `baseUrl`. Mint a Gate key through
the signed-in key-management flow. The `POST /api/v1/gate/keys` endpoint takes an
owner bearer and a label and shows the key once. Store it in a secret manager or
environment variable. Use `GET /api/v1/gate/keys` to list keys and
`DELETE /api/v1/gate/keys/{id}` to revoke one.

## Decisions, execution and retries

Use `decide()` to route all three verdicts explicitly and retain the decision ID
for later reporting. If the request fails, hold the proposal or follow your
existing review process. A timeout can leave the server's decision write
uncertain. If your retry policy permits, retry the same decision request with
the same opaque idempotency key and Gate credential. The service can return a
prior decision marked `replayed` or reject a conflicting or ineligible replay.

Decision idempotency applies to the judgment record. Keep a separate durable
application record for authorization, action attempts and results. Reconcile a
replay or uncertain execution against that record before considering any action.
Use an application or executor idempotency mechanism where available. If outcome
reporting fails after execution, reconcile the report by decision ID without
rerunning the action.

In both clients `guard()` calls `cheap` on `act` and the same `escalate`
callback on both `escalate` and `abstain`. It returns the chosen callback's
result. With `verify` supplied, only the original path's result goes to the
verifier for a `success` or `failure` report. A completed fallback produces
`abstained` for the original proposal. The fallback must leave the original
proposal unexecuted for that report to be accurate. Without `verify`, the
helper makes no outcome report. Use explicit routing for different fallback behavior, replay
reconciliation or deferred verification. `guard()` does not expose the
decision ID or accept a separate abstain callback, an ungrounded override or a
decision idempotency key.

A decision error occurs before either callback. Callback and verifier errors
propagate without an outcome report. An outcome-reporting error can occur after
the callback has finished. Do not retry the entire helper to recover a report.

## Calibration and evidence

Gate can return a judgment on the first request. Cold-start evidence comes from
historical benchmarks where applicable. Using results from a benchmark or a
related decision cell in a new setting assumes that the evidence transfers.
An unfitted calibration map can return the caller's confidence unchanged.

Historical benchmark performance describes a tested regime. Predictive
calibration requires eligible, representative outcomes that show whether
probabilities match observed frequencies in the intended setting. Decision
utility depends on the consequences of errors, deferral and execution in that
setting. An initial verdict or confidence cannot establish either property.

Read the returned verdict and reasons. At high stakes, a provisional cell
cannot support `act`, an ungrounded cell abstains, and even a verified cell must
meet the applicable coverage and reliability requirements for high-stakes
competence. Set stakes for the consequences of the actual proposal.
`on_ungrounded="abstain"` (`onUngrounded` in TypeScript) requests abstention when
the cell is ungrounded. `frontier()` exposes the available competence map.

`outcome()` attaches a caller report to a decision. Ordinary reports are weak
or operational evidence, depending on the decision path. Legacy backfill
through `POST /api/v1/gate/ingest/router` is weak caller evidence. Strong
evidence requires independent verification admitted by the applicable
verification process. A caller's success report, CI label or backfill cannot
establish that provenance on its own.

## Privacy and data handling

Use stable, non-sensitive `domain` and `decision_type` values such as
`agent` and `tool:send_email`. Keep prompts, outputs, raw tool arguments,
provider credentials and sensitive identifiers in your application. Send the
Gate credential through the SDK's authentication header. Keep it out of payloads
and logs. Use a generated opaque value for decision idempotency.

A verdict line such as `[warmwinter] ACT | agent/tool:send_email | verified | high stakes`
logs the caller-chosen decision coordinates and Gate metadata. It omits context,
candidate action and outcomes. Request serialization is separate. The SDK sends
any optional `context`, `candidate_action` or `observed` you supply, and the
server can persist these fields. Omit them unless you have an approved,
non-sensitive value to send. The provider gateway is a separate integration
that forwards provider request content.

## Native computational consultation

The consultation helpers require SDK 0.3.0 or the current source checkout.
See the [Python](python/README.md#native-computational-consultation) and
[TypeScript](typescript/README.md#native-computational-consultation) examples
for the separate consultation grant and advisory reading. Registry availability
follows an [accepted release](PUBLISHING.md).
