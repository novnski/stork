// oxlint-disable-next-line effecttsgo/node-builtin-import -- The desktop bridges HTTP upgrades and their raw sockets on a private Unix listener.
import * as NodeHttp from "node:http";
// oxlint-disable-next-line effecttsgo/node-builtin-import -- The public probe needs an independent DNS answer while still verifying the hostname with TLS.
import * as NodeHttps from "node:https";
import * as NodeNet from "node:net";
import { isPublicFaviconHost } from "@novnski/shared/hostClassification";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

const descriptorPath = "/.well-known/acvila/environment";

class OriginError extends Schema.TaggedError<OriginError>()("PersonalAccessOriginError", {}) {}

const decodeIdentity = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Struct({ environmentId: Schema.String })),
);

// Only the unauthenticated health probe may use a public DNS answer. The host can be on
// a split-DNS network while the phone uses cellular. Never change the app's resolver.
export const probe = Effect.fn("PersonalAccessOrigin.probe")(function* (
  hostname: string,
  address: string,
  id: string,
) {
  if (NodeNet.isIP(address) !== 4 || !isPublicFaviconHost(address)) return false;
  const body = yield* Effect.callback<string | null, OriginError>((resume) => {
    const request = NodeHttps.get(
      {
        hostname: address,
        servername: hostname,
        path: descriptorPath,
        agent: false,
        headers: { host: hostname, accept: "application/json" },
      },
      (reply) => {
        reply.on("error", () => resume(Effect.fail(new OriginError())));
        if (reply.statusCode !== 200) {
          resume(Effect.succeed(null));
          reply.destroy();
          return;
        }
        let text = "";
        reply.setEncoding("utf8");
        reply.on("data", (part: string) => {
          text += part;
          if (text.length > 65536) {
            reply.destroy();
            resume(Effect.fail(new OriginError()));
          }
        });
        reply.on("end", () => resume(Effect.succeed(text)));
      },
    );
    request.on("error", () => resume(Effect.fail(new OriginError())));
    return Effect.sync(() => {
      request.destroy();
    });
  });
  if (body === null) return false;
  return (yield* decodeIdentity(body)).environmentId === id;
});

// Only forward routes that the server protects with a device proof, an audience-bound
// media ticket, a signed asset URL or the single-use OAuth callback state.
const deviceApi = [
  /^\/api\/auth\/(?:session|websocket-ticket(?:\/(?:rpc|media))?|pairing-token|pairing-links\/revoke)$/u,
  /^\/api\/auth\/(?:clients\/(?:revoke|revoke-others)|connect-devices\/(?:approve|revoke))$/u,
  /^\/api\/orchestration\/(?:shell|threads\/[\w.-]+(?:\/(?:transcript|bounded|history))?)$/u,
  /^\/api\/(?:projects(?:\/mutate)?|pull-requests\/diff|preview\/open|peer-link\/client-pairing)$/u,
  /^\/api\/voice\/[\w./-]+$/u,
];

const allowed = (request: NodeHttp.IncomingMessage, hostname: string) => {
  if (request.headers.host !== hostname || request.headers["x-forwarded-proto"] !== "https")
    return false;
  const raw = request.url ?? "";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.includes("#"))
    return false;
  const url = URL.parse(raw, "https://" + hostname);
  if (!url || url.host !== hostname || url.pathname !== raw.split("?")[0]) return false;
  const path = url.pathname;
  const ticket = !!url.searchParams.get("wsTicket");
  const hub = path.startsWith("/api/device-hub/");
  const get = request.method === "GET";
  const post = request.method === "POST";
  if (request.headers.upgrade) {
    if (!get || !ticket) return false;
    if (path === "/ws") return !!url.searchParams.get("dpop");
    return (
      path === "/ws/voice" ||
      path === "/api/preview/tunnel" ||
      path === "/api/preview-stream/ws" ||
      hub
    );
  }
  if (path === descriptorPath) return get;
  if (path === "/oauth/token") return post && !!request.headers.dpop;
  if (path.startsWith("/api/assets/")) return get || request.method === "HEAD";
  if (path.startsWith("/api/attachments/upload/")) return post;
  if (path === "/api/voice/synthesis/audio") return get && !!url.searchParams.get("token");
  if (path === "/api/voice/cloud/openrouter/callback")
    return get && !!url.searchParams.get("state") && !!url.searchParams.get("code");
  if (path === "/api/preview-stream/download") return get && ticket;
  if (path === "/api/preview-stream/upload") return post && ticket;
  if (hub) return ticket;
  return (
    deviceApi.some((route) => route.test(path)) &&
    !!request.headers.dpop &&
    request.headers.authorization?.startsWith("DPoP ") === true
  );
};

const upstream = (req: NodeHttp.IncomingMessage, port: number) => {
  const headers = { ...req.headers };
  delete headers.cookie;
  delete headers.forwarded;
  delete headers["x-forwarded-host"];
  delete headers["x-forwarded-for"];
  return NodeHttp.request({
    host: "127.0.0.1",
    port,
    method: req.method,
    path: req.url,
    headers,
    agent: false,
  });
};

// A private socket makes a crashed or stopped desktop unreachable, even if another app
// subsequently binds the old TCP port. Never forward the desktop UI or local control endpoints.
export const listen = Effect.fn("PersonalAccessOrigin.listen")(function* (
  socketPath: string,
  hostname: string,
  port: number,
) {
  const sockets = new Set<NodeNet.Socket>();
  const server = NodeHttp.createServer((req, res) => {
    if (!allowed(req, hostname)) {
      res.writeHead(404, { "cache-control": "private, no-store" }).end();
      return;
    }
    const target = upstream(req, port);
    res.once("close", () => target.destroy());
    target.on("error", () => {
      if (res.headersSent) res.destroy();
      else res.writeHead(502).end();
    });
    target.on("response", (reply) => {
      delete reply.headers["set-cookie"];
      reply.headers["cache-control"] = "private, no-store, no-transform";
      res.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.on("error", () => res.destroy());
      reply.pipe(res);
    });
    req.pipe(target);
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  server.on("upgrade", (req, client, head) => {
    client.on("error", () => client.destroy());
    if (!allowed(req, hostname) || req.headers.upgrade?.toLowerCase() !== "websocket") {
      client.destroy();
      return;
    }
    const target = upstream(req, port);
    client.once("close", () => target.destroy());
    target.on("error", () => client.destroy());
    target.on("response", (response) => {
      response.resume();
      client.write(`HTTP/1.1 ${response.statusCode ?? 502} Rejected\r\n`);
      for (const header of ["x-acvila-tunnel-port-refused", "x-acvila-tunnel-disabled"]) {
        if (response.headers[header] === "1") client.write(`${header}: 1\r\n`);
      }
      client.end("Connection: close\r\n\r\n");
    });
    target.on("upgrade", (reply, peer, rest) => {
      peer.on("error", () => client.destroy());
      peer.once("close", () => client.destroy());
      client.once("close", () => peer.destroy());
      if (client.destroyed) return peer.destroy();
      client.write("HTTP/1.1 101 Switching Protocols\r\n");
      for (let i = 0; i < reply.rawHeaders.length; i += 2) {
        client.write(`${reply.rawHeaders[i]}: ${reply.rawHeaders[i + 1]}\r\n`);
      }
      client.write("\r\n");
      if (rest.length) client.write(rest);
      if (head.length) peer.write(head);
      client.pipe(peer);
      peer.pipe(client);
    });
    target.end();
  });
  yield* Effect.acquireRelease(
    Effect.callback<void, OriginError>((resume) => {
      server.on("error", () => resume(Effect.fail(new OriginError())));
      server.listen(socketPath, () => resume(Effect.void));
    }),
    () =>
      Effect.sync(() => {
        for (const socket of sockets) socket.destroy();
        server.close();
      }),
  );
});
