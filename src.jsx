import Desk from "./desk/Desk.jsx";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Terminal,
  ArrowUpRight,
  ArrowRight,
  Copy,
  Check,
  X,
  Play,
  Pause,
  Download,
} from "lucide-react";
import Runner from "./art";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
const model = "nvidia/nemotron-3-ultra-550b-a55b";
const repo = "https://github.com/PLAYEPERORIU/DONT-STOP-CLAUDE-CODE";
function CopyButton({ text }) {
  const [done, set] = useState(false);
  return (
    <button
      aria-label="Copy command"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 1800);
        } catch {
          window.prompt("Copy this command", text);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
    </button>
  );
}
function Setup({ close }) {
  const [build, set] = useState(false);
  const command = `read -rs -p 'NVIDIA API key: ' NVIDIA_API_KEY; echo\nNVIDIA_API_KEY="$NVIDIA_API_KEY" node ~/Downloads/keep.mjs --loop${build ? " --build" : ""}\nunset NVIDIA_API_KEY`;
  return (
    <dialog
      ref={(d) => {
        if (d && !d.open) d.showModal();
      }}
      onCancel={close}
    >
      <button className="close" onClick={close}>
        <X />
      </button>
      <a href="#desk" onClick={close}>
        Advanced CLI &amp; task desk →
      </a>
      <h2>Start your loop.</h2>
      <p>
        Use Node.js 22+ in a trusted Git project. Save the script in your
        Downloads folder.
      </p>
      <a href="/keep.mjs" download className="btn">
        <Download /> Download keep.mjs
      </a>
      <p>
        <a href={"https://build.nvidia.com/" + model} target="_blank">
          Get an NVIDIA API key ↗
        </a>{" "}
        · Enter it only in your terminal when prompted. Input stays hidden.
      </p>
      <div className="tabs">
        {["Prompts only", "Claude builds"].map((x, i) => (
          <button
            key={x}
            className={build === !!i ? "active" : ""}
            onClick={() => set(!!i)}
          >
            {x}
          </button>
        ))}
      </div>
      <p>
        {build
          ? "Requires signed-in Claude Code. Automatically accepts file edits from generated tasks. Use an isolated checkout and review changes. Claude usage may cost extra."
          : "Saves ideas to .git/nemotron-prompts.jsonl without editing your source files."}
      </p>
      <pre>
        {command}
        <CopyButton text={command} />
      </pre>
      <p>
        Run from your project in a separate Bash terminal. Sends tracked
        filenames and recent suggestions to NVIDIA every five minutes, up to ten
        times. API charges may apply. Stop with Ctrl+C.
      </p>
      <code>{model}</code>
    </dialog>
  );
}
const ideas = [
  "Add keyboard shortcuts to the command palette.",
  "Show a helpful empty state for new projects.",
  "Restore the last open tab after a refresh.",
];
function Demo() {
  const [play, set] = useState(true),
    [n, next] = useState(0);
  React.useEffect(() => {
    if (play) {
      const t = setInterval(() => next((i) => (i + 1) % ideas.length), 5000);
      return () => clearInterval(t);
    }
  }, [play]);
  return (
    <section id="demo">
      <div className="bar">
        <div className="lights">
          <i />
          <i />
          <i />
        </div>
        keep.mjs — terminal
        <button
          onClick={() => set(!play)}
          aria-label={play ? "Pause demo" : "Play demo"}
        >
          {play ? <Pause /> : <Play />} DEMO
        </button>
      </div>
      <article>
        <div>
          <b>$</b> node ~/Downloads/keep.mjs --loop --build
        </div>
        <div>
          <em>✓</em> Project paths loaded
        </div>
        <div>
          <em>✓</em> Connected to Nemotron 3 Ultra 550B
        </div>
        <div key={n} className="idea">
          <b>→ Next prompt</b> “{ideas[n]}”
        </div>
        <div>
          <b>›</b> Claude Code is working
          <span className="cursor" />
        </div>
      </article>
    </section>
  );
}
function App() {
  const [desk, show] = useState(location.hash === "#desk");
  React.useEffect(() => {
    const update = () => {
      show(location.hash === "#desk");
      if (!location.hash || location.hash === "#desk") window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [open, set] = useState(false);
  return (
    <>
      {desk ? (
        <Desk />
      ) : (
        <>
          <header>
            <nav>
              <strong>
                <span className="logo">✳</span> DON'T STOP
              </strong>
              <a className="desk-link" href="#desk">
                Task desk
              </a>
              <a href="#how">How it works</a>
              <button onClick={() => set(true)}>Setup guide</button>
              <a className="github" href={repo} target="_blank">
                <svg width="19" height="19" viewBox="0 0 24 24">
                  <path d="M12 1a11 11 0 0 0-3.5 21.4c.6.1.8-.2.8-.5v-2c-3.2.7-3.9-1.3-3.9-1.3-.5-1.3-1.3-1.6-1.3-1.6-1-.8.1-.8.1-.8 1.1.1 1.7 1.2 1.7 1.2 1 1.7 2.7 1.2 3.4.9.1-.7.4-1.2.7-1.5-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0C17.2 4.5 18.2 5 18.2 5c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.5.4.8 1.1.8 2.2v2.7c0 .3.2.6.8.5A11 11 0 0 0 12 1" />
                </svg>
                GitHub <ArrowUpRight />
              </a>
            </nav>
          </header>
          <main>
            <div className="hero">
              <div>
                <small>
                  <i /> POWERED BY NEMOTRON 3 ULTRA 550B
                </small>
                <h1>
                  DON'T STOP
                  <br />
                  CLAUDE CODE<span>.</span>
                </h1>
                <p>
                  Out of ideas? Nemotron writes the next prompt and Claude Code
                  keeps building. All in the background.
                </p>
                <div className="actions">
                  <button className="btn" onClick={() => set(true)}>
                    <Terminal /> Get started
                  </button>
                  <a href="#demo">
                    See it in action <ArrowRight />
                  </a>
                </div>
              </div>
              <Runner />
            </div>
            <Demo />
            <div id="how">
              <small>THE WORKFLOW</small>
              <h2>How it works</h2>
              <div className="steps">
                {[
                  [
                    "Read the project",
                    "The local script lists tracked file paths. It sends names, not file contents, to NVIDIA.",
                  ],
                  [
                    "Find the next idea",
                    "Nemotron suggests one focused change with acceptance criteria and tests.",
                  ],
                  [
                    "Choose who builds",
                    "Review saved prompts yourself or let Claude Code implement them in a separate terminal.",
                  ],
                ].map(([x, y], i) => (
                  <div key={x}>
                    <small>0{i + 1} /</small>
                    <h3>{x}</h3>
                    <p>{y}</p>
                  </div>
                ))}
              </div>
              <button className="btn" onClick={() => set(true)}>
                Open setup guide <ArrowRight />
              </button>
            </div>
          </main>
        </>
      )}
      {open && <Setup close={() => set(false)} />}
    </>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
