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
