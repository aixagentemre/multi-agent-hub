import type { PullRequestChangeBreakdown } from "@agenthub/contracts";
import { summarizeChangedFiles } from "@agenthub/shared/changedFileKind";
import type { ProviderFileStats } from "@agenthub/source-control-core/server/PullRequestProvider";

export function toChangeBreakdown(stats: ProviderFileStats): PullRequestChangeBreakdown {
  if (stats.truncated) return null;
  return summarizeChangedFiles(stats.files);
}
