/**
 * TypeScript / JavaScript SDK for Warm Winter Gate.
 *
 * Gate returns act, escalate or abstain for a proposed action. The application
 * owns authorization and execution.
 *
 * Zero dependencies (built-in `fetch`; Node 18+ or trusted server-side edge runtimes).
 * Keep the Gate key server-side.
 *
 * See the TypeScript SDK README for explicit verdict routing and deferred reporting.
 */

export const VERSION = "0.3.1";

export type Verdict = "act" | "escalate" | "abstain";
export type CellState = "verified" | "provisional" | "ungrounded";
export type Stakes = "low" | "medium" | "high";
export type Outcome = "success" | "failure" | "abstained";

export interface ConsultationContext {
  sourceRef: string;
  usefulnessConfidence: number;
  taskRef?: string;
  runId?: string;
}


export interface Decision {
  decisionId: string;
  verdict: Verdict;
  cellState: CellState;
  calibratedConfidence: number | null;
  statedConfidence: number;
  stakes: Stakes;
  reasons: string[];
  cell: Record<string, unknown>;
  replayed: boolean;
}

export class WarmWinterError extends Error {
  constructor(public status: number, public detail: string) {
    super(`[${status}] ${detail}`);
    this.name = "WarmWinterError";
  }
}

export interface WarmWinterOptions {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  /** Emit one prompt-blind branded line for each verdict. Defaults to true. */
  logVerdicts?: boolean;
  /** Replace console.info with an application logger. */
  logger?: (message: string) => void;
}

const DEFAULT_BASE_URL = "https://api.warmwinter.io";

export class WarmWinter {
  private apiKey: string;
  private baseUrl: string;
  private timeoutMs: number;
  private logVerdicts: boolean;
  private logger: (message: string) => void;

  constructor(opts: WarmWinterOptions) {
    if (!opts.apiKey) throw new Error("apiKey is required (mint one at /api/v1/gate/keys)");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.logVerdicts = opts.logVerdicts ?? true;
    this.logger = opts.logger ?? console.info;
  }

  private logDecision(decision: Decision, domain: string, decisionType: string): void {
    if (!this.logVerdicts) return;
    this.logger(
      `[warmwinter] ${decision.verdict.toUpperCase()} | ${domain}/${decisionType} | ` +
      `${decision.cellState} | ${decision.stakes} stakes`,
    );
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const resp = await fetch(this.baseUrl + path, {
        method,
        headers: { "X-Api-Key": this.apiKey, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await resp.text();
      const data = text ? JSON.parse(text) : {};
      if (!resp.ok) throw new WarmWinterError(resp.status, data?.detail ?? text);
      return data as T;
    } finally {
      clearTimeout(t);
    }
  }

  /** Discover admitted calculations using an explicit consultation-only grant. */
  async consultationCapabilities(): Promise<Record<string, unknown>> {
    return this.request("GET", "/api/v1/gate/consultations/capabilities");
  }

  /** Relative dashboard link for the signed-in owner. Makes no request. */
  consultationReceiptPath(consultationId: string): string {
    if (typeof consultationId !== "string" || !consultationId ||
        /[^A-Za-z0-9_-]/.test(consultationId) || consultationId === "capabilities") {
      throw new TypeError("Expected a consultation ID");
    }
    return "/dashboard?consultation=" + consultationId;
  }

  /** Retrieve the retained reading using the original consultation grant. */
  async getConsultation(consultationId: string): Promise<Record<string, unknown>> {
    this.consultationReceiptPath(consultationId);
    return this.request("GET", "/api/v1/gate/consultations/" + consultationId);
  }

  /** Descriptive native queue reading; preserve the complete snake_case server envelope. */
  async consultQueue(args: {
    arrivalRate: number;
    serviceCapacity: number;
    rateUnit: "tasks/second" | "tasks/minute" | "tasks/hour";
    sourceRef: string;
    usefulnessConfidence: number;
    taskRef?: string;
    runId?: string;
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "queue-pressure",
      arrival_rate: args.arrivalRate,
      service_capacity: args.serviceCapacity,
      rate_unit: args.rateUnit,
      source_ref: args.sourceRef,
      usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null,
      run_id: args.runId ?? null,
    });
  }

  /** Native conservation-balance calculation on supplied flows, not a physical qualification. */
  async consultConservation(args: ConsultationContext & {
    inflows: number[]; outflows: number[]; generation: number[]; consumption: number[];
    rateUnit: "tasks/second" | "tasks/minute" | "tasks/hour" | "items/hour";
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "conservation-balance",
      inflows: args.inflows, outflows: args.outflows,
      generation: args.generation, consumption: args.consumption,
      rate_unit: args.rateUnit, source_ref: args.sourceRef,
      usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null, run_id: args.runId ?? null,
    });
  }

  /** Empirical lower-tail risk from supplied observations; no population forecast. */
  async consultTailRisk(args: ConsultationContext & {
    losses: number[]; alpha: number; lossUnit: "tasks" | "seconds" | "items";
    sampleBasis: "reported_observations" | "simulation" | "hypothesis";
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "empirical-tail-risk", losses: args.losses, alpha: args.alpha,
      loss_unit: args.lossUnit, sample_basis: args.sampleBasis,
      source_ref: args.sourceRef, usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null, run_id: args.runId ?? null,
    });
  }

  /** Diagnose supplied forecast/outcome pairs without certifying a model. */
  async consultCalibration(args: ConsultationContext & {
    pairs: Array<{ confidence: number; outcome: number }>;
    cohortRef: string; sampleBasis: "reported_observations" | "simulation" | "hypothesis";
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "cohort-calibration", pairs: args.pairs,
      cohort_ref: args.cohortRef, sample_basis: args.sampleBasis,
      source_ref: args.sourceRef, usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null, run_id: args.runId ?? null,
    });
  }

  /** Modeled net value of declared evidence, not an authorized decision. */
  async consultValueOfInformation(args: ConsultationContext & {
    branches: Array<{ branch_ref: string; probability: number; best_utility: number }>;
    currentBestUtility: number; evidenceCost: number;
    utilityUnit: "utility_points" | "seconds_saved";
    scenarioRef: string; scenarioBasis: "simulation" | "hypothesis";
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "value-of-information", branches: args.branches,
      current_best_utility: args.currentBestUtility,
      evidence_cost: args.evidenceCost, utility_unit: args.utilityUnit,
      scenario_ref: args.scenarioRef, scenario_basis: args.scenarioBasis,
      source_ref: args.sourceRef, usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null, run_id: args.runId ?? null,
    });
  }

  /** Compare supplied modeled loss samples; does not generate scenarios. */
  async consultScenarios(args: ConsultationContext & {
    scenarios: Array<{ scenario_ref: string; losses: number[]; overhead_loss: number }>;
    baselineRef: string; horizonRef: string; alpha: number;
    lossUnit: "tasks" | "seconds" | "items"; scenarioBasis: "simulation" | "hypothesis";
    generatingModelRef: string; generatingModelVersion: string;
    generatingSeed: number | null;
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "scenario-risk-comparison", scenarios: args.scenarios,
      baseline_ref: args.baselineRef, horizon_ref: args.horizonRef,
      alpha: args.alpha, loss_unit: args.lossUnit, scenario_basis: args.scenarioBasis,
      generating_model_ref: args.generatingModelRef,
      generating_model_version: args.generatingModelVersion,
      generating_seed: args.generatingSeed, source_ref: args.sourceRef,
      usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null, run_id: args.runId ?? null,
    });
  }

  /** Describe event resolution times with censoring, not a forecast. */
  async consultResolutionTime(args: ConsultationContext & {
    observations: Array<{ case_ref: string; duration: number; event: 0 | 1 }>;
    horizons: number[]; timeUnit: "seconds" | "minutes" | "hours" | "days"; cohortRef: string; eventRef: string;
    sampleBasis: "reported_observations" | "simulation" | "hypothesis";
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations", {
      capability: "resolution-time", observations: args.observations,
      horizons: args.horizons, time_unit: args.timeUnit, cohort_ref: args.cohortRef,
      event_ref: args.eventRef, sample_basis: args.sampleBasis,
      source_ref: args.sourceRef, usefulness_confidence: args.usefulnessConfidence,
      task_ref: args.taskRef ?? null, run_id: args.runId ?? null,
    });
  }

  /** Report usefulness only; never an independently verified task success. */
  async consultationFeedback(
    consultationId: string,
    usefulness: "useful" | "already_known" | "incorrect" | "missing_context",
  ): Promise<Record<string, unknown>> {
    return this.request("POST", "/api/v1/gate/consultations/" + encodeURIComponent(consultationId)
      + "/feedback", { usefulness });
  }

  /** Request a judgment for a proposed action. */
  async decide(args: {
    domain: string;
    decisionType: string;
    statedConfidence: number;
    context?: Record<string, unknown>;
    stakes?: Stakes;
    candidateAction?: string;
    idempotencyKey?: string;
    onUngrounded?: "escalate" | "abstain";
  }): Promise<Decision> {
    const r = await this.request<any>("POST", "/api/v1/gate/decide", {
      domain: args.domain,
      decision_type: args.decisionType,
      stated_confidence: args.statedConfidence,
      context: args.context,
      stakes: args.stakes,
      candidate_action: args.candidateAction,
      idempotency_key: args.idempotencyKey,
      on_ungrounded: args.onUngrounded,
    });
    const decision: Decision = {
      decisionId: r.decision_id,
      verdict: r.verdict,
      cellState: r.cell_state,
      calibratedConfidence: r.calibrated_confidence ?? null,
      statedConfidence: r.stated_confidence ?? args.statedConfidence,
      stakes: r.stakes ?? args.stakes ?? "medium",
      reasons: r.reasons ?? [],
      cell: r.cell ?? {},
      replayed: r.replayed ?? false,
    };
    this.logDecision(decision, args.domain, args.decisionType);
    return decision;
  }

  /** Submit a caller-reported outcome for a decision. */
  async outcome(decisionId: string, outcome: Outcome, observed?: Record<string, unknown>) {
    return this.request<any>("POST", "/api/v1/gate/outcome", {
      decision_id: decisionId,
      outcome,
      observed,
    });
  }

  /** This account's live competence map (+ the cold-start backtest seed). */
  async frontier() {
    return this.request<any>("GET", "/api/v1/gate/frontier");
  }

  /**
   * Run `cheap` for act or `escalate` for either fallback verdict.
   * With `verify`, only the original result reaches the verifier and a completed
   * fallback reports abstained. This assumes the original proposal stays unexecuted.
   */
  async guard<T>(args: {
    domain: string;
    decisionType: string;
    statedConfidence: number;
    cheap: () => Promise<T> | T;
    escalate: () => Promise<T> | T;
    verify?: (result: T) => boolean;
    stakes?: Stakes;
    context?: Record<string, unknown>;
  }): Promise<T> {
    const d = await this.decide({
      domain: args.domain,
      decisionType: args.decisionType,
      statedConfidence: args.statedConfidence,
      stakes: args.stakes,
      context: args.context,
    });
    const tookCheap = d.verdict === "act";
    const result = await (tookCheap ? args.cheap() : args.escalate());
    if (args.verify) {
      if (tookCheap) {
        await this.outcome(d.decisionId, args.verify(result) ? "success" : "failure");
      } else {
        await this.outcome(d.decisionId, "abstained");
      }
    }
    return result;
  }
}
