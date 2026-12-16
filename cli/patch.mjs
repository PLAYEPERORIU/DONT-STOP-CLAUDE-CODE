import { createTwoFilesPatch } from "diff";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { allowed, requireClean } from "./context.mjs";
import { edits, formatPrompt } from "./schema.mjs";
import { move, record } from "./store.mjs";
export function makePatch(sources, proposal) {
  const groups = new Map();
  for (const { path, before, after } of edits.parse(proposal).changes) {
    if (!allowed(path) || !Object.hasOwn(sources, path))
      throw Error("Model selected a file outside the supplied context.");
    const original = sources[path];
    const start = original.indexOf(before);
    if (start < 0 || original.lastIndexOf(before) !== start)
      throw Error(`Ambiguous or missing edit in ${path}.`);
    if (before === after || /[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(after))
      throw Error("Invalid replacement text.");
    if (!groups.has(path)) groups.set(path, []);
    groups.get(path).push({ start, end: start + before.length, after });
  }
  let patch = "";
  for (const [path, ranges] of groups) {
    const original = sources[path];
    let content = original;
    let limit = original.length;
    for (const { start, end, after } of ranges.sort(
      (a, b) => b.start - a.start,
    )) {
      if (end > limit) throw Error("Model edits overlap.");
      content = content.slice(0, start) + after + content.slice(end);
      limit = start;
    }
    if (original !== content)
      patch += createTwoFilesPatch(
        "a/" + path,
        "b/" + path,
        original,
        content,
        "",
        "",
        { context: 3 },
      );
  }
  if (!patch) throw Error("Empty patch.");
  return patch;
}
export function applyPatch(patch, check = true) {
  const args = ["apply", "--whitespace=error"];
  if (check) args.push("--check");
  const result = spawnSync("git", args, { input: patch, encoding: "utf8" });
  if (result.status !== 0)
    throw Error(
      "Patch failed Git validation. Check whitespace and source changes.",
    );
}
export function accept(store, item) {
  if (item.status !== "review" || item.events.at(-1).message !== "Patch ready")
    throw Error("No pending patch.");
  requireClean();
  const patch = readFileSync(store.patch(item.id), "utf8");
  applyPatch(patch);
  applyPatch(patch, false);
  record(item, "Patch applied locally");
}
export function runClaude(item, launch = spawnSync) {
  if (item.status !== "approved") throw Error("Approve this task first.");
  requireClean();
  const env = { ...process.env };
  delete env.NVIDIA_API_KEY;
  const result = launch(
    "claude",
    [
      "-p",
      "--permission-mode",
      "acceptEdits",
      "--max-turns",
      "12",
      "--output-format",
      "json",
    ],
    {
      input:
        "Implement the task below within this project. Do not commit, deploy, access secrets or install dependencies. Report verification.\n" +
        formatPrompt(item),
      encoding: "utf8",
      timeout: 900000,
      maxBuffer: 4 * 1024 * 1024,
      env,
    },
  );
  if (result.error?.code === "ENOENT")
    throw Error("Install Claude Code and sign in first.");
  let response;
  try {
    response = JSON.parse(result.stdout);
  } catch {
    response = null;
  }
  move(
    item,
    "review",
    result.status === 0 && response?.is_error === false
      ? "Claude returned; inspect changes"
      : "Claude interrupted or failed; check for partial changes",
  );
  return response?.result || item.events.at(-1).message;
}
