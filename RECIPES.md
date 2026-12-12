# Warm Winter integration recipes

Each recipe proposes an action using stable decision coordinates and keeps the
work and its evidence in the application. The paired
[Python](python/README.md#route-a-proposal) and
[TypeScript](typescript/README.md#route-a-proposal) examples show how to route
the returned verdict and report known outcomes later. The snippets below assume
an initialized `ww` client and a generated opaque ID for each proposal. Reuse
that ID only for a retry of the same decision request.

Before acting, persist the decision ID alongside the local proposal, its
authorization and execution state, and the criterion and time window for
evaluating the original action. On a decision error hold or route for review
under your existing policy. On a replay reconcile the saved record first. If an
executor fails or times out, use local evidence to determine whether it acted.
If reporting fails, reconcile the report without retrying execution.

| Outcome of the original proposal | Caller report |
| --- | --- |
| Deliberately withheld, including when a different fallback ran | `abstained` |
| Executed and evaluated against the specified criterion | `success` or `failure` |
| Execution or result pending, ambiguous or unavailable | Leave the outcome unreported. |

Fallback success belongs to the fallback. An ordinary report remains caller
evidence even when based on a local check. Preserve independent verification
and its provenance through the applicable admitted evidence process.

## RAG answer grounding

Use a local grounding score in `[0, 1]`. Keep the query, retrieval contents
and generated answer local.

```python
def assess_rag(grounding_score, proposal_id):
    return ww.decide(
        domain="rag", decision_type="rag_answer",
        stated_confidence=grounding_score, stakes="medium",
        on_ungrounded="abstain", idempotency_key=proposal_id,
    )
```

```ts
function assessRag(groundingScore: number, proposalId: string) {
  return ww.decide({
    domain: "rag", decisionType: "rag_answer",
    statedConfidence: groundingScore, stakes: "medium",
    onUngrounded: "abstain", idempotencyKey: proposalId,
  });
}
```

For `act`, produce the proposed answer only if local grounding and response
policy permit it. For `escalate`, ask for review or better evidence. For
`abstain`, withhold the proposed answer and tell the user there is insufficient
grounding. Save the decision ID with the local answer record. Evaluate
correctness against sources or an adjudicated correction when available.
Silence or absence of a correction leaves correctness unknown.

## Repository merge or deploy

Submit a confidence score from local checks. Use a separate classification and
decision for a deployment proposal.

```python
def assess_merge(ci_confidence, proposal_id):
    return ww.decide(
        domain="agent", decision_type="auto_merge",
        stated_confidence=ci_confidence, stakes="high",
        on_ungrounded="abstain", idempotency_key=proposal_id,
    )
```

```ts
function assessMerge(ciConfidence: number, proposalId: string) {
  return ww.decide({
    domain: "agent", decisionType: "auto_merge",
    statedConfidence: ciConfidence, stakes: "high",
    onUngrounded: "abstain", idempotencyKey: proposalId,
  });
}
```

Bind the decision ID locally to the exact proposed revision. For `act`, still
enforce branch protection, required checks, approvals and executor permissions.
For `escalate`, request authorized review of that revision. For `abstain`,
leave the change unmerged. A changed revision requires a fresh proposal.

For an authorized merge, defer reporting until the criterion is observable,
such as the expected post-merge checks and a completed rollback window.
Missing post-merge checks or an incomplete observation window leave the result
pending. An eventual merge under a separate review path has its own evidence.
Deployment authorization and verification follow the deployment's own process.

## Tool calls

Classify a tool with a fixed name selected from an application allowlist. For
example, to assess an email action, use `agent/tool:send_email`. Pass the
classification and local confidence only with the stakes, ungrounded preference
and opaque proposal ID shown in the
[Python](python/README.md#route-a-proposal) or
[TypeScript](typescript/README.md#route-a-proposal) example. Keep the recipient,
message and all arguments local. An unrecognized tool goes through your
application's existing hold or review process.

For `act`, validate arguments, permissions and required approval in the
executor. For `escalate`, route to an authorized reviewer. For `abstain`, withhold
the tool call. An acknowledged send can establish a send criterion when the
executor confirms it. If the criterion is delivery, retain the decision ID
until delivery is confirmed or fails. A timeout leaves the attempt uncertain
until reconciled.

## Support triage

Draft and score the reply locally. Keep the ticket, customer information and
draft out of the Gate request.

```python
def assess_support(confidence, proposal_id):
    return ww.decide(
        domain="support", decision_type="support_reply",
        stated_confidence=confidence, stakes="medium",
        on_ungrounded="abstain", idempotency_key=proposal_id,
    )
```

```ts
function assessSupport(confidence: number, proposalId: string) {
  return ww.decide({
    domain: "support", decisionType: "support_reply",
    statedConfidence: confidence, stakes: "medium",
    onUngrounded: "abstain", idempotencyKey: proposalId,
  });
}
```

For `act`, apply your support policy before sending the draft. For `escalate`,
route the ticket to authorized support staff. For `abstain`, withhold the
automatic reply. If the quality criterion includes a reopen window or customer
feedback, store the decision ID and evaluate later. Missing feedback leaves a
feedback-dependent criterion unknown. A human reply resolves its own workflow
and supplies no correctness evidence for the unsent draft.
