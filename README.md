# DON'T STOP CLAUDE CODE

A React setup guide and a local prompt runner for NVIDIA Nemotron 3 Ultra 550B (`nvidia/nemotron-3-ultra-550b-a55b`) and Claude Code.

## Website

Node.js 22+: `npm ci`, then `npm run dev`. Build with `npm run build`. The terminal preview is simulated.

## Runner

Save `public/keep.mjs` to Downloads. In Bash, inside a trusted Git checkout:

```bash
read -rs -p 'NVIDIA API key: ' NVIDIA_API_KEY; echo
NVIDIA_API_KEY="$NVIDIA_API_KEY" node ~/Downloads/keep.mjs
unset NVIDIA_API_KEY
```

By default this prints one idea and appends it to Git's local `nemotron-prompts.jsonl`. The runner sends up to 8,000 characters of tracked paths and 5,000 characters of recent prompts to NVIDIA. Do not use sensitive projects. Never commit keys.

- `--loop`: repeat up to ten times with five-minute breaks in a dedicated terminal. Ctrl+C stops the loop.
- `--build`: pass each suggestion to an installed, authenticated Claude Code CLI with automatic edit acceptance and a 12-turn limit. Other permissions can still block execution. Use a disposable checkout, inspect diffs, and run tests before merging. Both services may charge for usage.
