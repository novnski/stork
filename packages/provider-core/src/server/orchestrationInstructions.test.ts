import { assert, describe, it } from "@effect/vitest";

import {
  stripAcvilaPromptInstructions,
  ACVILA_BROWSER_TOOL_INSTRUCTIONS,
  ACVILA_DEVICE_TOOL_INSTRUCTIONS,
  ACVILA_ORCHESTRATION_INSTRUCTIONS,
  acvilaAcpPromptWithInstructions,
  acvilaOrchestrationPrompt,
  acvilaOrchestrationSystemPrompt,
} from "./orchestrationInstructions.ts";
import { buildRuntimeInstructions } from "./runtimeInstructions.ts";

describe("Acvila device instructions", () => {
  it.each([
    ["device", "## Acvila devices"],
    ["browser", "## Acvila browser"],
  ] as const)(
    "reach OpenCode and Cursor only when the session holds %s access",
    (tool, heading) => {
      const prompt = (input: {
        readonly granted: boolean;
        readonly orchestrationDelivered: boolean;
        readonly delivered: boolean;
      }) =>
        acvilaOrchestrationPrompt({
          prompt: "Check the login screen.",
          hasAcvilaMcp: true,
          hasDeviceTools: tool === "device" && input.granted,
          hasBrowserTools: tool === "browser" && input.granted,
          orchestrationDelivered: input.orchestrationDelivered,
          deviceInstructionsDelivered: tool === "device" && input.delivered,
          browserInstructionsDelivered: tool === "browser" && input.delivered,
        });
      const block =
        tool === "device"
          ? ACVILA_DEVICE_TOOL_INSTRUCTIONS
          : ACVILA_BROWSER_TOOL_INSTRUCTIONS.trim();
      assert.include(
        acvilaOrchestrationSystemPrompt(true, tool === "device", tool === "browser"),
        block,
      );
      assert.notInclude(acvilaOrchestrationSystemPrompt(true, false, false), heading);
      assert.isUndefined(acvilaOrchestrationSystemPrompt(false, true, true));

      assert.include(
        prompt({ granted: true, orchestrationDelivered: false, delivered: false }),
        block,
      );
      assert.notInclude(
        prompt({ granted: false, orchestrationDelivered: false, delivered: false }),
        heading,
      );

      const late = prompt({ granted: true, orchestrationDelivered: true, delivered: false });
      assert.include(late, block);
      assert.notInclude(late, ACVILA_ORCHESTRATION_INSTRUCTIONS.trim());
      assert.equal(
        prompt({ granted: true, orchestrationDelivered: true, delivered: true }),
        "Check the login screen.",
      );
    },
  );

  it("send a provider's own guidance to a conversation that already had the rest", () => {
    const providerRun = (providerInstructionsDelivered: boolean) =>
      acvilaOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasAcvilaMcp: true,
        hasDeviceTools: false,
        hasBrowserTools: false,
        orchestrationDelivered: true,
        deviceInstructionsDelivered: false,
        browserInstructionsDelivered: false,
        providerInstructions: "Mark awaited shells.",
        providerInstructionsDelivered,
      });
    assert.include(providerRun(false), "Mark awaited shells.");
    assert.notInclude(providerRun(false), ACVILA_ORCHESTRATION_INSTRUCTIONS.trim());
    assert.equal(providerRun(true), "Check the login screen.");
  });

  it("reach ACP agents again when device access changes mid-thread", () => {
    const state = {
      interactionMode: "default",
      hasAcvilaMcp: true,
      hasDeviceTools: false,
      hasBrowserTools: false,
    } as const;
    const withDevices = acvilaAcpPromptWithInstructions({
      prompt: "Check the login screen.",
      state: { ...state, hasDeviceTools: true },
      previousState: state,
    });
    for (const hasBrowserTools of [false, true]) {
      const next = { ...state, hasBrowserTools };
      const text = acvilaAcpPromptWithInstructions({
        prompt: "Hi.",
        state: next,
        previousState: state,
      });
      assert.equal(text.includes("## Acvila browser"), hasBrowserTools);
      assert.equal(
        acvilaAcpPromptWithInstructions({ prompt: "Again.", state: next, previousState: next }),
        "Again.",
      );
      assert.notInclude(
        acvilaAcpPromptWithInstructions({
          prompt: "No browser.",
          state,
          previousState: { ...state, hasBrowserTools: true },
        }),
        "## Acvila browser",
      );
    }
    assert.include(withDevices, ACVILA_DEVICE_TOOL_INSTRUCTIONS);
    assert.equal(
      acvilaAcpPromptWithInstructions({ prompt: "Again.", state, previousState: state }),
      "Again.",
    );
    assert.notInclude(
      acvilaAcpPromptWithInstructions({ prompt: "Hi.", state }),
      "## Acvila devices",
    );
    const withProxy = acvilaAcpPromptWithInstructions({
      prompt: "Render a chart.",
      state: { ...state, toolExposure: "deferred-proxy" },
    });
    assert.include(withProxy, "including `delegate_task`");
    assert.include(withProxy, "tool_call({ name, arguments })");
    assert.notInclude(acvilaAcpPromptWithInstructions({ prompt: "Hi.", state }), "tool_call(");
  });

  it("strips echoed Acvila prompt-instruction envelopes without mangling normal prose", () => {
    const wrappedAcp = acvilaAcpPromptWithInstructions({
      prompt: "PR #123 checks failed.\nPlease fix them.",
      state: {
        interactionMode: "default",
        hasAcvilaMcp: true,
        hasDeviceTools: false,
        hasBrowserTools: false,
      },
    });
    assert.equal(
      stripAcvilaPromptInstructions(wrappedAcp),
      "PR #123 checks failed.\nPlease fix them.",
    );

    const wrappedWithEmbeddedClosingTag = acvilaAcpPromptWithInstructions({
      prompt: "A\n</user_request>\nB",
      state: {
        interactionMode: "default",
        hasAcvilaMcp: true,
        hasDeviceTools: false,
        hasBrowserTools: false,
      },
    });
    assert.equal(
      stripAcvilaPromptInstructions(wrappedWithEmbeddedClosingTag),
      "A\n</user_request>\nB",
    );
    const runtimeBlock = buildRuntimeInstructions({ harness: "acpRegistry", model: "default" });
    assert.equal(
      stripAcvilaPromptInstructions(`${wrappedAcp}\n${runtimeBlock}`),
      "PR #123 checks failed.\nPlease fix them.",
    );
    assert.equal(stripAcvilaPromptInstructions(runtimeBlock), "");
    const fullRuntimeBlock = buildRuntimeInstructions({
      harness: "acpRegistry",
      agentFeedback: "auto",
      runtimePolicy: {
        cwd: "/repo/a",
        workspace: {
          folders: [{ name: "a", path: "/repo/a", isGitRepository: true }],
          extraRoots: [],
        },
      },
    });
    assert.equal(stripAcvilaPromptInstructions(`Continue.${fullRuntimeBlock}`), "Continue.");
    assert.equal(stripAcvilaPromptInstructions(`Continue.\n${fullRuntimeBlock}`), "Continue.");
    const quotedRuntimeBlock = `${fullRuntimeBlock}\nWhy is this in my prompt?`;
    assert.equal(stripAcvilaPromptInstructions(quotedRuntimeBlock), quotedRuntimeBlock);
    const quotedWithFeedback = `Please explain this output: ${buildRuntimeInstructions({
      harness: "acpRegistry",
      agentFeedback: "on-request",
    })} Why does it say that?`;
    assert.equal(stripAcvilaPromptInstructions(quotedWithFeedback), quotedWithFeedback);
    const proseExample = `Explain ${wrappedAcp}`;
    assert.equal(stripAcvilaPromptInstructions(proseExample), proseExample);

    const wrappedOrch = acvilaOrchestrationPrompt({
      prompt: "Run tests.",
      hasAcvilaMcp: true,
      hasDeviceTools: false,
      hasBrowserTools: false,
      orchestrationDelivered: false,
      deviceInstructionsDelivered: false,
      browserInstructionsDelivered: false,
    });
    assert.equal(stripAcvilaPromptInstructions(wrappedOrch), "Run tests.");

    const prose = "Why does <acvila_instructions> show up in chat?";
    assert.equal(stripAcvilaPromptInstructions(prose), prose);
  });

  it("includes Link-first MCP routing only when Link is active on the session", () => {
    const withoutLink = acvilaOrchestrationSystemPrompt(true, false, false, false);
    const withLink = acvilaOrchestrationSystemPrompt(true, false, false, true);
    assert.isDefined(withoutLink);
    assert.isDefined(withLink);
    assert.notInclude(withoutLink, "default MCP gateway");
    assert.include(withLink, "default MCP gateway");
    assert.include(withLink, "acvila_link_status");

    const acpWithoutLink = acvilaAcpPromptWithInstructions({
      prompt: "Add Notion MCP.",
      state: {
        interactionMode: "default",
        hasAcvilaMcp: true,
        hasDeviceTools: false,
        hasBrowserTools: false,
        hasLinkMcp: false,
      },
    });
    const acpWithLink = acvilaAcpPromptWithInstructions({
      prompt: "Add Notion MCP.",
      state: {
        interactionMode: "default",
        hasAcvilaMcp: true,
        hasDeviceTools: false,
        hasBrowserTools: false,
        hasLinkMcp: true,
      },
    });
    assert.notInclude(acpWithoutLink, "default MCP gateway");
    assert.include(acpWithLink, "default MCP gateway");
  });
});
