#!/usr/bin/env node

import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import os from "node:os";
import { stdin as input, stdout as output } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PHASE_TIMEOUT_MS = 20 * 60 * 1000;

const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "summary", "mustFix"],
  properties: {
    verdict: { type: "string", enum: ["pass", "fail"] },
    summary: { type: "string" },
    mustFix: { type: "array", items: { type: "string" } },
  },
};

function formatPlan(plan) {
  const list = (items) =>
    items.length > 0 ? items.map((item) => `- ${item}`).join("\n") : "- None";
  return [
    `## Goal`,
    plan.goal,
    ``,
    `## Files`,
    list(plan.files),
    ``,
    `## Steps`,
    list(plan.steps),
    ``,
    `## Unchanged`,
    list(plan.unchanged),
    ``,
    `## Verification`,
    list(plan.verification),
    ``,
  ].join("\n");
}

async function latestPlanFile(sinceMs) {
  const dir = path.join(os.homedir(), ".grok", "sessions", "plans");
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return null;
  }
  let best = null;
  for (const name of names) {
    if (!name.endsWith(".plan.md")) continue;
    const file = path.join(dir, name);
    const info = await stat(file);
    if (info.mtimeMs + 2000 < sinceMs) continue;
    if (!best || info.mtimeMs > best.mtimeMs) {
      best = { file, mtimeMs: info.mtimeMs };
    }
  }
  return best?.file ?? null;
}

function structured(result) {
  return (
    result.structuredOutput ||
    result.structured_output ||
    parseModelJson(result.text || result.result || "")
  );
}

function usage() {
  return `Grok plans and reviews. Codex writes the code.

Usage:
  npm run team -- --check
  npm run team -- --plan-only -- "your task"
  npm run team -- "your task"
  npm run team -- --yes -- "your task"

Options:
  --check        Confirm grok and codex are installed and signed in
  --plan-only    Stop after Grok writes the plan
  --yes          Implement without asking after the plan
  --allow-dirty  Allow a dirty git tree
  --no-review    Skip Grok's review
  --help         Show this help
`;
}

function parseArgs(argv) {
  const flags = {
    check: false,
    planOnly: false,
    yes: false,
    allowDirty: false,
    review: true,
    help: false,
  };
  const rest = [];
  for (const arg of argv) {
    if (arg === "--check") flags.check = true;
    else if (arg === "--plan-only") flags.planOnly = true;
    else if (arg === "--yes") flags.yes = true;
    else if (arg === "--allow-dirty") flags.allowDirty = true;
    else if (arg === "--no-review") flags.review = false;
    else if (arg === "--help" || arg === "-h") flags.help = true;
    else if (arg === "--") continue;
    else rest.push(arg);
  }
  return { flags, task: rest.join(" ").trim() };
}

function run(
  command,
  args,
  { cwd = ROOT, inputText, timeoutMs = PHASE_TIMEOUT_MS, logPath, echo = true } = {},
) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const log = logPath ? createWriteStream(logPath, { flags: "a" }) : null;
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`${command} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (echo) process.stdout.write(text);
      log?.write(text);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (echo) process.stderr.write(text);
      log?.write(text);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      log?.end();
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      log?.end();
      resolve({ code: code ?? 1, stdout, stderr });
    });

    if (inputText != null) child.stdin.end(inputText);
    else child.stdin.end();
  });
}

async function capture(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? ROOT,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

function lastJsonObject(text) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.lastIndexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Grok did not return JSON");
  }
}

function parseModelJson(text) {
  const source = String(text || "");
  const fenced = source.match(/```json\s*([\s\S]*?)```/i);
  const raw = (fenced ? fenced[1] : source).trim();
  try {
    return JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    return null;
  }
}

async function git(args) {
  const result = await capture("git", args);
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `git ${args.join(" ")} failed`);
  }
  return result.stdout;
}

async function ensureCleanTree(allowDirty) {
  const status = (await git(["status", "--porcelain"])).trim();
  if (status && !allowDirty) {
    throw new Error(
      "Working tree is dirty. Commit or stash first, or pass --allow-dirty.",
    );
  }
}

async function checkTools() {
  const grokVersion = await capture("grok", ["--version"]);
  const grokWho = await capture("grok", ["whoami"]);
  const codexVersion = await capture("codex", ["--version"]);
  const codexLogin = await capture("codex", ["login", "status"]);

  const lines = [
    grokVersion.code === 0 ? grokVersion.stdout.trim() : "grok: missing",
    grokWho.stdout.includes("Login successful") || grokWho.stdout.includes("Logged in")
      ? "grok: signed in"
      : "grok: not signed in",
    codexVersion.code === 0 ? codexVersion.stdout.trim() : "codex: missing",
    /logged in/i.test(codexLogin.stdout + codexLogin.stderr)
      ? "codex: signed in"
      : "codex: not signed in",
  ];
  for (const line of lines) console.log(line);
  const ok =
    grokVersion.code === 0 &&
    grokWho.code === 0 &&
    codexVersion.code === 0 &&
    /logged in/i.test(codexLogin.stdout + codexLogin.stderr);
  if (!ok) process.exitCode = 1;
}

async function runGrok({ prompt, promptFile, logPath, rulesFile, planMode }) {
  await writeFile(promptFile, prompt, "utf8");
  const rules = await readFile(rulesFile, "utf8");
  const startedAt = Date.now();
  const args = [
    "--prompt-file",
    promptFile,
    "--cwd",
    ROOT,
    "--always-approve",
    "--sandbox",
    "read-only",
    "--output-format",
    "json",
    "--max-turns",
    "40",
    "--no-memory",
    "--rules",
    rules,
  ];
  if (planMode) args.push("--permission-mode", "plan");
  else args.push("--no-plan");
  const result = await run("grok", args, { logPath, echo: false });
  if (result.code !== 0) {
    throw new Error(`Grok exited with ${result.code}`);
  }
  return { result: lastJsonObject(result.stdout), startedAt };
}

async function runCodex({ prompt, logPath, lastMessagePath }) {
  const result = await run(
    "codex",
    [
      "exec",
      "--cd",
      ROOT,
      "--approve-for-me",
      "--output-last-message",
      lastMessagePath,
      "-",
    ],
    { inputText: prompt, logPath },
  );
  if (result.code !== 0) {
    throw new Error(`Codex exited with ${result.code}`);
  }
}

async function runChecks(logPath) {
  const commands = [
    ["npm", ["test"]],
    ["npm", ["run", "typecheck"]],
    ["npm", ["run", "lint"]],
  ];
  const results = [];
  for (const [command, args] of commands) {
    const result = await run(command, args, { logPath, timeoutMs: 5 * 60 * 1000 });
    results.push({
      command: [command, ...args].join(" "),
      code: result.code,
    });
    if (result.code !== 0) break;
  }
  return results;
}

async function askToImplement() {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input, output });
  try {
    const answer = (await rl.question("Implement this plan with Codex? [y/N] ")).trim();
    return /^y(es)?$/i.test(answer);
  } finally {
    rl.close();
  }
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function main() {
  const { flags, task } = parseArgs(process.argv.slice(2));
  if (flags.help || (!flags.check && !task)) {
    console.log(usage());
    process.exitCode = flags.help ? 0 : 1;
    return;
  }
  if (flags.check) {
    await checkTools();
    return;
  }

  await ensureCleanTree(flags.allowDirty);

  const runDir = path.join(ROOT, ".team", "runs", stamp());
  await mkdir(runDir, { recursive: true });
  const planPromptFile = path.join(runDir, "plan-prompt.txt");
  const reviewPromptFile = path.join(runDir, "review-prompt.txt");
  const planPath = path.join(runDir, "plan.md");
  const reviewPath = path.join(runDir, "review.json");
  const grokLog = path.join(runDir, "grok.log");
  const codexLog = path.join(runDir, "codex.log");
  const checksLog = path.join(runDir, "checks.log");

  console.log(`Run folder: ${runDir}`);
  console.log("Grok is writing the plan...");

  const planRun = await runGrok({
    promptFile: planPromptFile,
    logPath: grokLog,
    planMode: true,
    rulesFile: path.join(ROOT, ".grok/prompts/project-manager.md"),
    prompt: `Plan this task for Codex. Do not edit application files.

Task:
${task}

Write a plan Codex can implement. Include the goal, files to change, concrete steps, what must stay the same, and verification with npm test, npm run typecheck, npm run lint, and browser checks if the UI changes.`,
  });

  const grokPlanFile = await latestPlanFile(planRun.startedAt);
  let planText = "";
  if (grokPlanFile) {
    planText = (await readFile(grokPlanFile, "utf8")).trim();
  } else {
    const parsed = structured(planRun.result);
    if (parsed?.goal && Array.isArray(parsed.steps)) planText = formatPlan(parsed);
    else planText = String(planRun.result.text || planRun.result.result || "").trim();
  }
  if (!planText) throw new Error("Grok returned an empty plan");
  await writeFile(planPath, `${planText}\n`, "utf8");
  console.log(`\n${planText}\n\nPlan saved to ${planPath}\n`);

  if (flags.planOnly) return;

  const approved = flags.yes || (await askToImplement());
  if (!approved) {
    console.log("Stopped after the plan. Re-run with --yes to let Codex implement it.");
    process.exitCode = 2;
    return;
  }

  const baselineStatus = await git(["status", "--porcelain"]);
  const baselineDiff = await git(["diff"]);
  const developerRules = await readFile(path.join(ROOT, ".grok/prompts/developer.md"), "utf8");
  const implement = async (extra) => {
    const lastMessagePath = path.join(runDir, extra ? "codex-fix.md" : "codex.md");
    await runCodex({
      logPath: codexLog,
      lastMessagePath,
      prompt: `${developerRules}

Approved plan:
${planText}

Original task:
${task}
${extra ? `\nGrok asked for these fixes:\n${extra}\n` : ""}
Implement the plan now. Do not commit.`,
    });
  };

  console.log("Codex is implementing the plan...");
  await implement();

  console.log("Running tests, typecheck, and lint...");
  let checks = await runChecks(checksLog);

  const review = async () => {
    const statusAfter = await git(["status", "--porcelain"]);
    const diffAfter = await git(["diff"]);
    const reviewRun = await runGrok({
      promptFile: reviewPromptFile,
      logPath: grokLog,
      planMode: false,
      rulesFile: path.join(ROOT, ".grok/prompts/reviewer.md"),
      prompt: `Review Codex's work against the approved plan.

Task:
${task}

Plan:
${planText}

Check results:
${checks.map((item) => `${item.command}: exit ${item.code}`).join("\n")}

Review only what changed after Codex started. Existing uncommitted work from before Codex is out of scope.

Status before Codex:
${baselineStatus || "(clean)"}

Status after Codex:
${statusAfter || "(clean)"}

Diff before Codex:
${baselineDiff || "(no diff)"}

Diff after Codex:
${diffAfter || "(no diff)"}

Reply with one JSON object in a \`\`\`json fence and nothing else.
Schema: ${JSON.stringify(REVIEW_SCHEMA)}`,
    });
    const verdict = structured(reviewRun.result);
    if (!verdict || (verdict.verdict !== "pass" && verdict.verdict !== "fail")) {
      throw new Error("Grok review did not return a pass/fail verdict");
    }
    await writeFile(reviewPath, `${JSON.stringify(verdict, null, 2)}\n`, "utf8");
    return verdict;
  };

  if (flags.review) {
    console.log("Grok is reviewing the change...");
    let verdict = await review();
    console.log(`Review: ${verdict.verdict}. ${verdict.summary}`);
    if (verdict.verdict === "fail" && verdict.mustFix.length > 0) {
      console.log("Codex is fixing Grok's review...");
      await implement(verdict.mustFix.map((item) => `- ${item}`).join("\n"));
      checks = await runChecks(checksLog);
      verdict = await review();
      console.log(`Review after fixes: ${verdict.verdict}. ${verdict.summary}`);
    }
    if (verdict.verdict !== "pass" || checks.some((item) => item.code !== 0)) {
      process.exitCode = 1;
    }
  } else if (checks.some((item) => item.code !== 0)) {
    process.exitCode = 1;
  }

  const statusAfter = await git(["status", "--porcelain"]);
  const changed =
    statusAfter !== baselineStatus || (await git(["diff"])) !== baselineDiff;
  console.log(changed ? `\nWorking tree changed after Codex.` : "\nNo new file changes from Codex.");
  console.log(`Logs: ${runDir}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
