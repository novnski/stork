import {
  type AuthMcpApprovalDecision,
  type AuthMcpApprovalDetails,
  type AuthMcpClientAccess,
  parseMcpApprovalCode,
} from "@novnski/contracts/auth";
import { isRuntimeModeAbove } from "@novnski/contracts/providerPolicy";
import { isLoopbackHost } from "@novnski/shared/preview";

/**
 * The picker's access, lowered to a managed ceiling: the user's choice, else Full access (or the
 * broadest level the browser session can grant when approving without a code).
 */
export function resolveMcpAccess(
  requested: AuthMcpClientAccess | null,
  ceiling: AuthMcpApprovalDetails["runtimeModeCeiling"],
  hasCode: boolean,
  oneClickAccess?: AuthMcpApprovalDetails["oneClickAccess"],
): AuthMcpClientAccess {
  const clamp = (access: AuthMcpClientAccess): AuthMcpClientAccess =>
    access !== "read-only" &&
    ceiling !== undefined &&
    isRuntimeModeAbove(access, ceiling.maxRuntimeMode)
      ? ceiling.maxRuntimeMode
      : access;
  if (requested !== null) return clamp(requested);
  const target = clamp("full-access");
  if (hasCode || oneClickAccess === undefined || oneClickAccess.includes(target)) {
    return target;
  }
  for (let index = oneClickAccess.length - 1; index >= 0; index -= 1) {
    const candidate = oneClickAccess[index]!;
    if (
      candidate === "read-only" ||
      ceiling === undefined ||
      !isRuntimeModeAbove(candidate, ceiling.maxRuntimeMode)
    ) {
      return candidate;
    }
  }
  return target;
}

/**
 * What Approve sends. A typed code is always checked as a code, even when the browser's
 * session could approve, and a level-bound code sends its own level. Null: nothing to send.
 */
export function resolveApprovalDecision(input: {
  readonly code: string;
  readonly access: AuthMcpClientAccess;
  readonly details: AuthMcpApprovalDetails;
}): Exclude<AuthMcpApprovalDecision, { readonly _tag: "deny" }> | null {
  const code = input.code.trim();
  if (code.length > 0) {
    return {
      _tag: "pairing-code",
      access: parseMcpApprovalCode(code)?.access ?? input.access,
      code,
    };
  }
  const { csrfToken, oneClickAccess } = input.details;
  return csrfToken !== undefined && (oneClickAccess ?? []).includes(input.access)
    ? { _tag: "browser-session", access: input.access, csrfToken }
    : null;
}

/**
 * The address to send the window to after a decision, or null. Only https, or http on this
 * computer, can carry a sign-in to an agent; anything else, such as `javascript:`, is refused.
 */
export function agentRedirectUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return parsed.protocol === "https:" ||
    (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname))
    ? parsed.toString()
    : null;
}
