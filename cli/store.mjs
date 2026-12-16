import { randomBytes } from "node:crypto";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { snapshot, parseBoard, idea, id, task } from "./schema.mjs";
export function save(path, data) {
  const temp = path + "." + randomBytes(6).toString("hex");
  try {
    writeFileSync(temp, data, { mode: 0o600, flag: "wx" });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}
const transitions = {
  inbox: ["approved", "dismissed"],
  approved: ["review", "dismissed", "inbox"],
  review: ["done", "approved", "dismissed"],
  done: ["inbox"],
  dismissed: ["inbox"],
};
export function move(item, status, message) {
  if (!transitions[item.status]?.includes(status))
    throw Error(
      `Cannot move ${item.status} to ${status}. Available: ${transitions[item.status].join(", ")}`,
    );
  item.status = status;
  record(item, message || `Moved to ${status}`);
}
export function record(item, message) {
  item.updated = new Date().toISOString();
  item.events.push({ at: item.updated, message });
}
export function createTask(board, data, origin = "nemotron") {
  const parsed = idea.parse(data);
  if (
    board.tasks.some(
      (t) => t.title.toLowerCase() === parsed.title.toLowerCase(),
    )
  )
    throw Error("That title already exists. Try another focus.");
  const now = new Date().toISOString();
  const item = task.parse({
    ...parsed,
    id: randomBytes(6).toString("hex"),
    created: now,
    updated: now,
    status: "inbox",
    origin,
    events: [{ at: now, message: `Created via ${origin}` }],
  });
  board.tasks.unshift(item);
  return item;
}
export function find(board, key) {
  if (!id.safeParse(key).success)
    throw Error("Provide the full 12-character task ID.");
  const item = board.tasks.find((t) => t.id === key);
  if (!item) throw Error("Unknown task ID. Run dscc list.");
  return item;
}
export class Store {
  constructor(dir) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.path = join(dir, "board.json");
    this.lock = join(dir, "lock");
  }
  load() {
    try {
      return parseBoard(readFileSync(this.path, "utf8"));
    } catch (e) {
      if (e.code === "ENOENT") return { version: 1, tasks: [] };
      throw e;
    }
  }
  async edit(action) {
    try {
      writeFileSync(this.lock, String(process.pid), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code === "EEXIST")
        throw Error(
          `Another writer owns ${this.lock}. Check its PID before removing a stale lock.`,
        );
      throw e;
    }
    try {
      const board = this.load();
      const result = await action(board);
      save(this.path, JSON.stringify(snapshot.parse(board), null, 2) + "\n");
      return result;
    } finally {
      rmSync(this.lock, { force: true });
    }
  }
  patch(key) {
    return join(this.dir, id.parse(key) + ".patch");
  }
}
