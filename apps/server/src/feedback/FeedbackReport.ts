import { AgentFeedbackKind, AgentFeedbackTrace } from "@novnski/contracts/agentFeedback";
import { resolveAcvilaMcpToolId } from "@novnski/shared/acvilaMcpToolPresentation";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";

// Code points, as the scrubber caps them, so a valid input stays a valid report after redaction.
const FeedbackText = Schema.String.check(Schema.isMaxCodePoints(300));

/** Turns the outline of a requested report covers at least. */
export const FEEDBACK_TRACE_TURNS = 5;

const reportFields = {
  kind: AgentFeedbackKind,
  subject: Schema.String.annotate({
    description: "Acvila tool name, `acvila` command, or `general`.",
  }),
  expected: FeedbackText,
  actual: FeedbackText,
  workaround: FeedbackText.annotate({ description: "What you did instead, or empty." }),
  // Annotate before the default: an annotation after it never reaches the JSON schema.
  userRequested: Schema.Boolean.annotate({ description: "The user asked for this report." }).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false)),
  ),
};

export const FeedbackInput = Schema.Struct({
  ...reportFields,
  turns: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: "How many recent turns, counting this one, the problem spans.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
});

export const FeedbackTrace = AgentFeedbackTrace;
export type FeedbackTrace = AgentFeedbackTrace;

const storedFields = {
  id: Schema.String,
  threadId: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  source: Schema.Literals(["mcp", "cli"]),
  sent: Schema.Boolean,
};

export const FeedbackReport = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace),
});

export const automaticFeedbackNote = (sent: boolean) =>
  sent
    ? "Queued metadata for delivery, including kind and subject. The report text (expected, actual, workaround), threadId, id and createdAt stayed local. No conversation was sent."
    : "Saved locally. Nothing was sent.";

/** The local report and delivery status for automatic feedback. */
export const FeedbackSubmitResult = Schema.Struct({
  ...reportFields,
  ...storedFields,
  note: Schema.optionalKey(Schema.String),
  trace: Schema.NullOr(FeedbackTrace.mapFields(Struct.omit(["entries"]))),
});

export const FEEDBACK_AWAITING_APPROVAL_NOTE =
  "The user sees this report in a card and chooses there whether to send it and whether to include the conversation. Nothing is sent until they do, and you will not learn their choice. Do not wait for it or send it another way. Call again only if the user asks to change it; that shows a new card.";

/** What `acvila_feedback` answers for a requested report: shown to the user, not yet sent. */
export const FeedbackAwaitingApproval = Schema.Struct({
  status: Schema.Literal("awaiting_approval"),
  note: Schema.String,
});
export type FeedbackAwaitingApproval = typeof FeedbackAwaitingApproval.Type;

export const FEEDBACK_OFF_MESSAGE =
  "Agent feedback is off. Turn it on in Acvila under Settings > Maintenance, then try again.";

export class FeedbackOffError extends Schema.TaggedError<FeedbackOffError>()(
  "FeedbackOffError",
  {},
) {
  override get message() {
    return FEEDBACK_OFF_MESSAGE;
  }
}

export type FeedbackSource = "mcp" | "cli";

// Requested reports count when their card is shown, unprompted ones when stored.
export const MAX_REPORTS_PER_TURN = 3;
// Reports from no turn, such as `acvila feedback`, have no turn to count in.
export const MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR = 10;

// One machine sends a problem (a subject and the failed call it follows) once in this long, so a
// day's reports of a problem count machines. Repeats are kept here and not sent.
export const REPEAT_REPORT_WINDOW_HOURS = 24;

export class FeedbackLimitError extends Schema.TaggedError<FeedbackLimitError>()(
  "FeedbackLimitError",
  { scope: Schema.Literals(["turn", "hour", "cards"]) },
) {
  override get message() {
    switch (this.scope) {
      case "turn":
        return `This turn already sent ${MAX_REPORTS_PER_TURN} agent feedback reports; nothing was sent.`;
      case "cards":
        return `This turn already showed the user ${MAX_REPORTS_PER_TURN} agent feedback reports to approve; nothing was shown.`;
      case "hour":
        return `This machine already sent ${MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR} agent feedback reports outside a turn in the last hour; nothing was sent.`;
    }
  }
}

export class FeedbackNotRequestedError extends Schema.TaggedError<FeedbackNotRequestedError>()(
  "FeedbackNotRequestedError",
  { source: Schema.Literals(["mcp", "cli"]) },
) {
  override get message() {
    return this.source === "cli"
      ? "Agent feedback is set to When I ask: ask your agent in a thread to send it, so you can approve what is sent."
      : "Agent feedback is set to When I ask: send a report only when the user asks for one.";
  }
}

export class FeedbackStorageError extends Schema.TaggedError<FeedbackStorageError>()(
  "FeedbackStorageError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "Could not save agent feedback.";
  }
}

/** The MCP client label `acvila feedback` signs in with, so its reports count as `cli`. */
export const FEEDBACK_CLI_CLIENT_LABEL = "acvila feedback cli";

/** Listed `acvila` command paths a report may name. */
const ACVILA_CLI_COMMANDS: ReadonlyArray<string> = [
  "acvila",
  "acvila help",
  "acvila serve",
  "acvila app",
  "acvila pair",
  "acvila auth",
  "acvila auth connect-device",
  "acvila auth connect-device approve",
  "acvila auth connect-device list",
  "acvila auth connect-device revoke",
  "acvila auth pairing",
  "acvila auth pairing create",
  "acvila auth pairing list",
  "acvila auth pairing revoke",
  "acvila auth session",
  "acvila auth session issue",
  "acvila auth session list",
  "acvila auth session revoke",
  "acvila environment",
  "acvila environment name",
  "acvila environment link",
  "acvila environment list",
  "acvila environment unlink",
  "acvila mcp",
  "acvila mcp url",
  "acvila browser",
  "acvila browser open",
  "acvila browser setup",
  "acvila project",
  "acvila project add",
  "acvila project remove",
  "acvila project rename",
  "acvila thread",
  "acvila thread list",
  "acvila thread start",
  "acvila thread send",
  "acvila thread show",
  "acvila thread configure",
  "acvila thread settle",
  "acvila thread unsettle",
  "acvila usage",
  "acvila usage limits",
  "acvila usage tokens",
  "acvila usage cost",
  "acvila feedback",
  "acvila feedback list",
  "acvila workflow",
  "acvila workflow start",
  "acvila workflow list",
  "acvila workflow show",
  "acvila workflow resume",
  "acvila workflow cancel",
  "acvila workflow signal",
  "acvila workflow withdraw",
  "acvila workflow questions",
  "acvila workflow hooks",
  "acvila workflow store",
  "acvila workflow store list",
  "acvila workflow store set",
  "acvila workflow store delete",
  "acvila up",
  "acvila status",
  "acvila service",
  "acvila service install",
  "acvila service restart",
  "acvila service uninstall",
  "acvila service status",
  "acvila service protect",
  "acvila update",
  "acvila install",
  "acvila uninstall",
  "acvila theme",
  "acvila theme set",
  "acvila theme clear",
  "acvila theme show",
  "acvila trace",
  "acvila trace summary",
  "acvila doctor",
  "acvila policy",
  "acvila policy show",
  "acvila policy check",
  "acvila policy templates",
  "acvila policy settings",
  "acvila policy sign",
  "acvila triage",
  "acvila connect",
  "acvila connect link",
  "acvila connect login",
  "acvila connect logout",
  "acvila connect publish",
  "acvila connect request",
  "acvila connect request status",
  "acvila connect request cancel",
  "acvila connect status",
  "acvila connect unlink",
];

export type FeedbackInput = typeof FeedbackInput.Type;
export type FeedbackReport = typeof FeedbackReport.Type;

// The shared resolver knows the presented tools; the prefix covers the rest, such as these.
// Codex also registers `acvila-direct` for Acvila tools it keeps out of Code Mode.
const ACVILA_PREFIX = /^(?:mcp[-_]{1,2})?acvila(?:[-_]direct)?(?:_{1,2}|[.:/])/iu;

/** The bare name of a registered Acvila tool however a provider prefixed it, else undefined. */
export const resolveAcvilaToolName = (name: string, toolNames: ReadonlyArray<string>) => {
  const tool = resolveAcvilaMcpToolId(name) ?? name.replace(ACVILA_PREFIX, "");
  if (toolNames.includes(tool)) return tool;
  // OpenCode 2 prefixes tools with `acvila-<thread>_`, underscores and all: the longest name wins.
  if (!/^acvila-/iu.test(name)) return undefined;
  return toolNames
    .filter((candidate) => name.endsWith(`_${candidate}`))
    .toSorted((a, b) => b.length - a.length)[0];
};

/**
 * The stored subject: an Acvila tool, an `acvila` command, or `general` for anything else. An agent names
 * what it had trouble with, such as a bundled CLI; refusing that loses the report, and storing it
 * would send its free text.
 */
export const resolveFeedbackSubject = (value: string, toolNames: ReadonlyArray<string>) => {
  const subject = value.trim();
  if (ACVILA_CLI_COMMANDS.includes(subject)) return subject;
  return resolveAcvilaToolName(subject, toolNames) ?? "general";
};
