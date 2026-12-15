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
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DATASET_SIZE = 68;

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
 *   EVAL_MAX_TOTAL_TOKENS: "1500000"                         (quoted literal)
 *   EVAL_MAX_CASES: ${{ github.event.inputs.max_cases || '68' }}  (GH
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
      `EVAL_MAX_CASES=${DATASET_SIZE} EVAL_MAX_TOTAL_TOKENS=1500000 EVAL_MAX_COST_USD=3 pnpm eval:agent`,
    ),
  );
});

test("both full runs retain the token and cost safeguards", () => {
  for (const path of [AGENT_EVALS_PATH, RELEASE_READINESS_PATH]) {
    const yamlText = readWorkflow(path);
    assert.equal(extractEnvNumber(yamlText, "EVAL_MAX_TOTAL_TOKENS"), 1_500_000);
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
  // (the same full 68-case run agent-evals.yml budgets 60 minutes for on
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
