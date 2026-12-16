#!/usr/bin/env node
import {
  diagnose,
  backup,
  inspectBackup,
  migrate,
  timeline,
  digest,
} from "./maintenance.mjs";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { ZodError, z } from "zod";
import { project, context, requireClean } from "./context.mjs";
import { Store, createTask, find, move, save } from "./store.mjs";
import { categories, states, formatPrompt, idea } from "./schema.mjs";
import { request, model } from "./nvidia.mjs";
import { makePatch, applyPatch, accept, runClaude } from "./patch.mjs";
const help = `DON'T STOP CLAUDE CODE  /  dscc

  doctor      Check the environment without making a model request
  migrate     Import standalone prompts into the inbox
  history     Show latest activity across all tasks
  backup DIR  Save the task board and local patches to a new directory
  verify DIR  Check a backup for invalid data or missing pending patches
  report FILE Write a Markdown handoff grouped by workflow stage
  context     Print planning context without sending it
  plan        Ask Nemotron for a structured task
  add FILE    Add a local idea from JSON
  list        Show the queue
  show ID     Print the task and event log
  approve ID  Authorize a task for implementation
  dismiss ID  Remove from active work
  reopen ID   Send a closed or approved item to the inbox
  retry ID    Move a reviewed item back to approved
  patch ID    Generate a reviewable Nemotron patch (requires --file)
  diff ID     Print a saved patch
  apply ID    Apply the pending patch to a clean working tree
  claude ID   Run Claude Code with automatic edit acceptance
  done ID     Mark a reviewed task complete
  export FILE Save a board for the React viewer
  stats       Count tasks by state and category

Planning: --focus TEXT --category NAME --count 1..10 --interval 30..3600
Context:  --file PATH (repeat up to four times, relative to Git root)
List:     --status NAME --category NAME --query TEXT
Categories: ${categories.join(", ")}
States: ${states.join(", ")}
Model: ${model}`;
const options = {
  focus: { type: "string" },
  category: { type: "string" },
  file: { type: "string", multiple: true },
  count: { type: "string" },
  interval: { type: "string" },
  query: { type: "string" },
  status: { type: "string" },
  help: { type: "boolean", short: "h" },
};
const permitted = {
  plan: ["focus", "category", "file", "count", "interval"],
  context: ["file"],
  patch: ["file"],
  list: ["query", "status", "category"],
};
const actions = {
  approve: "approved",
  dismiss: "dismissed",
  reopen: "inbox",
  retry: "approved",
  done: "done",
};
const print = (value) => console.log(stripVTControlCharacters(String(value)));
function list(board, flags) {
  const status = z.enum(states).optional().parse(flags.status);
  const category = z.enum(categories).optional().parse(flags.category);
  const query = flags.query?.toLowerCase() || "";
  const rows = board.tasks.filter(
    (t) =>
      (!status || t.status === status) &&
      (!category || t.category === category) &&
      formatPrompt(t).toLowerCase().includes(query),
  );
  for (const t of rows)
    print(`${t.id}  ${t.status.padEnd(10)} ${t.priority.padEnd(7)} ${t.title}`);
  print(`${rows.length} of ${board.tasks.length} tasks`);
}
async function plan(store, flags) {
  const count = z.coerce
    .number()
    .int()
    .min(1)
    .max(10)
    .parse(flags.count ?? 1);
  const interval = z.coerce
    .number()
    .int()
    .min(30)
    .max(3600)
    .parse(flags.interval ?? 300);
  const category = z.enum(categories).parse(flags.category ?? "feature");
  const focus = z
    .string()
    .trim()
    .min(1)
    .max(800)
    .parse(
      flags.focus ??
        "Identify one high-value improvement with a small implementation scope.",
    );
  for (let i = 0; i < count; i++) {
    if (i) await sleep(interval * 1000);
    const previous = store
      .load()
      .tasks.slice(0, 25)
      .map((t) => t.title);
    const input = { category, focus, previous, ...context(flags.file) };
    print(`Planning ${i + 1}/${count} with ${model}…`);
    const { output, tokens } = await request("plan", input);
    const item = await store.edit((board) => createTask(board, output));
    print(`${item.id}  ${item.title}  (${tokens ?? "unknown"} tokens)`);
  }
}
async function propose(store, item, files) {
  if (item.status !== "approved") throw Error("Approve this task first.");
  if (!files?.length) throw Error("Specify --file for each editable source.");
  requireClean();
  const { sources } = context(files);
  const { output } = await request("patch", {
    task: formatPrompt(item),
    sources,
  });
  const patch = makePatch(sources, output);
  requireClean();
  applyPatch(patch);
  save(store.patch(item.id), patch);
  move(item, "review", "Patch ready");
  print(output.summary);
  print(`Inspect with dscc diff ${item.id}`);
}
async function main() {
  const { values, positionals } = parseArgs({
    options,
    allowPositionals: true,
  });
  const [command, arg] = positionals;
  if (!command || values.help || command === "help") {
    print(help);
    return;
  }
  const noArg = [
    "doctor",
    "migrate",
    "history",
    "list",
    "stats",
    "context",
    "plan",
  ];
  const commands = [
    ...noArg,
    "backup",
    "verify",
    "report",
    ...Object.keys(actions),
    "export",
    "add",
    "show",
    "patch",
    "diff",
    "apply",
    "claude",
  ];
  if (!commands.includes(command))
    throw Error("Unknown command. Run dscc help.");
  if (positionals.length !== (noArg.includes(command) ? 1 : 2))
    throw Error(`Wrong number of arguments for ${command}. Run dscc help.`);
  for (const flag of Object.keys(values))
    if (!permitted[command]?.includes(flag))
      throw Error(`--${flag} is not supported by ${command}.`);
  const path = ["backup", "verify", "report", "export", "add"].includes(command)
    ? (await import("node:path")).resolve(arg)
    : null;
  const store = new Store(project());
  if (command === "doctor") {
    for (const row of diagnose(store))
      print(`${row.ok ? "✓" : "!"} ${row.name}: ${row.value}`);
    return;
  }
  if (command === "verify") {
    const { tasks, patches } = inspectBackup(path);
    print(`Valid board: ${tasks} tasks and ${patches} patches.`);
    return;
  }
  const board = store.load();
  switch (command) {
    case "history":
      for (const event of timeline(board).slice(0, 100))
        print(`${event.at}  ${event.id}  ${event.title} — ${event.message}`);
      return;
    case "migrate": {
      const result = await store.edit((b) => migrate(store, b));
      print(`Imported ${result.imported}, skipped ${result.skipped}.`);
      return;
    }
    case "report":
      writeFileSync(path, digest(board), { flag: "wx", mode: 0o600 });
      print("Report saved.");
      return;
    case "backup": {
      const count = await store.edit((b) => backup(store, b, path));
      print(`Board and ${count} patches saved.`);
      return;
    }
    case "context":
      print(JSON.stringify(context(values.file), null, 2));
      return;
    case "plan":
      return plan(store, values);
    case "list":
      return list(board, values);
    case "stats":
      for (const key of ["status", "category", "priority"]) {
        print(key.toUpperCase());
        const counts = Object.groupBy(board.tasks, (t) => t[key]);
        for (const [value, rows] of Object.entries(counts))
          print(`  ${value}: ${rows.length}`);
      }
      return;
    case "export":
      writeFileSync(path, JSON.stringify(board, null, 2) + "\n", {
        flag: "wx",
        mode: 0o600,
      });
      print(`Exported ${board.tasks.length} tasks.`);
      return;
    case "add": {
      const data = idea.parse(JSON.parse(readFileSync(path, "utf8")));
      const item = await store.edit((b) => createTask(b, data, "manual"));
      print(`${item.id}  ${item.title}`);
      return;
    }
    case "show": {
      const item = find(board, arg);
      print(formatPrompt(item));
      for (const event of item.events) print(`${event.at}  ${event.message}`);
      return;
    }
    case "diff":
      find(board, arg);
      print(readFileSync(store.patch(arg), "utf8"));
      return;
  }
  await store.edit(async (b) => {
    const item = find(b, arg);
    if (command === "patch") return propose(store, item, values.file);
    if (command === "apply") accept(store, item);
    else if (command === "claude") print(runClaude(item));
    else {
      if (
        (command === "approve" && item.status !== "inbox") ||
        (command === "retry" && item.status !== "review")
      )
        throw Error(
          "Use approve for inbox tasks and retry for reviewed tasks.",
        );
      move(item, actions[command]);
    }
    print(`${item.id} → ${item.status}`);
  });
}
main().catch((error) => {
  if (error instanceof ZodError)
    print(
      "Invalid input: " +
        error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    );
  else if (error instanceof SyntaxError)
    print("Invalid JSON. Check your input file.");
  else print(error.message);
  process.exitCode = 1;
});
