# warmwinter (TypeScript / JavaScript SDK)

Call Gate before a proposed action, then route its judgment in your application.
The SDK uses built-in `fetch` and has no runtime dependencies. The example runs
in trusted Node.js application code where the Gate key stays server-side.

```sh
npm install warmwinter
```

## Route a proposal

This example assesses an email tool call. Keep the tool arguments and message
local. `proposalId` is a generated opaque ID for this proposal, reused only for
a retry of the same decision request.

```ts
import { WarmWinter, type Outcome } from "warmwinter";

const apiKey = process.env.WARMWINTER_API_KEY;
if (!apiKey) throw new Error("Set an authorized Gate key");
const ww = new WarmWinter({ apiKey });

async function assessEmail(confidence: number, proposalId: string) {
  const decision = await ww.decide({
    domain: "agent", decisionType: "tool:send_email",
    statedConfidence: confidence, stakes: "high",
    onUngrounded: "abstain", idempotencyKey: proposalId,
  });
  if (decision.replayed) {
    return { decisionId: decision.decisionId, disposition: "reconcile" };
  }
  switch (decision.verdict) {
    case "act":
      return { decisionId: decision.decisionId, disposition: "consider_execution" };
    case "escalate":
      return { decisionId: decision.decisionId, disposition: "request_authorized_review" };
    case "abstain":
      return { decisionId: decision.decisionId, disposition: "withhold" };
    default:
      return { decisionId: decision.decisionId, disposition: "hold" };
  }
}

async function reportProposal(decisionId: string, outcome: Outcome | null) {
  if (outcome !== null) {
    return ww.outcome(decisionId, outcome);
  }
}
```

For source qualification, build in `typescript/` and replace the package import
with `./dist/warmwinter.js`.

Save the returned ID with the local proposal and execution record.
`consider_execution` still requires your application's permissions, argument
validation, approvals and action deduplication. An `escalate` is a request for
review. An `abstain` withholds the original proposal. On `reconcile`, check the
execution record before taking any action. Let a decision exception reach your
application's hold or review path.

Call `reportProposal` when local evidence establishes the outcome of the original
proposal. Use `abstained` for deliberate nonexecution and `null` for pending or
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
`logVerdicts: false` to disable it or `logger: (line) => appLogger.info(line)`
to route it. The SDK sends supplied `context`, `candidateAction` and `observed`
separately in requests. Use fixed, non-sensitive coordinates and omit private
content. See [privacy, calibration and retry guidance](https://github.com/ricovigil1/warmwinter-sdk/blob/2c140f8c06e2d3359651577566771f6c81a10594/README.md).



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

Published SDK **0.3.0** supports queue-pressure only. This development branch adds all seven consultation helpers; they are not in an installed package until a separately approved SDK release. For source verification, build from `typescript/` with
`npm ci` and `npm run build` and import the local output below. For an accepted
registry release at 0.3.0 or later, import from `warmwinter` instead. Registry
availability follows the separately accepted release, not a source merge.

Use a consultation-only key explicitly granted by a signed-in human through the
existing key-management flow (`scopes: "consultation"` with `host_type` and
`host_ref`). Gate/observer keys do not gain consultation access. No automatic
grants or consultation hooks are installed.

```ts
import { WarmWinter } from "./dist/warmwinter.js";

const apiKey = process.env.WARMWINTER_CONSULTATION_KEY;
if (!apiKey) throw new Error("Set an explicitly granted consultation key");
const ww = new WarmWinter({ apiKey });
const capabilities = await ww.consultationCapabilities();
const reading = await ww.consultQueue({
  arrivalRate: 8, serviceCapacity: 10, rateUnit: "tasks/minute",
  sourceRef: "my-task:rates", usefulnessConfidence: 0.6,
  // taskRef: "my-task:capacity", runId: "existing-owned-run-id",
});
// Only after actually assessing this reading's usefulness:
// await ww.consultationFeedback(String(reading.consultation_id), "useful");
```

Inputs use camelCase; consultation responses keep the complete **snake_case**
server envelope, including future metadata. Units are `tasks/second`,
`tasks/minute` or `tasks/hour`. Optional task/run references do not create or
authenticate a host run. `usefulnessConfidence` forecasts usefulness, not input
certainty or authority. Feedback accepts `useful`, `already_known`, `incorrect`
or `missing_context`; it remains self-reported, not a verified task outcome.

Preserve assumptions, provenance, uncertainty, limits and advisory status when
using the reading. Overload pressure can be `null` with an explicit
`nonfinite_values` marker; it is not zero. Server denials (including revocation,
missing scope, invalid input and exhausted limits) throw the existing
`WarmWinterError`; there are no automatic retries or fallback Gate decisions.
Revocation blocks subsequent requests, without cancelling admitted requests or
erasing retained evidence.

Offline verification: `npm test` from `typescript/` (build, legacy logging tests
and consultation contracts).

## Reopen a calculation (source checkout only, after 0.3.1)

Use the original consultation grant to retrieve a saved reading without submitting another decision. Starting with the reading above, run the following in the same scope.

```typescript
const id = reading.consultation_id;
if (typeof id !== "string") throw new Error("Missing consultation ID");
const saved = await ww.getConsultation(id);
const ownerPath = ww.consultationReceiptPath(id);
```

Resolve the relative path against your trusted dashboard origin (https://www.warmwinter.io for hosted accounts). Give the link privately to the account owner. It contains the decision ID and grants no access. The owner signs in separately. Never include a key or reading in the URL. The SDK accepts IDs containing ASCII letters, digits, underscores and hyphens, excluding the reserved capabilities route.
