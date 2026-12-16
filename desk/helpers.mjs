import { formatPrompt } from "../cli/schema.mjs";
export const blank = {
  title: "",
  summary: "",
  prompt: "",
  criteria: "",
  checks: "",
  category: "feature",
  priority: "normal",
};
export const templates = {
  feature: {
    title: "Restore the last workspace",
    summary:
      "Returning users should not have to navigate back to the same project.",
    prompt:
      "Find the workspace selector and persist the most recent valid selection. Fall back to the current default when a project is unavailable.",
    criteria:
      "A valid project opens on reload.\nMissing projects do not cause errors.",
    checks:
      "Reload after switching projects.\nRemove the saved project and try again.",
  },
  accessibility: {
    title: "Make the command menu keyboard accessible",
    summary:
      "Users should be able to complete the entire interaction without a mouse.",
    prompt:
      "Inspect focus handling in the command menu. Support closing with Escape and returning focus to the original trigger.",
    criteria: "Tab stays inside the open modal.\nEscape closes the menu.",
    checks: "Open and dismiss with a keyboard.\nCheck focus after dismissal.",
  },
  quality: {
    title: "Recover from a failed save",
    summary: "Keep unfinished work available when the network fails.",
    prompt:
      "Add a clear retry action and preserve draft input on failed saves. Use existing error components.",
    criteria: "Draft text survives a failure.\nA retry cannot submit twice.",
    checks: "Simulate a timeout followed by a successful response.",
  },
  tests: {
    title: "Cover invalid project imports",
    summary: "Prevent malformed data from replacing a working project.",
    prompt:
      "Add focused tests for import validation using the existing test runner. Include a valid control case.",
    criteria:
      "Invalid data is rejected.\nThe original project remains unchanged.",
    checks: "Run the import suite.\nConfirm a valid fixture still loads.",
  },
  performance: {
    title: "Avoid redundant list filtering",
    summary: "Keep large lists responsive when unrelated settings change.",
    prompt:
      "Measure current filtering work, then avoid unnecessary recomputation without changing item order.",
    criteria:
      "Results match the original filter.\nUnrelated updates do not repeat expensive work.",
    checks: "Compare render profiles using the same fixture.",
  },
  documentation: {
    title: "Document the first local run",
    summary: "Help contributors get from clone to a successful test.",
    prompt:
      "Check package scripts and update the quick start with runtime prerequisites, install steps and expected output.",
    criteria: "Examples use existing commands.\nNo private values appear.",
    checks: "Follow the guide in a clean checkout.",
  },
};
export function sample() {
  return Object.entries(templates).map(([category, data], i) => {
    const created = new Date(Date.UTC(2026, 5, 15 - i)).toISOString();
    return {
      ...normalize({ ...blank, ...data, category }),
      id: `de000000000${i}`,
      status: ["inbox", "approved", "review", "done", "dismissed", "inbox"][i],
      priority: ["high", "normal", "low"][i % 3],
      created,
      updated: created,
      events: [{ at: created, message: "Example task" }],
      origin: "manual",
    };
  });
}
export function normalize(values) {
  const lines = (s) =>
    s
      .split("\n")
      .map((v) => v.trim())
      .filter(Boolean);
  return {
    ...values,
    checks: lines(values.checks),
    criteria: lines(values.criteria),
  };
}
export function filterTasks(
  tasks,
  { query, status, category, priority, sort },
) {
  const words = query.toLowerCase().split(/\s+/);
  const rank = { high: 0, normal: 1, low: 2 };
  return tasks
    .filter((t) => {
      if (status && t.status !== status) return false;
      if (category && t.category !== category) return false;
      if (priority && t.priority !== priority) return false;
      const text = `${t.id} ${formatPrompt(t)}`.toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => {
      if (sort === "priority") return rank[a.priority] - rank[b.priority];
      if (sort === "title") return a.title.localeCompare(b.title);
      return b.updated.localeCompare(a.updated);
    });
}
export function download(filename, content, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function report(tasks) {
  return tasks
    .map(
      (t) =>
        `## ${t.title}\n\n${t.id} · ${t.status} · ${t.priority} · ${t.category}\n\n${formatPrompt(t)}`,
    )
    .join("\n\n---\n\n");
}
export function nextActions(t) {
  const actions = {
    inbox: ["approve", "dismiss"],
    approved: ["claude", "reopen", "dismiss"],
    review: ["done", "retry", "dismiss"],
    done: ["reopen"],
    dismissed: ["reopen"],
  };
  if (t.events.at(-1)?.message === "Patch ready" && t.status === "review")
    return ["diff", "apply", ...actions.review];
  return actions[t.status];
}
export function command({ focus, category, count, interval, files }) {
  const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`;
  const paths = files
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean);
  if (
    paths.length > 4 ||
    paths.some(
      (p) =>
        !/^([\w.@+-]+\/)*[\w.@+-]+$/.test(p) ||
        p.split("/").includes("..") ||
        p.startsWith("-"),
    )
  )
    return null;
  const args = paths.map((p) => ` --file ${quote(p)}`).join("");
  const plan = [
    "dscc plan",
    `--category ${category}`,
    focus.trim() && `--focus ${quote(focus.trim())}`,
    `--count ${count}`,
    `--interval ${interval}`,
  ]
    .filter(Boolean)
    .join(" ");
  return { preview: "dscc context" + args, run: plan + args };
}
