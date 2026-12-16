import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { allowed, context, project, readSource } from "../cli/context.mjs";
import { Store, createTask, move, save } from "../cli/store.mjs";
import { accept, makePatch, applyPatch, runClaude } from "../cli/patch.mjs";
import {
  backup,
  inspectBackup,
  convertLegacy,
  migrate,
  digest,
} from "../cli/maintenance.mjs";
import { request, model } from "../cli/nvidia.mjs";
import { parseBoard } from "../cli/schema.mjs";
import {
  sample,
  filterTasks,
  command,
  templates,
  normalize,
  blank,
} from "../desk/helpers.mjs";
const entry = fileURLToPath(new URL("../cli/index.mjs", import.meta.url));
const example = normalize({ ...blank, ...templates.feature });
const proposal = {
  summary: "Change greeting",
  changes: [{ path: "app.js", before: "hello", after: "welcome" }],
};
const original = "export const greeting = 'hello';\n";
function fixture(t) {
  const cwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), "dscc-"));
  process.chdir(root);
  t.after(() => {
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });
  const git = (...args) => execFileSync("git", args);
  git("init", "-q");
  writeFileSync("app.js", original);
  writeFileSync(".env", "test");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.org",
    "commit",
    "-qm",
    "fixture",
  );
  return new Store(project());
}
function cli(...args) {
  return execFileSync(process.execPath, [entry, ...args], {
    encoding: "utf8",
    env: { ...process.env, NVIDIA_API_KEY: "" },
  });
}
test("board round-trips the six editor templates", () => {
  const tasks = sample();
  assert.equal(tasks.length, 6);
  assert.deepEqual(
    parseBoard(JSON.stringify({ version: 1, tasks })).tasks,
    tasks,
  );
});
test("duplicate IDs are rejected by the viewer", () => {
  const item = sample()[0];
  assert.throws(() =>
    parseBoard(JSON.stringify({ version: 1, tasks: [item, item] })),
  );
});
test("board filters intersect status, category and text", () => {
  const rows = filterTasks(sample(), {
    query: "restore workspace",
    category: "feature",
    status: "inbox",
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, example.title);
});
test("builder quotes apostrophes and shell metacharacters literally", () => {
  const focus = "don't expand $HOME";
  const result = command({
    focus,
    files: "app.js",
    category: "tests",
    count: 2,
    interval: 40,
  });
  const cmd = result.run.replace("dscc plan", 'printf "%s\\n"');
  const args = execFileSync("bash", ["-c", cmd], { encoding: "utf8" }).split(
    "\n",
  );
  assert.equal(args[3], focus);
  assert.equal(result.preview, "dscc context --file 'app.js'");
});
test("builder rejects traversal", () =>
  assert.equal(command({ files: "../other.js" }), null));
test("ineligible paths are not sent", () => {
  for (const path of [
    ".env",
    "src/.env.local",
    ".git/HEAD",
    "../file",
    "/root/file",
    "server.key",
    "node_modules/tool.js",
    "private.pem",
    "foo\nbar",
  ])
    assert.equal(allowed(path), false, path);
});
test("source sharing is opt-in", (t) => {
  fixture(t);
  assert.deepEqual(context(), { paths: ["app.js"], sources: {} });
  assert.equal(context(["app.js"]).sources["app.js"], original);
});
test("refuse symlinks and suspicious content", (t) => {
  fixture(t);
  symlinkSync("app.js", "link.js");
  assert.throws(() => readSource("link.js", ["link.js"]));
  writeFileSync("app.js", `const password='not-a-real-secret'`);
  assert.throws(() => context(["app.js"]), /sensitive/);
});
test("store rolls back failed transitions and releases lock", async (t) => {
  const store = fixture(t);
  await assert.rejects(store.edit((b) => move(createTask(b, example), "done")));
  assert.equal(existsSync(store.lock), false);
  assert.deepEqual(store.load().tasks, []);
});
test("store prevents concurrent mutation", async (t) => {
  const store = fixture(t);
  await store.edit(async () => {
    await assert.rejects(
      store.edit(() => {}),
      /Another writer/,
    );
  });
});
test("duplicate title cannot replace existing tasks", async (t) => {
  const store = fixture(t);
  await store.edit((b) => createTask(b, example));
  await assert.rejects(
    store.edit((b) => createTask(b, example)),
    /already exists/,
  );
  assert.equal(store.load().tasks.length, 1);
});
test("generated diff validates with real Git and requires explicit apply", async (t) => {
  const store = fixture(t);
  const patch = makePatch(context(["app.js"]).sources, proposal);
  applyPatch(patch);
  assert.equal(readFileSync("app.js", "utf8"), original);
  await store.edit((b) => {
    const item = createTask(b, example);
    move(item, "approved");
    save(store.patch(item.id), patch);
    move(item, "review", "Patch ready");
    accept(store, item);
    assert.throws(() => accept(store, item), /pending/);
  });
  assert.equal(
    readFileSync("app.js", "utf8"),
    original.replace("hello", "welcome"),
  );
  assert.equal(store.load().tasks[0].status, "review");
});
test("patch cannot target a different source", () =>
  assert.throws(
    () => makePatch({ "other.js": original }, proposal),
    /outside/,
  ));
test("ambiguous text does not generate a patch", () =>
  assert.throws(
    () => makePatch({ "app.js": original.repeat(2) }, proposal),
    /Ambiguous/,
  ));
test("multiple non-overlapping edits preserve source offsets", (t) => {
  fixture(t);
  const patch = makePatch(
    { "app.js": original },
    {
      ...proposal,
      changes: [
        ...proposal.changes,
        { path: "app.js", before: "greeting", after: "text" },
      ],
    },
  );
  applyPatch(patch, false);
  assert.equal(
    readFileSync("app.js", "utf8"),
    "export const text = 'welcome';\n",
  );
});
test("overlapping replacements fail without writes", () =>
  assert.throws(
    () =>
      makePatch(
        { "app.js": original },
        { ...proposal, changes: [...proposal.changes, ...proposal.changes] },
      ),
    /overlap/,
  ));
test("Claude invocation does not inherit NVIDIA key", (t) => {
  const store = fixture(t);
  const item = createTask(store.load(), example);
  move(item, "approved");
  runClaude(item, (program, args, options) => {
    assert.equal(program, "claude");
    assert.equal(options.env.NVIDIA_API_KEY, undefined);
    assert.match(options.input, /workspace/);
    return {
      status: 0,
      stdout: JSON.stringify({ is_error: false, result: "OK" }),
    };
  });
  assert.equal(item.status, "review");
});
test("failed Claude run is marked for review", (t) => {
  const store = fixture(t);
  const item = createTask(store.load(), example);
  move(item, "approved");
  runClaude(item, () => ({ status: 1, stdout: "" }));
  assert.match(item.events.at(-1).message, /failed/);
});
test("backup verification identifies missing pending patches", (t) => {
  const store = fixture(t);
  const board = store.load();
  const item = createTask(board, example);
  move(item, "approved");
  move(item, "review", "Patch ready");
  save(store.patch(item.id), "example");
  backup(store, board, "snapshot");
  assert.equal(inspectBackup("snapshot").patches, 1);
  rmSync(`snapshot/${item.id}.patch`);
  assert.throws(() => inspectBackup("snapshot"), /Missing/);
});
test("legacy import is idempotent and preserves original file", (t) => {
  const store = fixture(t);
  const board = store.load();
  const line = JSON.stringify({
    prompt: "Improve search",
    date: new Date().toISOString(),
  });
  writeFileSync(".git/nemotron-prompts.jsonl", line);
  assert.equal(migrate(store, board).imported, 1);
  assert.equal(migrate(store, board).skipped, 1);
  assert.match(digest(board), /Improve search/);
  assert.equal(readFileSync(".git/nemotron-prompts.jsonl", "utf8"), line);
});
test("bad legacy rows are reported together", () =>
  assert.throws(() => convertLegacy("bad\n\n{}"), /1, 3/));
const success = () =>
  Response.json({
    choices: [
      { finish_reason: "stop", message: { content: JSON.stringify(example) } },
    ],
    usage: { total_tokens: 42 },
  });
test("NVIDIA request retries throttling with a bounded delay", async () => {
  let count = 0;
  const waits = [];
  const result = await request(
    "plan",
    { category: "feature" },
    {
      key: "fake",
      wait: (ms) => waits.push(ms),
      transport: async (url, init) => {
        assert.equal(JSON.parse(init.body).model, model);
        assert.equal(init.headers.Authorization, "Bearer fake");
        return ++count === 1
          ? new Response(null, {
              status: 429,
              headers: { "Retry-After": "999" },
            })
          : success();
      },
    },
  );
  assert.deepEqual(waits, [60000]);
  assert.equal(result.tokens, 42);
  assert.equal(result.output.title, example.title);
});
test("auth errors are not retried", async () => {
  let count = 0;
  await assert.rejects(
    request(
      "plan",
      {},
      {
        key: "fake",
        transport: async () => {
          count++;
          return new Response(null, { status: 401 });
        },
      },
    ),
    /401/,
  );
  assert.equal(count, 1);
});
test("truncated generation is rejected", async () => {
  await assert.rejects(
    request(
      "plan",
      {},
      {
        key: "fake",
        transport: async () =>
          Response.json({ choices: [{ finish_reason: "length" }] }),
      },
    ),
    /Incomplete/,
  );
});
test("CLI offline lifecycle from add to export", (t) => {
  fixture(t);
  writeFileSync("idea.json", JSON.stringify(example));
  const id = cli("add", "idea.json").split(" ")[0];
  assert.match(cli("show", id), /workspace/);
  cli("approve", id);
  assert.match(cli("list", "--status", "approved"), /1 of 1/);
  cli("dismiss", id);
  cli("reopen", id);
  cli("export", "board.json");
  assert.equal(
    parseBoard(readFileSync("board.json", "utf8")).tasks[0].status,
    "inbox",
  );
  assert.match(cli("history"), /Moved to approved/);
  assert.throws(() =>
    execFileSync(process.execPath, [entry, "export", "board.json"], {
      stdio: "ignore",
    }),
  );
});
test("CLI refuses invalid loop limits before sending", (t) => {
  fixture(t);
  const result = spawnSync(process.execPath, [entry, "plan", "--count", "11"], {
    encoding: "utf8",
    env: { ...process.env, NVIDIA_API_KEY: "" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Invalid input/);
});
