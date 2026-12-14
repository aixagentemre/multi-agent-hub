import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);

export async function git(cwd: string, ...args: string[]) {
  const { stdout } = await run("git", args, { cwd, maxBuffer: 32 * 1024 * 1024 });
  return stdout.trim();
}

/** Accepts owner/repo, a github URL or an existing local path. */
export function githubUrl(input: string): string | undefined {
  const m = input.trim().match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/);
  return m ? `https://github.com/${m[1]}.git` : undefined;
}

export async function cloneRepo(url: string, dest: string) {
  await run("git", ["clone", url, dest], { maxBuffer: 32 * 1024 * 1024 });
}

export async function addWorktree(repo: string, path: string, branch: string) {
  await git(repo, "worktree", "add", "-b", branch, path);
}

export async function diffStat(cwd: string) {
  return git(cwd, "status", "--short");
}

/** Alle Änderungen inkl. neuer Dateien gegen HEAD. */
export async function fullDiff(cwd: string) {
  await git(cwd, "add", "-A", "-N");
  return git(cwd, "diff", "HEAD");
}

export async function commitAll(cwd: string, message: string) {
  await git(cwd, "add", "-A");
  const status = await git(cwd, "status", "--porcelain");
  if (!status) throw new Error("Keine Änderungen zum Committen.");
  await git(cwd, "-c", "user.name=Agent Hub", "-c", "user.email=hub@localhost", "commit", "-m", message);
  return git(cwd, "rev-parse", "--short", "HEAD");
}

export async function pushBranch(cwd: string, branch: string) {
  await git(cwd, "push", "-u", "origin", branch);
}

/** Öffnet einen PR per gh CLI; ohne gh kommt die Compare-URL zurück. */
export async function openPr(cwd: string, branch: string, title: string, remote?: string) {
  try {
    const { stdout } = await run("gh", ["pr", "create", "--head", branch, "--title", title, "--body", "Erstellt vom Multi-Agent-Hub"], { cwd });
    return stdout.trim();
  } catch {
    const url = remote ? remote.replace(/\.git$/, "") : (await git(cwd, "remote", "get-url", "origin")).replace(/\.git$/, "");
    return `${url}/compare/${branch}?expand=1`;
  }
}
