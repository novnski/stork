import { describe, expect, it } from "vite-plus/test";

import {
  ACVILA_MCP_TOOL_NAMES,
  resolveAcvilaMcpSummaryAction,
  resolveAcvilaMcpToolPresentation,
} from "./acvilaMcpToolPresentation.ts";

describe("resolveAcvilaMcpToolPresentation", () => {
  it("recognizes every Acvila tool across provider prefixes and completion suffixes", () => {
    for (const tool of ACVILA_MCP_TOOL_NAMES) {
      const presentation = resolveAcvilaMcpToolPresentation(tool);
      for (const prefix of [
        "mcp__acvila__",
        "Acvila.",
        "acvila.",
        "acvila-direct.",
        "mcp__acvila_direct__",
        "acvila/",
        "acvila:",
        "mcp_acvila_",
        "Acvila ",
        "acvila · ",
      ]) {
        expect(resolveAcvilaMcpToolPresentation(`${prefix}${tool} completed`), tool).toEqual(
          presentation,
        );
      }
      expect(resolveAcvilaMcpToolPresentation(`mcp__another-server__${tool}`), tool).toBeNull();
    }
  });
});

describe("resolveAcvilaMcpSummaryAction", () => {
  it("summarizes an action tool by the action each call ran", () => {
    expect(resolveAcvilaMcpSummaryAction("mcp__acvila__acvila_queue", { action: "list" })).toBe(
      "queue-list",
    );
    expect(resolveAcvilaMcpSummaryAction("acvila_queue", { action: "edit" })).toBe("queue-edit");
    expect(resolveAcvilaMcpSummaryAction("acvila_thread_transfer", { action: "status" })).toBe(
      "thread-transfers",
    );
    expect(resolveAcvilaMcpSummaryAction("acvila_thread_configure", {})).toBe(
      "thread-configuration",
    );
    expect(
      resolveAcvilaMcpSummaryAction("acvila_thread_configure", {
        toolName: "acvila_thread_configure",
        args: { modelSelection: { provider: "codex", model: "gpt-5" } },
      }),
    ).toBe("thread-configure");
    expect(resolveAcvilaMcpSummaryAction("schedule_task", { scheduledTaskId: "task-1" })).toBe(
      "schedule-update",
    );
    expect(resolveAcvilaMcpSummaryAction("delegate_task", { task: "x" })).toBe("delegate");
  });
});
