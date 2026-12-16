import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  constants,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { git, tracked } from "./context.mjs";
import { idea, parseBoard, formatPrompt } from "./schema.mjs";
import { createTask, record } from "./store.mjs";
function version(program) {
  const env = { ...process.env };
  delete env.NVIDIA_API_KEY;
  const result = spawnSync(program, ["--version"], {
    encoding: "utf8",
    timeout: 5000,
    env,
  });
  return result.status === 0
    ? result.stdout.trim().split("\n")[0]
    : "not detected";
}
export function diagnose(store) {
  const results = [];
  const check = (name, value, ok = true) => results.push({ name, value, ok });
  check(
    "Node",
    process.version,
    Number(process.versions.node.split(".")[0]) >= 22,
  );
  check("Git", version("git"));
  check("Project", process.cwd());
  const key = Boolean(process.env.NVIDIA_API_KEY?.trim());
  check(
    "NVIDIA key",
    key ? "present (not tested)" : "missing; offline commands only",
    key,
  );
  const claude = version("claude");
  check("Claude Code", claude, claude !== "not detected");
  const paths = tracked();
  check("Eligible paths", String(paths.length), paths.length > 0);
  const dirty = !!git("status", "--porcelain").trim();
  check(
    "Working tree",
    dirty ? "changes present; implementation blocked" : "clean",
    !dirty,
  );
  check("Data directory", store.dir);
  check(
    "Writer lock",
    existsSync(store.lock) ? "present" : "free",
    !existsSync(store.lock),
  );
  try {
    const board = store.load();
    check(
      "Board",
      `${board.tasks.length} / 1000 tasks`,
      board.tasks.length < 1000,
    );
    for (const item of board.tasks) {
      if (
        item.events.at(-1)?.message === "Patch ready" &&
        !existsSync(store.patch(item.id))
      )
        check("Missing patch", item.id, false);
    }
  } catch {
    check("Board", "invalid; inspect local JSON or restore a backup", false);
  }
  return results;
}
export function backup(store, board, destination) {
  const patches = board.tasks
    .map((item) => item.id)
    .filter((key) => existsSync(store.patch(key)));
  mkdirSync(destination, { mode: 0o700 });
  writeFileSync(
    join(destination, "board.json"),
    JSON.stringify(board, null, 2) + "\n",
    { flag: "wx", mode: 0o600 },
  );
  for (const key of patches)
    copyFileSync(
      store.patch(key),
      join(destination, key + ".patch"),
      constants.COPYFILE_EXCL,
    );
  return patches.length;
}
export function inspectBackup(path) {
  const board = parseBoard(readFileSync(join(path, "board.json"), "utf8"));
  const names = readdirSync(path);
  const missing = [];
  const patches = [];
  for (const item of board.tasks) {
    const name = item.id + ".patch";
    if (names.includes(name) && statSync(join(path, name)).size > 0)
      patches.push(name);
    else if (item.events.at(-1)?.message === "Patch ready") missing.push(name);
  }
  if (missing.length)
    throw Error(`Missing pending patches: ${missing.join(", ")}`);
  return { tasks: board.tasks.length, patches: patches.length };
}
const legacy = z.object({
  prompt: z.string().trim().min(1).max(4000),
  date: z.iso.datetime(),
});
export function convertLegacy(text) {
  const lines = text.split(/\r?\n/);
  const tasks = [];
  const errors = [];
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    try {
      const data = legacy.parse(JSON.parse(line));
      const title = data.prompt.split("\n")[0].trim().slice(0, 110);
      const parsed = idea.parse({
        title,
        priority: "normal",
        category: "feature",
        summary:
          "Imported from the standalone runner. Review scope before approval.",
        prompt: data.prompt,
        criteria: [
          "The requested behavior is implemented without changing unrelated behavior.",
        ],
        checks: ["Run relevant project tests and inspect the diff."],
      });
      tasks.push({ data: parsed, date: data.date });
    } catch {
      errors.push(index + 1);
    }
  }
  if (errors.length)
    throw Error("Invalid legacy entries on lines " + errors.join(", "));
  return tasks;
}
export function migrate(store, board) {
  const path = join(store.dir, "..", "nemotron-prompts.jsonl");
  if (!existsSync(path))
    throw Error("No standalone prompt queue found in this worktree.");
  if (statSync(path).size > 12000000)
    throw Error("Legacy queue exceeds 12 MB.");
  const tasks = convertLegacy(readFileSync(path, "utf8"));
  const seen = new Set(board.tasks.map((t) => t.title.toLowerCase()));
  let imported = 0;
  for (const { data, date } of tasks) {
    const key = data.title.toLowerCase();
    if (seen.has(key)) continue;
    const item = createTask(board, data);
    item.created = date;
    record(item, `Imported from standalone run on ${date}`);
    seen.add(key);
    imported++;
  }
  return { imported, skipped: tasks.length - imported };
}
export function timeline(board) {
  return board.tasks
    .flatMap((item) =>
      item.events.map((event) => ({
        ...event,
        id: item.id,
        title: item.title,
      })),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}
export function digest(board) {
  const groups = Object.groupBy(board.tasks, (t) => t.status);
  const lines = [
    "# Project handoff",
    "",
    `Generated ${new Date().toISOString()}`,
    "",
    `${board.tasks.length} tasks in this worktree.`,
    "",
  ];
  for (const [status, label] of Object.entries({
    review: "Ready for review",
    approved: "Approved for implementation",
    inbox: "Awaiting triage",
    done: "Completed",
    dismissed: "Dismissed",
  })) {
    const rows = groups[status] ?? [];
    lines.push(`## ${label} (${rows.length})`, "");
    for (const item of rows) {
      lines.push(
        `### ${item.id} · ${item.title}`,
        "",
        `Priority: ${item.priority} | Category: ${item.category} | Source: ${item.origin}`,
        "",
      );
      if (["dismissed", "done"].includes(status)) lines.push(item.summary);
      else lines.push(formatPrompt(item));
      lines.push(
        "",
        `Last update: ${item.updated} — ${item.events.at(-1)?.message ?? status}`,
        "",
      );
    }
  }
  return lines.join("\n");
}
