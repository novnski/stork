import { ProviderInstanceId } from "@novnski/contracts/providerInstance";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "vite-plus/test";

import { decodeJsonReply, fromRunner } from "./textGenerationOperations.ts";

const cleanupPromptSentBy = (options?: { readonly enforcesOutputSchema?: boolean }) => {
  let prompt = "";
  const textGeneration = fromRunner(
    "test",
    (request) => {
      prompt = request.prompt;
      return decodeJsonReply(request, "test", '{"transcription":"Hello world."}');
    },
    options,
  );
  return textGeneration
    .generateTranscriptionPostProcessing({
      cwd: "/",
      prompt: "Clean up the transcript.",
      modelSelection: { instanceId: ProviderInstanceId.make("test"), model: "test" },
    })
    .pipe(
      Effect.map(() => prompt),
      Effect.runPromise,
    );
};

describe("generateTranscriptionPostProcessing", () => {
  it("asks prompt-only runners for the JSON reply they decode", async () => {
    expect(await cleanupPromptSentBy()).toContain(
      'Return only a JSON object with a single "transcription"',
    );
  });

  it("does not ask for JSON when the runner enforces the output schema", async () => {
    expect(await cleanupPromptSentBy({ enforcesOutputSchema: true })).toBe(
      "Clean up the transcript.",
    );
  });
});

describe("generateRunProgressUpdate", () => {
  const runUpdate = (rawReply: string) =>
    fromRunner("test", (request) => decodeJsonReply(request, "test", rawReply))
      .generateRunProgressUpdate({
        cwd: "/",
        userPrompt: "fix pairing",
        recentActivity: "- Edited (completed): PersonalAccess.ts",
        elapsedMinutes: 3,
        modelSelection: { instanceId: ProviderInstanceId.make("test"), model: "test" },
      })
      .pipe(Effect.runPromise);

  it("strips leading meta labels and normalizes empty placeholders", async () => {
    expect(
      await runUpdate('{"message":"Progress update: Updating desktop tunnel probing now."}'),
    ).toEqual({
      message: "Updating desktop tunnel probing now.",
    });
    expect(await runUpdate('{"message":"No new update."}')).toEqual({ message: "" });
  });
});
