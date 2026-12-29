// oxlint-disable-next-line effecttsgo/node-builtin-import -- NodeHttpServer requires a node:http server factory.
import * as NodeHttp from "node:http";
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as HttpServer from "effect/http/HttpServer";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

// electron-updater's generic provider speaks HTTP. Keep the two files on this Mac,
// with a new unguessable URL for each launch and no separate background service.
export const servePersonalMacFeed = Effect.fn("desktop.updates.servePersonalMacFeed")(function* (
  directory: string,
) {
  const context = yield* Layer.build(
    NodeHttpServer.layer(NodeHttp.createServer, { host: "127.0.0.1", port: 0 }),
  );
  const random = yield* SecureRandom.SecureRandom.pipe(Effect.provide(SecureRandom.layerWebCrypto));
  const prefix = `/${yield* random.uuidV4()}/`;
  return yield* Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const missing = HttpServerResponse.empty({ status: 404 });
    yield* HttpServer.serveEffect(
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        if (request.method !== "GET" || !request.url.startsWith(prefix)) return missing;
        const name = request.url.slice(prefix.length).split("?", 1)[0] ?? "";
        if (name !== "latest-mac.yml" && !/^Acvila-\d+\.\d+\.\d+-arm64\.zip$/.test(name)) {
          return missing;
        }
        const file = path.join(directory, name);
        if ((yield* fs.realPath(file)) !== file) return missing;
        return yield* HttpServerResponse.file(file, { headers: { "cache-control": "no-store" } });
      }).pipe(Effect.orElseSucceed(() => missing)),
    );
    const { address } = yield* HttpServer.HttpServer;
    if (address._tag === "UnixPathAddress") return yield* Effect.die("Expected a TCP listener");
    return `http://127.0.0.1:${address.port}${prefix}`;
  }).pipe(Effect.provide(context));
});
