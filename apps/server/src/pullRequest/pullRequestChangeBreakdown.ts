import type { PullRequestChangeBreakdown } from "@novnski/contracts/pullRequest";
import { summarizeChangedFiles } from "@novnski/shared/changedFileKind";
import type { ProviderFileStats } from "@novnski/source-control-core/server/PullRequestProvider";

export function toChangeBreakdown(stats: ProviderFileStats): PullRequestChangeBreakdown {
  if (stats.truncated) return null;
  return summarizeChangedFiles(stats.files);
}
