#!/usr/bin/env node
/**
 * #295 integration correction (independent review, finding 2): a durable
 * repository-level regression that reads the REAL workflow YAML — not a
 * hand-mirrored constant inside a package test — and proves both full-suite
 * CI routes (the normal `agent-evals.yml` PR/push route, and the
 * `release-readiness.yml` certification route) cap the eval suite at least
 * as large as the dataset actually is, with compatible token/cost budgets
 * between the two. This is what stops either workflow's cap from silently
 * regressing (e.g. back to 25) while every other test stays green — the
 * prior fix only hard-coded `CI_DEFAULT_MAX_CASES = 66` inside
 * `packages/agent/src/evals/dataset/story-manifest-cases.test.ts` without
 * ever reading either workflow file, so a YAML regression alone couldn't
 * turn that test red.
 *
 * `DATASET_SIZE` mirrors the exact total in packages/agent/src/evals/dataset/cases.test.ts.
 * Plain node --test cannot import the unbuilt TypeScript dataset.
 *
 * Run: `pnpm ci:scripts:test` (also matched by the `ci:scripts:test`
 * glob directly).
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DATASET_SIZE = 75;

const AGENT_EVALS_PATH = ".github/workflows/agent-evals.yml";
const RELEASE_READINESS_PATH = ".github/workflows/release-readiness.yml";

function readWorkflow(relativePath) {
  return readFileSync(`${REPO_ROOT}/${relativePath}`, "utf8");
}

/**
 * Deliberately naive line-based extraction, not a full YAML parser (this
 * repo has no `yaml` dependency) — good enough for the flat,
 * single-occurrence-per-file `KEY: <value>` env lines both workflows
 * actually use. Handles two shapes seen in the real files:
 *
 *   EVAL_MAX_TOTAL_TOKENS: "1800000"                         (quoted literal)
 *   EVAL_MAX_CASES: ${{ github.event.inputs.max_cases || '75' }}  (GH
 *     expression with a single-quoted fallback — the value the normal
 *     PR/push route actually uses, since `github.event.inputs.max_cases`
 *     is only set for `workflow_dispatch`)
 *
 * Throws if the key isn't found or neither shape matches, so a workflow
 * edit that changes this shape fails this test loud instead of silently
 * mis-parsing into a false pass.
 */
function extractEnvNumber(yamlText, key) {
  const line = yamlText.split("\n").find((candidate) => candidate.trim().startsWith(`${key}:`));
  if (line === undefined) {
    throw new Error(`${key} not found as an env line in workflow YAML`);
  }
  const quoted = line.match(/:\s*"([^"]+)"/);
  if (quoted) return Number(quoted[1]);
  const fallbackExpression = line.match(/\|\|\s*'([^']+)'/);
  if (fallbackExpression) return Number(fallbackExpression[1]);
  throw new Error(`${key} line didn't match a quoted literal or a GH-expression fallback: ${line}`);
}

function extractJobTimeoutMinutes(yamlText) {
  const match = yamlText.match(/^\s*timeout-minutes:\s*(\d+)\s*$/m);
  if (!match) {
    throw new Error("timeout-minutes not found in workflow YAML");
  }
  return Number(match[1]);
}

test("agent-evals.yml's default EVAL_MAX_CASES covers the full dataset", () => {
  const yamlText = readWorkflow(AGENT_EVALS_PATH);
  const maxCases = extractEnvNumber(yamlText, "EVAL_MAX_CASES");
  assert.ok(
    maxCases >= DATASET_SIZE,
    `agent-evals.yml's EVAL_MAX_CASES default (${maxCases}) must be >= the ${DATASET_SIZE}-case dataset`,
  );
});

test("agent-evals.yml's manual dispatch defaults to the full dataset", () => {
  const yamlText = readWorkflow(AGENT_EVALS_PATH);
  const dispatch = yamlText.match(/^ {6}max_cases:\n(?:^ {8}.*\n)*?^ {8}default: "(\d+)"/m);
  assert.equal(Number(dispatch?.[1]), DATASET_SIZE);
});

test("the documented full run uses the same case, token and cost caps", () => {
  const readme = readFileSync(`${REPO_ROOT}/packages/agent/README.md`, "utf8");
  assert.ok(
    readme.includes(
      `EVAL_MAX_CASES=${DATASET_SIZE} EVAL_MAX_TOTAL_TOKENS=1800000 EVAL_MAX_COST_USD=3 pnpm eval:agent`,
    ),
  );
});

test("the agent guide accounts for all 45 behavioral cases in the full run", () => {
  const readme = readFileSync(`${REPO_ROOT}/packages/agent/README.md`, "utf8");
  assert.match(readme, /75 cases include 30 base questions and all 45 behavioral cases/);
  assert.match(readme, /75 cases with limits of 1,800,000 tokens and \$3 estimated cost per run/);
});

test("both full runs retain the token and cost safeguards", () => {
  for (const path of [AGENT_EVALS_PATH, RELEASE_READINESS_PATH]) {
    const yamlText = readWorkflow(path);
    assert.equal(extractEnvNumber(yamlText, "EVAL_MAX_TOTAL_TOKENS"), 1_800_000);
    assert.equal(extractEnvNumber(yamlText, "EVAL_MAX_COST_USD"), 3);
  }
});

test("release-readiness.yml's EVAL_MAX_CASES covers the full dataset", () => {
  const yamlText = readWorkflow(RELEASE_READINESS_PATH);
  const maxCases = extractEnvNumber(yamlText, "EVAL_MAX_CASES");
  assert.ok(
    maxCases >= DATASET_SIZE,
    `release-readiness.yml's EVAL_MAX_CASES (${maxCases}) must be >= the ${DATASET_SIZE}-case dataset — ` +
      "a certification run must not silently skip most of the dataset it claims to certify",
  );
});

test("release-readiness.yml's token/cost budgets are at least as large as agent-evals.yml's", () => {
  const agentEvalsText = readWorkflow(AGENT_EVALS_PATH);
  const releaseReadinessText = readWorkflow(RELEASE_READINESS_PATH);

  const agentEvalsTokens = extractEnvNumber(agentEvalsText, "EVAL_MAX_TOTAL_TOKENS");
  const agentEvalsCost = extractEnvNumber(agentEvalsText, "EVAL_MAX_COST_USD");
  const releaseReadinessTokens = extractEnvNumber(releaseReadinessText, "EVAL_MAX_TOTAL_TOKENS");
  const releaseReadinessCost = extractEnvNumber(releaseReadinessText, "EVAL_MAX_COST_USD");

  assert.ok(
    releaseReadinessTokens >= agentEvalsTokens,
    `release-readiness.yml's EVAL_MAX_TOTAL_TOKENS (${releaseReadinessTokens}) must be >= ` +
      `agent-evals.yml's (${agentEvalsTokens}) — both certify the same full dataset`,
  );
  assert.ok(
    releaseReadinessCost >= agentEvalsCost,
    `release-readiness.yml's EVAL_MAX_COST_USD (${releaseReadinessCost}) must be >= ` +
      `agent-evals.yml's (${agentEvalsCost}) — both certify the same full dataset`,
  );
});

test("release-readiness.yml's job timeout budgets more time than agent-evals.yml's alone", () => {
  const agentEvalsText = readWorkflow(AGENT_EVALS_PATH);
  const releaseReadinessText = readWorkflow(RELEASE_READINESS_PATH);

  const agentEvalsTimeout = extractJobTimeoutMinutes(agentEvalsText);
  const releaseReadinessTimeout = extractJobTimeoutMinutes(releaseReadinessText);

  // release-readiness's single job runs the ENTIRE pyramid — unit,
  // db-integration, e2e-smoke, mcp-protocol, retrieval-eval, agent-evals
  // (the same full 75-case run agent-evals.yml budgets 60 minutes for on
  // its own), production-scripted-chat-refused, production-e2e,
  // production-chat-live, and production-lighthouse — plus its own
  // up-front Gemini slot wait. Its timeout must strictly exceed
  // agent-evals.yml's own job timeout, or the certification run can't even
  // fit the one step agent-evals.yml itself needs 60 minutes for.
  assert.ok(
    releaseReadinessTimeout > agentEvalsTimeout,
    `release-readiness.yml's job timeout (${releaseReadinessTimeout}m) must exceed agent-evals.yml's ` +
      `(${agentEvalsTimeout}m) — release-readiness runs that same full eval suite plus the rest of the pyramid`,
  );
});

test("agent evals ingest the candidate into an isolated branch and always clean it up", () => {
  const yaml = readWorkflow(AGENT_EVALS_PATH);
  assert.doesNotMatch(yaml, /secrets\.DATABASE_URL/);
  const steps = yaml.split(/^ {6}- name: /m);
  const commands = [
    "node scripts/ci/gemini-slot.mjs",
    "pnpm turbo run build",
    "node scripts/ci/retrieval-eval/neon-branch.mjs create",
    "pnpm --filter @hire-me-mcp/core db:migrate",
    "pnpm ingest",
    "sleep 65",
    "pnpm eval:agent",
  ];
  let last = -1;
  for (const command of commands) {
    const idx = steps.findIndex((step) => step.includes(`run: ${command}`));
    assert.ok(idx > last, `missing or out of order: ${command}`);
    assert.match(steps[idx], /if: steps\.secrets-check\.outputs\.available == 'true'/);
    last = idx;
  }
  const cleanup = steps.findIndex((s) =>
    s.includes("run: node scripts/ci/retrieval-eval/neon-branch.mjs delete"),
  );
  assert.ok(cleanup > last);
  assert.match(steps[cleanup], /if: always\(\) && steps\.neon-branch\.outcome == 'success'/);
  assert.match(
    steps[cleanup],
    /NEON_BRANCH_ID: \$\{\{ steps\.neon-branch\.outputs\.branch-id \}\}/,
  );
});

test("agent evals skip irrelevant and untrusted runs but fail on missing trusted credentials", (t) => {
  const yaml = readWorkflow(AGENT_EVALS_PATH);
  const step = yaml.split(/^ {6}- name: /m).find((s) => s.includes("id: secrets-check"));
  assert.match(step, /github\.event\.pull_request\.head\.repo\.full_name != github\.repository/);
  assert.match(step, /github\.actor == 'dependabot\[bot\]'/);
  assert.match(step, /github\.event\.pull_request\.user\.login == 'dependabot\[bot\]'/);
  assert.match(step, /RELEVANT: \$\{\{ steps\.relevance\.outputs\.relevant \}\}/);
  const script = step.split("run: |\n")[1].replace(/^ {10}/gm, "");
  const env = {
    RELEVANT: "true",
    UNTRUSTED: "false",
    GOOGLE_GENERATIVE_AI_API_KEY: "test",
    NEON_API_KEY: "test",
    NEON_PROJECT_ID: "test",
  };
  const dir = mkdtempSync(join(tmpdir(), "eval-secrets-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, "output");
  const run = (overrides) => {
    rmSync(output, { force: true });
    return spawnSync("bash", ["-ec", script], {
      env: { ...env, ...overrides, GITHUB_OUTPUT: output },
      encoding: "utf8",
    });
  };
  for (const overrides of [{ RELEVANT: "false" }, { UNTRUSTED: "true" }]) {
    const result = run({ ...overrides, NEON_API_KEY: "" });
    assert.equal(result.status, 0);
    assert.equal(readFileSync(output, "utf8").trim(), "available=false");
  }
  for (const key of ["GOOGLE_GENERATIVE_AI_API_KEY", "NEON_API_KEY", "NEON_PROJECT_ID"]) {
    const result = run({ [key]: "" });
    assert.equal(result.status, 1, key);
    assert.match(result.stdout, /::error::/);
  }
  assert.equal(run({}).status, 0);
  assert.equal(readFileSync(output, "utf8").trim(), "available=true");
});
