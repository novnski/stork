import { expect, it } from "vite-plus/test";
import { AuthMcpClientAccess } from "@novnski/contracts/auth";
import { RuntimeMode } from "@novnski/contracts/providerPolicy";

import {
  agentRedirectUrl,
  resolveApprovalDecision,
  resolveMcpAccess,
} from "./ConnectAgentSurface.logic";

it.each(RuntimeMode.literals)("keeps MCP access within the %s policy ceiling", (maxRuntimeMode) => {
  const ceiling = { organization: "Example", maxRuntimeMode };
  expect(resolveMcpAccess(null, ceiling, false)).toBe(maxRuntimeMode);
  expect(resolveMcpAccess(null, ceiling, true)).toBe(maxRuntimeMode);
  expect(resolveMcpAccess("auto", ceiling, false)).toBe(
    maxRuntimeMode === "full-access" ? "auto" : maxRuntimeMode,
  );
  expect(resolveMcpAccess("read-only", ceiling, false)).toBe("read-only");
  expect(resolveMcpAccess("approval-required", ceiling, false)).toBe("approval-required");
});

it("defaults MCP approval to full access, respects level-bound codes, and falls back for read-only sessions", () => {
  const signedOut = {
    clientName: "Poke",
    redirectHost: "poke.com",
    environmentHost: "prod-a1.relay.example",
  };
  const details = { ...signedOut, csrfToken: "csrf", oneClickAccess: AuthMcpClientAccess.literals };
  const access = resolveMcpAccess(null, undefined, false, details.oneClickAccess);

  expect(access).toBe("full-access");
  // A read-only browser session cannot grant full access without a code.
  expect(resolveMcpAccess(null, undefined, false, ["read-only"])).toBe("read-only");
  // A typed code starts at Full access, and an expired one must fail rather than fall back to this session.
  expect(
    resolveApprovalDecision({
      code: " 7K2P9QXR4MZT ",
      access: resolveMcpAccess(null, undefined, true, details.oneClickAccess),
      details,
    }),
  ).toEqual({ _tag: "pairing-code", access: "full-access", code: "7K2P9QXR4MZT" });
  expect(resolveApprovalDecision({ code: "auto-q8rz3nwd5ktc", access, details })).toEqual({
    _tag: "pairing-code",
    access: "auto",
    code: "auto-q8rz3nwd5ktc",
  });
  expect(resolveApprovalDecision({ code: "", access, details })).toEqual({
    _tag: "browser-session",
    access: "full-access",
    csrfToken: "csrf",
  });
  expect(resolveApprovalDecision({ code: "", access, details: signedOut })).toBeNull();
});

it("follows only https or loopback http redirects to an agent", () => {
  expect(agentRedirectUrl("https://www.cursor.com/cb?code=x")).toBe(
    "https://www.cursor.com/cb?code=x",
  );
  expect(agentRedirectUrl("http://localhost:51234/callback?code=x")).toBe(
    "http://localhost:51234/callback?code=x",
  );
  for (const url of [
    "javascript:alert(document.domain)",
    "data:text/html,hi",
    "http://evil.example/cb",
    "not a url",
  ]) {
    expect(agentRedirectUrl(url), url).toBeNull();
  }
});
