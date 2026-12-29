import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Cause from "effect/Cause";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as UrlParams from "effect/http/UrlParams";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import {
  buildDiscordReleaseAnnouncement,
  notifyDiscordReleaseCommand,
  postDiscordWebhook,
} from "./notify-discord-release.ts";

const latestAnnouncement = {
  target: "latest",
  roleId: "222222222222222222",
  releaseName: "Acvila v1.2.3",
  version: "1.2.3",
  tag: "v1.2.3",
  releaseUrl: new URL("https://github.com/novnski/acvila/releases/tag/v1.2.3"),
  timestamp: "2026-05-01T01:41:00.000Z",
} as const;
const webhookUrl = new URL("https://discord.com/api/webhooks/123456/test-secret-token");
const runCli = Command.runWith(notifyDiscordReleaseCommand, { version: "0.0.0" });
const configLayer = ConfigProvider.layer(
  ConfigProvider.fromEnv({ env: { DISCORD_WEBHOOK_URL: webhookUrl.href } }),
);
const PayloadSchema = Schema.fromJsonString(
  Schema.Struct({
    content: Schema.String,
    allowed_mentions: Schema.Struct({
      parse: Schema.Array(Schema.String),
      roles: Schema.Array(Schema.String),
    }),
    embeds: Schema.Array(
      Schema.Struct({ title: Schema.String, description: Schema.String, url: Schema.String }),
    ),
  }),
);
const decodePayload = Schema.decodeUnknownSync(PayloadSchema);
const captureClient = (requests: string[], status = 204) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      assert.deepStrictEqual(UrlParams.getAll(request.urlParams, "wait"), ["true"]);
      assert.equal(request.body._tag, "Uint8Array");
      if (request.body._tag !== "Uint8Array") return Effect.die("Expected JSON request body");
      requests.push(new TextDecoder().decode(request.body.body));
      return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status })));
    }),
  );

it("builds a concise latest release announcement linking to GitHub", () => {
  assert.deepStrictEqual(buildDiscordReleaseAnnouncement(latestAnnouncement), [
    {
      content: "-# <@&222222222222222222>",
      allowed_mentions: { parse: [], roles: [latestAnnouncement.roleId] },
      embeds: [
        {
          title: latestAnnouncement.releaseName,
          url: latestAnnouncement.releaseUrl.href,
          description: `[View full release notes on GitHub](${latestAnnouncement.releaseUrl.href})`,
          color: 0x2ecc71,
          footer: { text: "v1.2.3" },
          timestamp: latestAnnouncement.timestamp,
        },
      ],
    },
  ]);
});

it("suppresses everyone, here, user, and role mentions in titles and versions", () => {
  const mentions = `@everyone @here <@123> <@!123> <@&456> <@&${latestAnnouncement.roleId}>`;
  const inert = mentions.replaceAll("@", "@\u200b");
  const payloads = buildDiscordReleaseAnnouncement({
    ...latestAnnouncement,
    releaseName: mentions,
    version: mentions,
  });
  assert.equal(payloads.length, 1);
  assert.equal(payloads[0]?.embeds[0]?.title, inert);
  assert.equal(payloads[0]?.embeds[0]?.footer.text, `v${inert}`);
  assert.deepStrictEqual(payloads[0]?.allowed_mentions, {
    parse: [],
    roles: [latestAnnouncement.roleId],
  });
  assert.ok(!payloads[0]?.content.includes("@everyone"));
  assert.ok(!payloads[0]?.content.includes("@here"));
});

it.effect("retains safe request context without leaking the webhook URL or nested cause", () =>
  Effect.gen(function* () {
    const payload = buildDiscordReleaseAnnouncement(latestAnnouncement)[0]!;
    const logs: string[] = [];
    const client = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.EncodeError({
              request,
              cause: new Error(`Encoder failed for ${webhookUrl.href}`),
            }),
          }),
        ),
      ),
    );
    const error = yield* postDiscordWebhook(webhookUrl, payload, latestAnnouncement).pipe(
      Effect.tapCause(Effect.logError),
      Effect.provide([
        client,
        Logger.layer([
          Logger.make((options) => {
            logs.push(Logger.formatJson.log(options));
          }),
        ]),
      ]),
      Effect.flip,
    );
    if (error._tag !== "DiscordReleaseWebhookRequestError")
      assert.fail(`Unexpected error: ${error._tag}`);
    assert.equal(error.reason, "EncodeError");
    assert.equal(error.target, "latest");
    assert.equal(error.tag, latestAnnouncement.tag);
    assert.equal(error.webhookOrigin, webhookUrl.origin);
    assert.equal(error.webhookPathnameSegmentCount, 4);
    assert.equal(error.contentLength, payload.content.length);
    assert.equal(error.allowedRoleMentionCount, 1);
    assert.ok(!Cause.pretty(Cause.fail(error)).includes("test-secret-token"));
    assert.ok(!logs.join("\n").includes("test-secret-token"));
  }),
);

function workflowRun(workflow: string, stepName: string) {
  const step = workflow.split(`      - name: ${stepName}\n`)[1]?.split("\n      - name:")[0];
  assert.ok(step, `Missing workflow step: ${stepName}`);
  const run = step.split("        run: |\n")[1];
  assert.ok(run, `Missing run block: ${stepName}`);
  return run
    .split("\n")
    .map((line) => line.replace(/^          /, ""))
    .join("\n");
}

it.layer(NodeServices.layer)("Discord release CLI and workflow", (it) => {
  it.effect("announces latest stable releases from the workflow", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const temp = yield* fs.makeTempDirectoryScoped({ prefix: "discord release " });
      const workflow = yield* fs.readFileString(
        yield* path.fromFileUrl(new URL("../.github/workflows/release.yml", import.meta.url)),
      );
      const replacements: Record<string, string> = {
        "needs.preflight.outputs.release_name": latestAnnouncement.releaseName,
        "needs.preflight.outputs.version": latestAnnouncement.version,
        "needs.preflight.outputs.tag": latestAnnouncement.tag,
        "github.repository": "novnski/acvila",
      };
      const announce = workflowRun(workflow, "Announce latest release on Discord").replace(
        /\$\{\{ (.*?) \}\}/g,
        (_, key: string) => {
          assert.ok(replacements[key], `Unexpected expression: ${key}`);
          return replacements[key]!;
        },
      );
      const announceStatus = yield* spawner.exitCode(
        ChildProcess.make(
          "bash",
          ["-e", "-c", `node() { printf '%s\\0' "$@" > "$RUNNER_TEMP/args"; }\n${announce}`],
          { env: { RUNNER_TEMP: temp, DISCORD_MENTION_ROLE_ID: latestAnnouncement.roleId } },
        ),
      );
      assert.equal(announceStatus, 0);
      const args = (yield* fs.readFileString(`${temp}/args`)).split("\0").slice(1, -1);
      const requests: string[] = [];
      yield* runCli(args).pipe(Effect.provide([configLayer, captureClient(requests)]));
      const payloads = requests.map((request) => decodePayload(request));
      assert.equal(payloads.length, 1);
      assert.equal(payloads[0]?.embeds[0]?.title, latestAnnouncement.releaseName);
      assert.equal(
        payloads[0]?.embeds[0]?.description,
        `[View full release notes on GitHub](${latestAnnouncement.releaseUrl.href})`,
      );
      assert.deepStrictEqual(payloads[0]?.allowed_mentions, {
        parse: [],
        roles: [latestAnnouncement.roleId],
      });
      assert.ok(
        workflow
          .slice(workflow.indexOf("  announce_discord:"))
          .includes("needs.preflight.outputs.release_channel != 'preview'"),
      );
    }),
  );
});
