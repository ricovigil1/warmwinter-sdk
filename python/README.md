# warmwinter (Python SDK)

Call Gate before a proposed action, then route its judgment in your application.
The SDK uses the Python standard library.

```sh
pip install warmwinter
```

## Route a proposal

This example assesses an email tool call from trusted application code. Keep
the tool arguments and message local. `proposal_id` is a generated opaque ID
for this proposal, reused only for a retry of the same decision request.

```python
import os
from typing import Literal, Optional
from warmwinter import WarmWinter

ww = WarmWinter(api_key=os.environ["WARMWINTER_API_KEY"])

def assess_email(confidence: float, proposal_id: str):
    decision = ww.decide(
        domain="agent", decision_type="tool:send_email",
        stated_confidence=confidence, stakes="high",
        on_ungrounded="abstain", idempotency_key=proposal_id,
    )
    if decision.replayed:
        return decision.decision_id, "reconcile"
    if decision.verdict == "act":
        return decision.decision_id, "consider_execution"
    if decision.verdict == "escalate":
        return decision.decision_id, "request_authorized_review"
    if decision.verdict == "abstain":
        return decision.decision_id, "withhold"
    return decision.decision_id, "hold"

def report_proposal(
    decision_id: str,
    outcome: Optional[Literal["success", "failure", "abstained"]],
):
    if outcome is not None:
        return ww.outcome(decision_id, outcome)
```

Save the returned ID with the local proposal and execution record.
`consider_execution` still requires your application's permissions, argument
validation, approvals and action deduplication. An `escalate` is a request for
review. An `abstain` withholds the original proposal. On `reconcile`, check the
execution record before taking any action. Let a decision exception reach your
application's hold or review path.

Call `report_proposal` when local evidence establishes the outcome of the original
proposal. Use `abstained` for deliberate nonexecution and `None` for pending or
unknown execution or results. A fallback's success belongs to the fallback.
If the report fails, reconcile by decision ID without executing again. Ordinary
reports do not supply independently verified evidence.

## Convenience helper and logging

Use `guard()` when one fallback callback is appropriate for both `escalate` and
`abstain`. It calls `cheap` for `act` and returns the selected callback's
result. With `verify` supplied it verifies only the original path and reports
`abstained` after a completed fallback. Without `verify` it makes no report.
Use `decide()` for separate dispositions, replay handling or deferred outcomes.

The verdict log includes the decision coordinates, cell state and stakes. Use
`log_verdicts=False` to disable it or `logger=my_logger.info` to route it.
The SDK sends supplied `context`, `candidate_action` and `observed` separately
in requests. Use fixed, non-sensitive coordinates and omit private content.
See [privacy, calibration and retry guidance](https://github.com/ricovigil1/warmwinter-sdk/blob/2c140f8c06e2d3359651577566771f6c81a10594/README.md).



The current source exposes `consult_queue`, `consult_conservation`, `consult_tail_risk`,
`consult_calibration`, `consult_value_of_information`, `consult_scenarios`,
and `consult_resolution_time` (TypeScript: corresponding `consultQueue`,
`consultConservation`, `consultTailRisk`, `consultCalibration`,
`consultValueOfInformation`, `consultScenarios`, `consultResolutionTime`).
Each requires a separate **consultation-only** key; calls persist advisory
evidence and cannot certify a runtime, grant execution authority, or establish
independently verified task outcomes. Discovery with the authenticated
`consultation_capabilities` / `consultationCapabilities` call remains authoritative.
## Native computational consultation

Published SDK **0.3.0** supports queue-pressure only. This development branch adds all seven consultation helpers; they are not in an installed package until a separately approved SDK release. For source verification, run from `python/`. Registry
availability follows the separately accepted release, not a source merge.

Use a consultation-only key explicitly granted by a signed-in human through the
existing key-management flow (`scopes: "consultation"` with `host_type` and
`host_ref`). Existing Gate/observer keys do not gain consultation access. Keep the
key in your environment; these helpers do not mint grants or enable automatic
consultation.

```python
import os
from warmwinter import WarmWinter

ww = WarmWinter(api_key=os.environ["WARMWINTER_CONSULTATION_KEY"])
capabilities = ww.consultation_capabilities()
reading = ww.consult_queue(
    arrival_rate=8.0, service_capacity=10.0, rate_unit="tasks/minute",
    source_ref="my-task:rates", usefulness_confidence=0.6,
    # task_ref="my-task:capacity", run_id="existing-owned-run-id",
)
# Only after actually assessing this reading's usefulness:
# ww.consultation_feedback(reading["consultation_id"], "useful")
```

Units are `tasks/second`, `tasks/minute` or `tasks/hour`. Optional task/run
references are preserved; creating or authenticating a run remains a separate
host flow. `usefulness_confidence` forecasts usefulness, not input certainty or
authority. Feedback accepts `useful`, `already_known`, `incorrect` or
`missing_context`; it remains self-reported and does not verify a task outcome.

Responses retain the complete server envelope: assumptions, units, provenance,
unknown uncertainty, limits, advisory status and pending independent outcome.
Overload pressure can be `None` with an explicit `nonfinite_values` marker; do not
interpret it as zero. Server denials (including revocation, missing scope, invalid
input and exhausted limits) raise the existing `WarmWinterError`; helpers do not
retry or fall back to ordinary Gate decisions. A revoked key blocks subsequent
requests but does not cancel an admitted request or erase retained evidence.

Offline verification: `python -m unittest discover -v` from `python/`.

## Reopen a calculation (source checkout only, after 0.3.1)

Use the original consultation grant to retrieve a saved reading without submitting another decision. Starting with the reading above, run the following in the same scope.

```python
key = reading["consultation_id"]
saved = ww.get_consultation(key)
owner_path = ww.consultation_receipt_path(key)
```

Resolve the relative path against your trusted dashboard origin (https://www.warmwinter.io for hosted accounts). Give the link privately to the account owner. It contains the decision ID and grants no access. The owner signs in separately. Never include a key or reading in the URL. The SDK accepts IDs containing ASCII letters, digits, underscores and hyphens, excluding the reserved capabilities route.
