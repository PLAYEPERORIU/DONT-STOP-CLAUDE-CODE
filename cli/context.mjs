import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
export function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
export function project() {
  try {
    process.chdir(git("rev-parse", "--show-toplevel").trim());
    return join(git("rev-parse", "--absolute-git-dir").trim(), "dscc");
  } catch {
    throw Error("Open a Git working tree before running this command.");
  }
}
export function requireClean() {
  if (git("status", "--porcelain").trim())
    throw Error("Working tree is not clean. Save or stash changes first.");
}
const privateNames =
  /(^|\/)(\.env|\.git|\.ssh|\.npmrc|\.netrc|\.aws|\.yarnrc|id_rsa|credentials|secrets?|tokens?)(\.|\/|$)|\.(key|pem|pfx|p12|sqlite|db|jks|kdbx)$|(^|\/)(dist|node_modules|vendor|coverage|build)\//i;
const source =
  /\.(jsx?|tsx?|mjs|cjs|css|scss|html|vue|svelte|py|rs|go|java|rb|php|swift|kt|md|txt|c|cpp|h)$/i;
export function allowed(path) {
  return (
    /^[\w./@+-]+$/.test(path) &&
    path.length <= 300 &&
    !path.startsWith("-") &&
    !path.split("/").some((part) => ["", ".", ".."].includes(part)) &&
    !privateNames.test(path)
  );
}
export function tracked() {
  return git("ls-files", "-z").split("\0").filter(allowed);
}
export function readSource(path, paths) {
  if (!allowed(path) || !source.test(path) || !paths.includes(path))
    throw Error(`Not an eligible tracked source: ${path}`);
  const full = resolve(path);
  const stat = lstatSync(full);
  if (
    !stat.isFile() ||
    stat.nlink !== 1 ||
    realpathSync(full) !== full ||
    stat.size > 32000
  )
    throw Error(`Expected a regular source file under 32 KB: ${path}`);
  const content = readFileSync(full, "utf8");
  if (/[\0\ufffd\r]/.test(content))
    throw Error("Only UTF-8 text with LF endings is supported.");
  if (
    /nvapi-[\w-]{12,}|-----BEGIN .*PRIVATE KEY-----|(?:api[_-]?key|password|secret)\s*[:=]\s*["'][^"']{8,}/i.test(
      content,
    )
  )
    throw Error(`Possible sensitive value in ${path}. Choose another file.`);
  return content;
}
export function context(files = []) {
  const paths = tracked();
  if (!paths.length)
    throw Error("Track at least one eligible project file first.");
  if (files.length > 4) throw Error("Choose up to four source files.");
  const sources = Object.fromEntries(
    [...new Set(files)].map((path) => [path, readSource(path, paths)]),
  );
  if (Object.values(sources).join("").length > 48000)
    throw Error("Combined sources exceed 48,000 characters.");
  let size = 0;
  const names = [];
  for (const p of paths) {
    size += p.length + 1;
    if (size > 8000) break;
    names.push(p);
  }
  return { paths: names, sources };
}
