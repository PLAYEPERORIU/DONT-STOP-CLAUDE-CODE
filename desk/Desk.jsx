import React, { useState, useRef } from "react";
import {
  ArrowLeft,
  Upload,
  Copy as CopyIcon,
  Check,
  Download,
  Search,
  FilePlus2,
  Terminal,
  ListChecks,
} from "lucide-react";
import {
  parseBoard,
  categories,
  states,
  formatPrompt,
  idea,
} from "../cli/schema.mjs";
import {
  sample,
  filterTasks,
  report,
  download,
  nextActions,
  command,
  blank,
  templates,
  normalize,
} from "./helpers.mjs";
import "./desk.css";
function Copy({ value, label = "Copy" }) {
  const [copied, set] = useState(false);
  return (
    <button
      className="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set(true);
          setTimeout(() => set(false), 1600);
        } catch {
          window.prompt("Copy text", value);
        }
      }}
    >
      {copied ? <Check /> : <CopyIcon />}
      {copied ? "Copied" : label}
    </button>
  );
}
function Command({ value }) {
  return (
    <div className="shell">
      <code>{value}</code>
      <Copy value={value} />
    </div>
  );
}
function Select({ label, items, value, onChange, all = false }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {all && <option value="">All</option>}
        {items.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </label>
  );
}
function Detail({ item, demo, edit }) {
  if (!item)
    return (
      <div className="paper">
        <h3>No matching tasks</h3>
        <p>Try another search or reset the filters.</p>
      </div>
    );
  return (
    <div className="paper detail">
      <div className="row">
        <small>
          {item.id} / {item.status}
        </small>
        <span className={"tag " + item.priority}>{item.priority}</span>
      </div>
      <h2>{item.title}</h2>
      <p>{item.summary}</p>
      <div className="row">
        <Copy value={formatPrompt(item)} label="Copy prompt" />
        <button className="outline" onClick={() => edit(item)}>
          <FilePlus2 />
          Use as draft
        </button>
      </div>
      <h3>Instructions</h3>
      <p>{item.prompt}</p>
      <h3>Acceptance criteria</h3>
      <ul>
        {item.criteria.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ul>
      <h3>Verification</h3>
      <ol>
        {item.checks.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ol>
      <h3>Activity</h3>
      {item.events.map(({ at, message }, i) => (
        <div className="event" key={i}>
          <time>{new Date(at).toLocaleString("en-GB")}</time>
          {message}
        </div>
      ))}
      {!demo && (
        <>
          <h3>Available commands</h3>
          <p>
            Choose one action in your repository. Refresh the export after
            changes.
          </p>
          {item.status === "approved" && (
            <p>
              Claude accepts edits automatically. For a reviewable patch
              instead, run <code>dscc patch {item.id} --file PATH</code>.
            </p>
          )}
          {nextActions(item).map((a) => (
            <Command key={a} value={`dscc ${a} ${item.id}`} />
          ))}
        </>
      )}
    </div>
  );
}
const defaults = {
  query: "",
  category: "",
  status: "",
  priority: "",
  sort: "updated",
};
function Board({ edit }) {
  const input = useRef(null);
  const [tasks, setTasks] = useState(sample);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [filters, set] = useState(defaults);
  const [current, choose] = useState(null);
  function replace(rows, label) {
    setTasks(rows);
    setName(label);
    setError("");
    set(defaults);
    choose(null);
  }
  async function load(file) {
    if (!file) return;
    try {
      if (file.size > 12000000)
        throw Error("File exceeds the 12 MB viewer limit.");
      const result = parseBoard(await file.text());
      replace(result.tasks, file.name);
    } catch (e) {
      setError(
        e instanceof SyntaxError ? "Expected a JSON export." : e.message,
      );
    }
  }
  const rows = filterTasks(tasks, filters);
  const active = rows.find((t) => t.id === current) || rows[0];
  const update = (key) => (value) => set({ ...filters, [key]: value });
  return (
    <>
      <div className="row spread">
        <small>
          {name || "SAMPLE BOARD"} / {tasks.length} TASKS
        </small>
        <div className="row">
          <input
            ref={input}
            hidden
            type="file"
            accept=".json"
            onChange={(e) => {
              load(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button className="outline" onClick={() => input.current.click()}>
            <Upload />
            Open board
          </button>
          {name && (
            <button className="outline" onClick={() => replace(sample(), "")}>
              Close board
            </button>
          )}
          <button
            className="outline"
            disabled={!rows.length}
            onClick={() => download("tasks.md", report(rows), "text/markdown")}
          >
            <Download />
            Export view
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <details open={!name}>
        <summary>How to load your project</summary>
        <p>
          Run this in your Git project and open the resulting JSON file here.
          This is a read-only snapshot, processed in this tab. Nothing is
          uploaded.
        </p>
        <Command value="dscc export ~/Downloads/board.json" />
      </details>
      <div className="counts">
        {states.map((s) => (
          <button
            className={filters.status === s ? "selected" : ""}
            key={s}
            onClick={() => update("status")(filters.status === s ? "" : s)}
          >
            {s}
            <strong>{tasks.filter((t) => t.status === s).length}</strong>
          </button>
        ))}
      </div>
      <div className="row filters">
        <label>
          <span>
            <Search size={14} /> Search tasks
          </span>
          <input
            type="search"
            value={filters.query}
            placeholder="ID, title or prompt"
            onChange={(e) => update("query")(e.target.value)}
          />
        </label>
        <Select
          all
          label="Category"
          items={categories}
          value={filters.category}
          onChange={update("category")}
        />
        <Select
          all
          label="Priority"
          items={["high", "normal", "low"]}
          value={filters.priority}
          onChange={update("priority")}
        />
        <Select
          label="Sort by"
          items={["updated", "priority", "title"]}
          value={filters.sort}
          onChange={update("sort")}
        />
        <button className="outline" onClick={() => set(defaults)}>
          Reset
        </button>
      </div>
      <div className="columns">
        <div className="queue">
          <small>{rows.length} RESULTS</small>
          {rows.map((t) => (
            <button
              className={active?.id === t.id ? "selected" : ""}
              key={t.id}
              onClick={() => choose(t.id)}
            >
              <small>
                {t.category} / {t.status}
              </small>
              {t.title}
            </button>
          ))}
        </div>
        <Detail item={active} demo={!name} edit={edit} />
      </div>
    </>
  );
}
function Planner() {
  const [options, set] = useState({
    focus: "",
    files: "",
    category: "feature",
    count: 1,
    interval: 300,
  });
  const update = (k) => (v) => set({ ...options, [k]: v });
  const result = command(options);
  return (
    <div className="columns equal">
      <div className="paper form">
        <h3>Plan a run</h3>
        <Select
          label="Category"
          items={categories}
          value={options.category}
          onChange={update("category")}
        />
        <label>
          Focus
          <textarea
            value={options.focus}
            maxLength={800}
            placeholder="Make the settings screen easier to navigate"
            onChange={(e) => update("focus")(e.target.value)}
          />
        </label>
        <label>
          Optional source paths · one per line
          <textarea
            placeholder={"src/App.jsx\nsrc/style.css"}
            value={options.files}
            onChange={(e) => update("files")(e.target.value)}
          />
        </label>
        <label>
          Tasks · {options.count}
          <input
            type="range"
            min="1"
            max="10"
            value={options.count}
            onChange={(e) => update("count")(e.target.value)}
          />
        </label>
        <label>
          Pause · {options.interval} seconds
          <input
            type="range"
            min="30"
            max="3600"
            step="30"
            value={options.interval}
            onChange={(e) => update("interval")(e.target.value)}
          />
        </label>
      </div>
      <div className="paper">
        <small>BASH / NODE 22+</small>
        <h3>1. Install the CLI</h3>
        <p>Run in a clone of this repository after checking the source.</p>
        <Command value="npm ci && npm link" />
        <h3>2. Inspect the context</h3>
        <p>
          Switch to your target Git project. Check paths and any selected source
          text before sending them to NVIDIA.
        </p>
        {result ? (
          <Command value={result.preview} />
        ) : (
          <p role="alert">
            Use up to four simple relative paths without spaces.
          </p>
        )}
        <h3>3. Start planning</h3>
        <p>Enter your NVIDIA key locally. Never paste it into this page.</p>
        <Command
          value={`read -rs -p 'NVIDIA API key: ' NVIDIA_API_KEY; echo; export NVIDIA_API_KEY`}
        />
        {result && <Command value={result.run} />}
        <p>
          Planning sends context, focus and recent titles. It does not edit
          source files. Press Ctrl+C to stop.
        </p>
        <h3>4. Inspect the results</h3>
        <Command value="dscc list --status inbox" />
        <Command value="unset NVIDIA_API_KEY" />
      </div>
    </div>
  );
}
function Editor({ draft, setDraft }) {
  const parsed = idea.safeParse(normalize(draft));
  const update = (k) => (v) => setDraft({ ...draft, [k]: v });
  const fields = [
    ["title", "Title"],
    ["summary", "Why this matters"],
    ["prompt", "Implementation instructions"],
    ["criteria", "Acceptance criteria · one per line"],
    ["checks", "Verification steps · one per line"],
  ];
  return (
    <div className="columns equal">
      <div className="paper form">
        <h3>Write a task</h3>
        <div className="row">
          <Select
            label="Category"
            items={categories}
            value={draft.category}
            onChange={update("category")}
          />
          <Select
            label="Priority"
            items={["low", "normal", "high"]}
            value={draft.priority}
            onChange={update("priority")}
          />
        </div>
        <div className="row">
          <button
            className="outline"
            onClick={() => {
              if (
                !draft.title ||
                confirm("Replace this draft with an example?")
              )
                setDraft({ ...draft, ...templates[draft.category] });
            }}
          >
            Load example
          </button>
          <button className="outline" onClick={() => setDraft(blank)}>
            Clear
          </button>
        </div>
        {fields.map(([key, label]) => (
          <label key={key}>
            {label}
            <textarea
              rows={key === "title" ? 1 : 4}
              value={draft[key]}
              onChange={(e) => update(key)(e.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="paper">
        <small>LOCAL DRAFT / NOT SAVED</small>
        <h3>Prompt preview</h3>
        {parsed.success ? (
          <>
            <p className="preview">{formatPrompt(parsed.data)}</p>
            <div className="row">
              <Copy value={formatPrompt(parsed.data)} />
              <button
                className="btn"
                onClick={() =>
                  download(
                    "idea.json",
                    JSON.stringify(parsed.data, null, 2),
                    "application/json",
                  )
                }
              >
                <Download />
                Save task
              </button>
            </div>
            <h3>Add to your queue</h3>
            <Command value="dscc add ~/Downloads/idea.json" />
          </>
        ) : (
          <>
            <p>Complete these fields to enable export.</p>
            <ul>
              {parsed.error.issues.map((issue, i) => (
                <li key={i}>
                  {issue.path.join(".")}: {issue.message}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
export default function Desk() {
  const [tab, select] = useState(0);
  const [draft, setDraft] = useState(blank);
  function edit(item) {
    const fields = Object.fromEntries(
      Object.keys(blank).map((k) => [
        k,
        Array.isArray(item[k]) ? item[k].join("\n") : item[k],
      ]),
    );
    setDraft(fields);
    select(2);
    window.scrollTo(0, 0);
  }
  return (
    <main className="desk">
      <a href="#">
        <ArrowLeft /> Back to home
      </a>
      <h1>
        Task desk<span>.</span>
      </h1>
      <div className="row switch">
        {[ListChecks, Terminal, FilePlus2].map((Icon, i) => (
          <button
            key={i}
            className={tab === i ? "active" : ""}
            onClick={() => select(i)}
          >
            <Icon />
            {["Board", "Plan a run", "Write a task"][i]}
          </button>
        ))}
      </div>
      <div hidden={tab !== 0}>
        <Board edit={edit} />
      </div>
      <div hidden={tab !== 1}>
        <Planner />
      </div>
      <div hidden={tab !== 2}>
        <Editor draft={draft} setDraft={setDraft} />
      </div>
    </main>
  );
}
