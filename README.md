# DON'T STOP CLAUDE CODE

**A local task queue for the moment you run out of ideas.**

Give NVIDIA Nemotron a view of your project, ask for a concrete improvement, and keep the result beside your Git working tree. Read the proposal before you spend time implementing it. Send approved work to Claude Code, ask Nemotron for a patch you can inspect, or copy the prompt and work through it yourself.

The project includes a **Node.js CLI**, a **React task desk**, and a **standalone runner**. The CLI owns the queue. The browser helps you explore an export, prepare a run, or write a task without installing a database or exposing a local shell to a web page.

[Quick start](#quick-start) · [Offline walkthrough](#offline-walkthrough) · [Planning](#planning-with-nemotron) · [Implementation](#two-ways-to-implement-a-task) · [Task desk](#the-react-task-desk) · [Command reference](#command-reference) · [Privacy](#privacy-and-trust-boundaries) · [Troubleshooting](#troubleshooting)

## What a run looks like

Imagine a project with a search dialog, keyboard shortcuts, and a growing list of accessibility issues. You know the area needs work but don't have a specific ticket. Instead of asking an agent to “improve the app,” narrow the request to keyboard navigation and share just the dialog source.

```bash
dscc context --file src/SearchDialog.jsx
dscc plan --category accessibility --focus 'Keyboard navigation in search' --file src/SearchDialog.jsx
dscc list --status inbox
```

A useful suggestion might be to restore focus to the trigger when the dialog closes. The task contains the user benefit, implementation instructions, acceptance criteria, and concrete verification steps. You can reject it, save it for later, or approve it. Planning alone does not change the application.

```text
                         ┌─ Claude Code ──────── local edits ─┐
project → plan → inbox → approve                              ├→ review → done
                         └─ Nemotron ── diff → explicit apply ┘
```

The queue is useful even without a model account. You can write tasks in the browser, import them into Git-local storage, and share a Markdown handoff with a teammate.

## Quick start

### Requirements

| Component | Required for |
| --- | --- |
| Node.js 22 or newer and npm | CLI, development server, tests, standalone runner |
| Git and a working tree | Project context, queue storage, patch inspection |
| NVIDIA API key with model access | Generating tasks or proposing code with Nemotron |
| Installed, authenticated Claude Code CLI | Only the Claude implementation path |
| Modern browser | Optional React task desk |

The shell examples use Bash. Run the CLI from a trusted, non-bare Git checkout. Do not install the toolkit inside a target application unless you intend to develop the toolkit itself.

### Install from source

```bash
git clone https://github.com/PLAYEPERORIU/DONT-STOP-CLAUDE-CODE.git
cd DONT-STOP-CLAUDE-CODE
npm ci
npm test
npm link
dscc help
```

Use a checkout containing `cli/index.mjs`. If you are reading a feature branch before it lands on the default branch, clone that branch with `git clone --branch BRANCH_NAME URL`. The link points to this checkout, so keep it in place. No registry publication is required.

Prefer not to create a global link? Invoke `node /absolute/path/to/cli/index.mjs help` instead. From the toolkit checkout, `npm run keep -- help` works too. That last form operates on the toolkit repository itself.

```bash
cd /path/to/your/project
dscc doctor
dscc context
```

`doctor` checks the runtime, Git, eligible paths, key presence, Claude executable, working tree, board capacity, and lock state. It does not validate credentials against a remote service. An absent Claude executable is fine if you only want Nemotron.

## Offline walkthrough

Try the entire task creation and review flow without an API key. First launch the web UI from the toolkit checkout:

```bash
npm run dev
```

Open the URL printed by Vite. Choose **Task desk → Write a task**, select a category, and click **Load example**. Change the title and acceptance criteria. Save the result as `idea.json` in Downloads.

In your target repository:

```bash
dscc add ~/Downloads/idea.json
dscc list
```

Every task has a 12-character hexadecimal ID. Replace the example value below with the ID printed by your terminal.

```bash
TASK=0123456789ab
dscc show "$TASK"
dscc approve "$TASK"
dscc stats
dscc export ~/Downloads/board.json
```

Open **Task desk → Board → Open board** and select the exported JSON. Try searching by a word from the prompt, sorting by priority, or downloading the filtered view as Markdown. Exports are snapshots. Make another export under a new filename to see later changes.

If you prefer a text editor, the following is a complete manual task file:

```json
{
  "title": "Restore focus after search closes",
  "category": "accessibility",
  "priority": "normal",
  "summary": "Keyboard users should return to the control that opened search.",
  "prompt": "Inspect the search dialog. Restore focus after dismissal if the original trigger is still mounted. Keep existing keyboard shortcuts intact.",
  "criteria": [
    "Escape closes the dialog and focuses the original trigger.",
    "A removed trigger does not cause a runtime error."
  ],
  "checks": [
    "Open search with a keyboard and dismiss it with Escape.",
    "Exercise the case where navigation removes the original trigger."
  ]
}
```

The same schema validates manual and generated ideas. Titles are unique within a board, ignoring case. A new manual task enters the inbox, not the approved queue.

## Planning with Nemotron

The model identifier is **`nvidia/nemotron-3-ultra-550b-a55b`**. See the [NVIDIA model page](https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b) and [API reference](https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b/apireference) for availability, account access, and service terms.

Create a key in your NVIDIA account. Enter it in a local terminal, not in a website form, issue, commit, or shared screenshot. This Bash example reads the value without echoing it into terminal history:

```bash
read -rs -p 'NVIDIA API key: ' NVIDIA_API_KEY; echo
export NVIDIA_API_KEY
```

Start with a single task:

```bash
dscc plan --category tests --focus 'Cover error handling in the import flow'
```

For a bounded session, leave a dedicated terminal running:

```bash
dscc plan --category quality --count 4 --interval 300 \
  --focus 'Small recoverability improvements for failed saves'
```

The first request starts immediately. Each subsequent request waits for the prior turn to complete and then sleeps for the specified interval. A successful turn is saved before the next one starts. The CLI stops on a failed turn rather than silently consuming the remaining budget. Use **Ctrl+C** to interrupt it. This is a foreground process, not an operating-system service.

| Option | Default | Boundaries |
| --- | --- | --- |
| `--category` | `feature` | `feature`, `quality`, `accessibility`, `performance`, `tests`, `documentation` |
| `--focus` | One high-value, small improvement | 1–800 characters |
| `--count` | 1 | 1–10 tasks |
| `--interval` | 300 seconds | 30–3,600 seconds between turns |
| `--file` | None | Up to four eligible tracked paths, relative to the Git root |

Path names alone are a weak signal. The model cannot see the implementation unless you deliberately share selected source text. Treat inferred problems as hypotheses. Inspect the context with exactly the same file arguments before planning.

```bash
dscc context --file src/SearchDialog.jsx --file src/search.css
dscc plan --category accessibility --file src/SearchDialog.jsx --file src/search.css
```

Clear the variable when you finish making NVIDIA requests:

```bash
unset NVIDIA_API_KEY
```

## Two ways to implement a task

Both paths require a clean working tree and an approved task. Neither is a substitute for code review. Use a disposable checkout without sensitive configuration, especially when allowing automatic edits.

### A. Let Nemotron propose the implementation

Use this path when you want to see a diff **before** the application changes. Claude Code is not required. Set the NVIDIA environment variable as described above.

```bash
dscc show "$TASK"
dscc approve "$TASK"  # skip if already approved
dscc patch "$TASK" --file src/SearchDialog.jsx
dscc diff "$TASK"
```

The CLI asks for exact text replacements within the selected sources. It rejects unknown paths, ambiguous matches, overlapping edits, and empty changes. A local diff is constructed and passed to `git apply --check` with whitespace validation. A successful proposal moves to review and stores a patch outside the source tree.

If the patch is appropriate:

```bash
dscc apply "$TASK"
git diff --check
git diff
```

Run your project's tests. Review behavior in the application. Mark the task complete only after checking the result:

```bash
dscc done "$TASK"
```

`apply` does not stage or commit files. The patch path supports changes to existing, selected text files, not new files, renames, binary assets, dependency installation, or arbitrary shell commands. If the proposal misses the mark, use `dscc retry "$TASK"` to return it to approved and request a different proposal. A new successful proposal replaces the previous patch for that ID.

### B. Hand the task to Claude Code

Use this path for work that needs broader repository exploration. Install Claude Code separately and sign in before continuing.

```bash
dscc show "$TASK"
dscc approve "$TASK"  # skip if already approved
dscc claude "$TASK"
git status --short
git diff
```

The CLI runs Claude in print mode, sends the structured prompt over standard input, and uses `acceptEdits`, a 12-turn limit, and a 15-minute process timeout. The NVIDIA key is removed from the child environment. Other variables and normal Claude configuration remain available. **Automatic edit acceptance is not isolation.** Claude may change files immediately. Other permissions can still block work.

A returned or interrupted run moves to review because partial edits may exist even on failure. Check the event log and working tree, including new untracked files. The tool does not guarantee the task was implemented, run your full test suite for you, or automatically undo changes.

## The React task desk

The web interface has three work areas:

- **Board** reads a versioned JSON export in your browser. Filter by state, category, priority, or text. Inspect activity, copy the implementation brief, and export the visible selection as Markdown. The initial sample board is labeled and does not represent your repository.
- **Plan a run** builds Bash commands from a focus, category, optional source paths, count, and interval. Review the context command before running the planning command.
- **Write a task** starts from a blank draft, an example, or a copy of an existing task. Validation is shared with the CLI. Download a single idea and add it with `dscc add`.

The browser does not run commands or write back to your Git directory. A local export is not uploaded by the app. Drafts live in tab memory; save a copy before refreshing or returning home. The home page terminal is an illustrative animation, not a live connection to a running process.

## Command reference

| Command | Purpose |
| --- | --- |
| `dscc help` | Print usage, flags, categories, states, and model ID |
| `dscc doctor` | Inspect local prerequisites and queue health |
| `dscc context [--file PATH]` | Preview paths and selected sources without calling NVIDIA |
| `dscc plan [options]` | Generate one or more tasks |
| `dscc add FILE` | Validate and import a single idea |
| `dscc list` | List IDs, statuses, priorities, and titles |
| `dscc list --query search --status inbox --category tests` | Combine filters |
| `dscc show ID` | Read the prompt, criteria, checks, and event history |
| `dscc approve ID` | Move an inbox item to approved |
| `dscc dismiss ID` | Set aside an active task |
| `dscc reopen ID` | Return an approved, done, or dismissed task to the inbox |
| `dscc retry ID` | Return a reviewed task to approved |
| `dscc patch ID --file PATH` | Generate a local Nemotron patch for review |
| `dscc diff ID` | Print the last saved patch, including historical patches |
| `dscc apply ID` | Apply a pending patch after Git validation |
| `dscc claude ID` | Run Claude Code for one approved task |
| `dscc done ID` | Mark a reviewed task complete |
| `dscc stats` | Count tasks by status, category, and priority |
| `dscc history` | Show up to 100 recent events across the board |
| `dscc export FILE` | Write a JSON board for the React desk |
| `dscc report FILE` | Produce a Markdown handoff grouped by stage |
| `dscc backup DIR` | Copy the board and saved patches to a new directory |
| `dscc verify DIR` | Validate backup structure and pending patch presence |
| `dscc migrate` | Import ideas from the standalone runner |

## Storage, backups, and recovery

The CLI stores data under `dscc/` in the directory returned by `git rev-parse --absolute-git-dir`. In a regular checkout that usually means `.git/dscc/`. Linked worktrees have separate Git directories and therefore separate queues. Switching branches inside a single checkout does not create a new queue.

```text
.git/dscc/
├── board.json           versioned task records and activity
├── 0123456789ab.patch   last saved proposal for one task
└── lock                 writer PID, present during mutations
```

A single writer lock prevents competing queue updates. Board writes use a temporary file and rename. Git edits and board updates are not a single transaction: after a crash, check the actual working tree first. A hard interruption can leave a stale lock. Confirm the recorded process has exited before removing the lock file.

```bash
dscc backup ~/dscc-backup-01
dscc verify ~/dscc-backup-01
dscc report ~/handoff-01.md
```

Use new destination names. Exports and backups deliberately refuse to replace existing files or directories. Back up outside the project so the backup does not dirty your checkout. `verify` checks board structure and required patch presence, not authenticity or compatibility with your current commit. To recover, stop all writers, preserve the current data directory, inspect the trusted backup, then copy its board and patches into the worktree's data directory. Never apply a patch from an untrusted backup.

The board holds up to 1,000 tasks. The web viewer accepts exports up to 12 MB. Large or sensitive boards are better inspected directly with `dscc list` and `dscc show`.

## Standalone runner and migration

The home page also offers `public/keep.mjs` for a small, dependency-free workflow. Download it to a location outside the target repository. With the NVIDIA key set, run:

```bash
node ~/Downloads/keep.mjs
node ~/Downloads/keep.mjs --loop
```

Choose one command. The first saves a single plain-text suggestion. The second makes up to ten requests with five-minute breaks. The optional `--build` flag invokes Claude automatically on each generated suggestion **without the structured CLI approval step**. This mode has broader risk and is intended only for isolated, disposable projects. Prefer the main CLI for reviewable work.

The standalone runner stores `nemotron-prompts.jsonl` in Git metadata. `dscc migrate` imports compatible records into the inbox without deleting the original file. It uses the first prompt line as the title, skips duplicate titles, and adds generic review criteria. Inspect migrated tasks before approving them.

## Privacy and trust boundaries

| Action | Information leaving the local machine |
| --- | --- |
| CLI `plan` | Up to 8,000 characters of eligible tracked paths, focus, category, up to 25 recent titles, and explicitly selected sources sent to NVIDIA |
| CLI `patch` | The task brief and explicitly selected sources sent to NVIDIA |
| CLI `claude` | Prompt and any context accessed by Claude Code under its own settings and service terms |
| Standalone runner | Up to 8,000 characters of tracked path output and 5,000 characters of recent suggestion history sent to NVIDIA; optional Claude execution |
| Task desk file import | Parsed locally in browser memory; no application upload endpoint |

CLI source selection accepts eligible tracked UTF-8 text with LF endings, up to 32,000 bytes per file and 48,000 combined characters. It rejects symlinks, hard-linked files, common sensitive filenames, and some recognizable secret patterns. These are heuristics, not a leak-prevention guarantee. Names, prompts, reports, backups, and generated diffs can all contain confidential information. The standalone runner does not use the CLI's filename filters.

NVIDIA requests use the chat completions endpoint with a 120-second request timeout. HTTP 429, 502, 503, and 504 responses can trigger up to two retries. Plan for service charges and account limits. No local command guarantees an external provider's retention policy, cost, or availability.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `dscc` is not found | Run `npm link` in the toolkit checkout or invoke the entry file by absolute path. |
| No eligible paths | Check `git ls-files`. Untracked files are not included. |
| NVIDIA returns 401 or 403 | Check the key in the current shell and whether the account can use the model. |
| Task generation returns invalid JSON | Narrow the focus, reduce the selected context, and retry. Invalid responses are not inserted. |
| Patch reports an ambiguous edit | Select a smaller file or narrow the task. Repeated text cannot be replaced safely by position inference. |
| Implementation is blocked | Check `git status --short`, including untracked exports. Save unrelated work first. |
| Board looks out of date | Export again and open the new snapshot. The browser does not watch the filesystem. |
| Claude stops early | Inspect the local changes, authentication, permissions, and turn limit. Do not assume nothing changed. |

## Development

```bash
npm ci
npm test
npm run build
npm run dev
```

The test suite uses Node's test runner, disposable Git repositories, a mocked NVIDIA transport, and a simulated Claude process. It exercises real Git patch validation and application without sending source code to a model. Passing offline tests does not establish live account access.

| Path | Responsibility |
| --- | --- |
| `cli/index.mjs` | Command dispatch, argument validation, bounded planning |
| `cli/schema.mjs` | Shared task, board, and edit contracts |
| `cli/context.mjs` | Git discovery, path filtering, explicit source selection |
| `cli/nvidia.mjs` | Model requests, retry policy, response parsing |
| `cli/store.mjs` | Locking, atomic file writes, task transitions |
| `cli/patch.mjs` | Exact replacements, Git checks, Claude execution |
| `cli/maintenance.mjs` | Diagnostics, migration, backup checks, reports |
| `desk/` | React task viewer, command builder, editor, and templates |
| `src.jsx`, `art.jsx`, `style.css` | Landing page, original pixel runner, setup guide |
| `public/keep.mjs` | Downloadable standalone script |
| `test/` | Offline unit and integration coverage |

When contributing a workflow change, include a test for failure as well as success. Keep model credentials out of browser builds, fixtures, screenshots, and logs. Document new data sent to a service before enabling it by default.
