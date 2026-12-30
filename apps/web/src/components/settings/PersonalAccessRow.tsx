import { ConnectionOnboarding } from "@novnski/client-runtime/connection";
import {
  AuthAccessWriteScope,
  AuthStandardClientScopes,
  type AuthPairingCredentialResult,
} from "@novnski/contracts/auth";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type {
  DesktopBridge,
  PersonalAccessCommand,
  PersonalAccessStage,
  PersonalAccessState,
} from "@novnski/contracts/ipc";
import {
  CheckIcon,
  CircleAlertIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  QrCodeIcon,
} from "@novnski/icons";
import * as DateTime from "effect/DateTime";
import { T, useGT, Var } from "gt-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBroadcastModeEnabled } from "../../hooks/useBroadcastMode";
import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import { useNowSecond } from "../../hooks/useNowSecond";
import { ensureLocalApi } from "../../localApi";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { QRCodeSvg } from "../ui/qr-code";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Spinner } from "../ui/spinner";
import { SettingsRow } from "./settingsLayout";
import { authEnvironment } from "~/state/auth";
import { readEnvironmentScope } from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";

const CF_DASHBOARD_URL = "https://dash.cloudflare.com/";
const CF_SIGNUP_URL = "https://dash.cloudflare.com/sign-up";
const CF_CLI_DOCS_URL = "https://developers.cloudflare.com/cf/get-started/";
const CF_INSTALL_COMMAND = "brew install cloudflare-cli";

type StepMarkerStatus = "done" | "active" | "loading" | "pending";

function StepBadge({ step, status }: { step: number; status: StepMarkerStatus }) {
  if (status === "loading") {
    return (
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/40"
      >
        <Spinner size="sm" />
      </span>
    );
  }
  if (status === "done") {
    return (
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-full bg-success/15 text-success ring-1 ring-success/30"
      >
        <CheckIcon className="size-3.5" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium ring-1",
        status === "active"
          ? "bg-primary text-primary-foreground ring-primary"
          : "bg-muted/50 text-muted-foreground ring-border/70",
      )}
    >
      {step}
    </span>
  );
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = remainingMs <= 0 ? 0 : Math.max(1, Math.floor(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function openExternalUrl(url: string) {
  void ensureLocalApi().shell.openExternal(url);
}

function PairingPanel({
  link,
  hostname,
  environmentId,
  busy,
  onNewCode,
  onHide,
}: {
  link: AuthPairingCredentialResult;
  hostname: string;
  environmentId: EnvironmentId;
  busy: boolean;
  onNewCode: () => void;
  onHide: () => void;
}) {
  const gt = useGT();
  const now = useNowSecond();
  const remainingMs = DateTime.toEpochMillis(link.expiresAt) - now;
  const expired = remainingMs <= 0;
  const countdown = formatCountdown(remainingMs);
  return (
    <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {expired ? (
          <div className="grid size-48 shrink-0 place-items-center rounded-xl border border-dashed border-border bg-muted/30 text-xs font-medium text-muted-foreground">
            <T>Code expired</T>
          </div>
        ) : (
          <div className="w-fit shrink-0 rounded-xl bg-white p-2 shadow-xs">
            <QRCodeSvg
              size={176}
              marginSize={2}
              title={gt`Pairing link`}
              value={ConnectionOnboarding.personalPairingUrl(
                "https://" + hostname,
                environmentId,
                link.credential,
              )}
            />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <h4 className="text-sm font-medium text-foreground">
              <T>Pair your phone</T>
            </h4>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
              <li>
                <T>
                  Open Acvila on your phone and tap Add environment (or Add route if this Mac is
                  already saved).
                </T>
              </li>
              <li>
                <T>Scan this QR code. It grants full access and works once.</T>
              </li>
            </ol>
          </div>
          <p className={cn("text-xs", expired ? "text-destructive" : "text-muted-foreground")}>
            {expired ? (
              <T>This pairing code has expired.</T>
            ) : (
              <T>
                Expires in <Var>{countdown}</Var>
              </T>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={onNewCode}>
              <T>New code</T>
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={onHide}>
              <T>Hide</T>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const STAGE_ORDER: Readonly<Record<PersonalAccessStage, number>> = {
  provisioning: 0,
  "downloading-connector": 1,
  "verifying-connector": 1,
  "installing-connector": 1,
  connecting: 2,
  "checking-public-address": 3,
};

function TunnelProgressSteps({
  stage,
  phase,
  hostname,
}: {
  stage: PersonalAccessStage;
  phase: "starting" | "unreachable";
  hostname?: string;
}) {
  const gt = useGT();
  const activeIndex = STAGE_ORDER[stage];
  const connectorDetail =
    stage === "downloading-connector"
      ? gt`Downloading cloudflared…`
      : stage === "verifying-connector"
        ? gt`Verifying download checksum…`
        : stage === "installing-connector"
          ? gt`Installing cloudflared…`
          : undefined;
  const checkDetail =
    phase === "unreachable"
      ? gt`Waiting for DNS propagation and tunnel routing. New DNS records can take a few minutes.`
      : hostname
        ? gt`Checking ${{ hostname }}…`
        : undefined;
  const steps: ReadonlyArray<{
    readonly title: string;
    readonly detail?: string;
    readonly status: StepMarkerStatus;
  }> = [
    {
      title: gt`Create Cloudflare tunnel and DNS record`,
      status: activeIndex === 0 ? "loading" : "done",
    },
    {
      title: gt`Install tunnel connector (cloudflared)`,
      ...(connectorDetail ? { detail: connectorDetail } : {}),
      status: activeIndex < 1 ? "pending" : activeIndex === 1 ? "loading" : "done",
    },
    {
      title: gt`Connect tunnel to Cloudflare`,
      status: activeIndex < 2 ? "pending" : activeIndex === 2 ? "loading" : "done",
    },
    {
      title: gt`Verify public HTTPS address`,
      ...(activeIndex === 3 && checkDetail ? { detail: checkDetail } : {}),
      status: activeIndex < 3 ? "pending" : "loading",
    },
  ];
  return (
    <ol className="space-y-3" aria-label={gt`Connection progress`}>
      {steps.map((item, index) => (
        <li key={item.title} className="flex items-start gap-3">
          <StepBadge step={index + 1} status={item.status} />
          <div className="min-w-0 pt-0.5">
            <p
              className={cn(
                "text-sm",
                item.status === "pending" ? "text-muted-foreground" : "font-medium text-foreground",
              )}
            >
              {item.title}
            </p>
            {item.detail ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

type LocalAction = PersonalAccessCommand | { action: "pair" } | { action: "hide-pair" };

export function PersonalAccessRow({
  command,
  environmentId,
  managed,
  links,
}: {
  command: NonNullable<DesktopBridge["personalAccess"]>;
  environmentId: EnvironmentId;
  managed?: string | undefined;
  links: ReadonlyArray<{ id: string }>;
}) {
  const gt = useGT();
  const broadcast = useBroadcastModeEnabled();
  const [state, setState] = useState<PersonalAccessState>();
  const [pickedZone, setPickedZone] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [link, setLink] = useState<AuthPairingCredentialResult>();
  const [waitingToPair, setWaitingToPair] = useState(false);
  const generation = useRef(0);
  const preflightRequested = useRef(false);
  const issue = useAtomCommand(authEnvironment.createPairingCredential, { reportFailure: false });
  const revoke = useAtomCommand(authEnvironment.revokePairingLink, { reportFailure: false });
  const { isCopied: urlCopied, copyToClipboard: copyUrl } = useCopyToClipboard();
  const { isCopied: codeCopied, copyToClipboard: copyCode } = useCopyToClipboard();
  const { isCopied: commandCopied, copyToClipboard: copyCommand } = useCopyToClipboard();
  const loadFailed = gt`Could not load remote access status.`;

  const pair = async (expectedGeneration?: number) => {
    if (
      broadcast ||
      !readEnvironmentScope(environmentId, AuthAccessWriteScope) ||
      !AuthStandardClientScopes.every((scope) => readEnvironmentScope(environmentId, scope))
    )
      return;
    const result = await issue({ environmentId, input: { scopes: [...AuthStandardClientScopes] } });
    if (expectedGeneration !== undefined && expectedGeneration !== generation.current) {
      if (result._tag === "Success") {
        void revoke({ environmentId, input: { id: result.value.id } });
      }
      return;
    }
    if (result._tag === "Success") setLink(result.value);
    else setError(gt`Failed to create pairing URL.`);
  };

  const onStatus = useEffectEvent(async (result: PersonalAccessState, current: number) => {
    setState(result);
    if (result.phase === "off" || result.phase === "error") {
      setWaitingToPair(false);
      return;
    }
    if (result.phase === "online" && waitingToPair) {
      setWaitingToPair(false);
      await pair(current);
    }
  });

  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- The desktop owns the tunnel, CLI setup, and public probe across settings visits.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const current = ++generation.current;
    const pollDelayFor = (result: PersonalAccessState): number | null => {
      if (result.setup?.cli === "installing" || result.setup?.auth === "signing-in") return 1500;
      if (result.phase === "starting" || result.phase === "unreachable") return 1500;
      if (result.phase === "online") return 15000;
      return null;
    };
    const refresh = async () => {
      try {
        let result = await command({ action: "status" });
        if (current !== generation.current) return;
        if (
          !preflightRequested.current &&
          result.phase === "off" &&
          !result.hostname &&
          !result.setup
        ) {
          preflightRequested.current = true;
          setState(result);
          setCheckingSetup(true);
          result = await command({ action: "preflight" });
          if (current !== generation.current) return;
          setCheckingSetup(false);
        }
        await onStatus(result, current);
        if (current !== generation.current) return;
        const delay = pollDelayFor(result);
        if (delay !== null) timer = setTimeout(() => void refresh(), delay);
      } catch {
        if (current === generation.current) {
          setCheckingSetup(false);
          setError(loadFailed);
        }
      }
    };
    if (!busy) void refresh();
    return () => {
      generation.current++;
      clearTimeout(timer);
    };
  }, [busy, command, loadFailed]);

  const perform = async (input: LocalAction) => {
    if (input.action === "disable" || input.action === "remove") {
      setWaitingToPair(false);
    }
    if (
      link &&
      (input.action === "disable" ||
        input.action === "remove" ||
        input.action === "pair" ||
        input.action === "hide-pair")
    ) {
      const result = await revoke({ environmentId, input: { id: link.id } });
      if (result._tag === "Failure") {
        setError(gt`Failed to revoke pairing link.`);
        if (input.action === "pair" || input.action === "hide-pair") return;
      }
      setLink(undefined);
    }
    if (input.action === "hide-pair") return;
    if (input.action === "pair") return await pair();
    const next = await command(input);
    setState(next);
    if (next.error) {
      setWaitingToPair(false);
      setError(next.error);
      return;
    }
    if (input.action === "remove") {
      const checked = await command({ action: "preflight" });
      setState(checked);
      return;
    }
    if (input.action === "enable") {
      if (next.phase === "online") {
        setWaitingToPair(false);
        await pair();
      } else {
        setWaitingToPair(true);
      }
    }
  };

  const act = async (input: LocalAction) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setConfirm(false);
    await perform(input).catch(() => setError(loadFailed));
    setBusy(false);
  };

  const active = state !== undefined && state.phase !== "off";
  const hostname = state?.hostname;
  const availableZones = state?.zones ?? [];
  const selectedZone =
    pickedZone && availableZones.includes(pickedZone) ? pickedZone : (availableZones[0] ?? "");
  const savedDomain = hostname ? hostname.slice(hostname.indexOf(".") + 1) : selectedZone;
  const visibleLink = link && links.some((item) => item.id === link.id) ? link : undefined;
  const setup = state?.setup;
  const displayError = error ?? state?.error;
  const enable = () => void act({ action: "enable", zone: savedDomain, environmentId });
  const refreshSetup = () => void act({ action: "preflight" });

  if (managed && !active) {
    return (
      <SettingsRow
        title={gt`Cloudflare Tunnel`}
        description={gt`Remote access over your own Cloudflare domain.`}
        managed={managed}
        control={
          <Button size="sm" disabled>
            <T>Set up</T>
          </Button>
        }
      />
    );
  }

  if (!state || (state.phase === "off" && !hostname && (!setup || checkingSetup))) {
    if (displayError) {
      return (
        <div className="flex items-center justify-between gap-3 px-3 py-3.5 sm:px-4">
          <p role="alert" className="text-xs text-destructive">
            {displayError}
          </p>
          <Button size="sm" variant="outline" disabled={busy} onClick={refreshSetup}>
            <T>Try again</T>
          </Button>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2.5 px-3 py-4 text-xs text-muted-foreground sm:px-4">
        <Spinner size="sm" tone="muted" aria-hidden />
        <span>
          <T>Checking Cloudflare CLI and account status…</T>
        </span>
      </div>
    );
  }

  if (state.phase === "online" && hostname) {
    const publicUrl = `https://${hostname}`;
    return (
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 px-3 py-3.5 sm:px-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                <span aria-hidden className="inline-block size-2 rounded-full bg-success" />
                <T>Online</T>
              </span>
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              <bdi className="font-mono text-xs text-muted-foreground wrap-anywhere">
                {hostname}
              </bdi>
              <Button
                size="icon-xs"
                variant="ghost-muted"
                aria-label={urlCopied ? gt`Copied address` : gt`Copy public address`}
                onClick={() => copyUrl(publicUrl)}
              >
                {urlCopied ? (
                  <CheckIcon className="size-3 text-success" />
                ) : (
                  <CopyIcon className="size-3" />
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              <T>Keep Acvila open and your Mac plugged in while using remote access.</T>
            </p>
            {displayError ? <p className="text-xs text-destructive">{displayError}</p> : null}
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void act({ action: "disable" })}
          >
            <T>Disable</T>
          </Button>
        </div>

        {!broadcast ? (
          <div className="border-t border-border/50 px-3 py-3.5 sm:px-4">
            {visibleLink ? (
              <PairingPanel
                link={visibleLink}
                hostname={hostname}
                environmentId={environmentId}
                busy={busy}
                onNewCode={() => void act({ action: "pair" })}
                onHide={() => void act({ action: "hide-pair" })}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    <T>Pair a phone</T>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <T>Create a one-time QR code that expires in five minutes.</T>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void act({ action: "pair" })}
                >
                  <QrCodeIcon aria-hidden className="size-3.5" />
                  <T>Pair phone</T>
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  if (state.phase === "starting" || state.phase === "unreachable") {
    const stage = state.stage ?? (hostname ? "connecting" : "provisioning");
    return (
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 px-3 py-3.5 sm:px-4">
          <div className="min-w-0 flex-1 space-y-1">
            <h4 className="text-sm font-medium text-foreground">
              {stage === "provisioning" ? (
                <T>Setting up remote access</T>
              ) : (
                <T>Starting remote access</T>
              )}
            </h4>
            <p className="text-xs text-muted-foreground wrap-anywhere">
              {hostname ? (
                <bdi className="font-mono">{hostname}</bdi>
              ) : (
                <T>Creating your Cloudflare tunnel and DNS record…</T>
              )}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void act({ action: "disable" })}
          >
            <T>Disable</T>
          </Button>
        </div>

        <div className="border-t border-border/50 px-3 py-3.5 sm:px-4">
          <TunnelProgressSteps
            stage={stage}
            phase={state.phase}
            {...(hostname ? { hostname } : {})}
          />
          {waitingToPair && !broadcast ? (
            <p className="mt-3 text-xs text-muted-foreground">
              <T>The pairing code will appear here automatically once the address is online.</T>
            </p>
          ) : null}
          {displayError ? <p className="mt-2 text-xs text-destructive">{displayError}</p> : null}
        </div>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="space-y-3 px-3 py-3.5 sm:px-4">
        <div className="flex items-start gap-2.5">
          <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium text-foreground">
              <T>Remote access couldn't start</T>
            </p>
            <p className="text-xs text-destructive">
              {displayError ??
                gt`Check your Cloudflare login, domain permissions, and internet connection.`}
            </p>
            {hostname ? (
              <p className="font-mono text-xs text-muted-foreground wrap-anywhere">
                <bdi>{hostname}</bdi>
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hostname ? (
            <>
              <Button size="sm" disabled={busy} onClick={enable}>
                <T>Try again</T>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void act({ action: "disable" })}
              >
                <T>Disable</T>
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" disabled={busy} onClick={refreshSetup}>
              <T>Back to setup</T>
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (hostname) {
    return (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-3.5 sm:px-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-foreground">
                <T>Off</T>
              </span>
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              <bdi className="font-mono text-xs text-muted-foreground wrap-anywhere">
                {hostname}
              </bdi>
            </div>
            <p className="text-xs text-muted-foreground">
              <T>
                Enable to reconnect paired phones, or remove this tunnel to choose a different
                domain.
              </T>
            </p>
            {displayError ? <p className="text-xs text-destructive">{displayError}</p> : null}
          </div>
          <Button size="sm" disabled={busy} onClick={enable}>
            <T>Enable</T>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/50 px-3 py-2.5 text-xs sm:px-4">
          {confirm ? (
            <>
              <span className="text-muted-foreground">
                <T>Delete this tunnel and its DNS record? Paired phones will need a new code.</T>
              </span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
                <T>Cancel</T>
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => void act({ action: "remove" })}
              >
                <T>Remove tunnel</T>
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>
              <T>Remove tunnel</T>
            </Button>
          )}
        </div>
      </div>
    );
  }

  const cliReady = setup?.cli === "installed";
  const cliInstalling = setup?.cli === "installing";
  const authReady = cliReady && setup?.auth === "signed-in";
  const authSigningIn = cliReady && setup?.auth === "signing-in";
  const pendingZones = setup?.pendingZones ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-3 py-2.5 sm:px-4">
        <p className="text-xs leading-relaxed text-muted-foreground">
          <T>
            Requires a Cloudflare account, an active domain on Cloudflare, and the Cloudflare CLI (
            <code>cf</code>).
          </T>
        </p>
        <Button
          size="xs"
          variant="ghost-muted"
          disabled={busy || cliInstalling || authSigningIn}
          onClick={refreshSetup}
        >
          <T>Refresh</T>
        </Button>
      </div>

      <ol className="divide-y divide-border/50" aria-label={gt`Remote access setup steps`}>
        <li className="px-3 py-3.5 sm:px-4">
          <div className={cn("flex gap-3", cliReady ? "items-center" : "items-start")}>
            <StepBadge step={1} status={cliReady ? "done" : cliInstalling ? "loading" : "active"} />
            <div className={cn("min-w-0 flex-1", !cliReady && "pt-0.5")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {cliReady ? (
                      <T>Cloudflare CLI</T>
                    ) : cliInstalling ? (
                      <T>Installing Cloudflare CLI…</T>
                    ) : (
                      <T>
                        Install the Cloudflare CLI (<code>cf</code>)
                      </T>
                    )}
                  </span>
                  {cliReady && setup?.cliVersion ? (
                    <span className="font-mono text-xs text-muted-foreground">
                      v{setup.cliVersion}
                    </span>
                  ) : null}
                </div>
                {cliReady ? (
                  <span className="text-xs text-muted-foreground">
                    <T>Installed</T>
                  </span>
                ) : null}
              </div>

              {cliInstalling ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  <T>
                    Installing the Cloudflare CLI so Acvila can create your tunnel and DNS record.
                  </T>
                </p>
              ) : !cliReady ? (
                <div className="mt-1.5 space-y-2.5">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    <T>
                      Acvila uses the Cloudflare CLI to create a private tunnel and DNS record on
                      your domain.
                    </T>
                  </p>
                  {setup?.canInstallCli ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void act({ action: "install-cli" })}
                      >
                        <DownloadIcon aria-hidden className="size-3.5" />
                        <T>Install Cloudflare CLI</T>
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={refreshSetup}>
                        <T>Check again</T>
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-1.5">
                        <code className="font-mono text-xs text-foreground">
                          {CF_INSTALL_COMMAND}
                        </code>
                        <Button
                          size="icon-xs"
                          variant="ghost-muted"
                          aria-label={commandCopied ? gt`Copied command` : gt`Copy install command`}
                          onClick={() => copyCommand(CF_INSTALL_COMMAND)}
                        >
                          {commandCopied ? (
                            <CheckIcon className="size-3 text-success" />
                          ) : (
                            <CopyIcon className="size-3" />
                          )}
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openExternalUrl(CF_CLI_DOCS_URL)}
                        >
                          <T>Install guide</T>
                          <ExternalLinkIcon aria-hidden className="size-3" />
                        </Button>
                        <Button size="sm" disabled={busy} onClick={refreshSetup}>
                          <T>Check again</T>
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </li>

        <li className="px-3 py-3.5 sm:px-4">
          <div
            className={cn("flex gap-3", !cliReady || authReady ? "items-center" : "items-start")}
          >
            <StepBadge
              step={2}
              status={
                authReady ? "done" : authSigningIn ? "loading" : cliReady ? "active" : "pending"
              }
            />
            <div className={cn("min-w-0 flex-1", cliReady && !authReady && "pt-0.5")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span
                    className={cn(
                      "text-sm",
                      cliReady ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {authReady ? (
                      <T>Cloudflare account</T>
                    ) : authSigningIn ? (
                      <T>Waiting for Cloudflare sign-in…</T>
                    ) : (
                      <T>Sign in to Cloudflare</T>
                    )}
                  </span>
                  {authReady && setup?.accountEmail ? (
                    <span className="text-xs text-muted-foreground wrap-anywhere">
                      <bdi>{setup.accountEmail}</bdi>
                    </span>
                  ) : null}
                </div>
                {authReady ? (
                  <Button
                    size="xs"
                    variant="ghost-muted"
                    disabled={busy}
                    onClick={() => void act({ action: "login" })}
                  >
                    <T>Switch account</T>
                  </Button>
                ) : null}
              </div>

              {authSigningIn ? (
                <div className="mt-1.5 space-y-2.5">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    <T>
                      Approve the sign-in request in your browser to connect your Cloudflare
                      account.
                    </T>
                  </p>
                  {setup?.loginCode ? (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-1.5">
                      <span className="text-xs text-muted-foreground">
                        <T>Verification code</T>
                      </span>
                      <code className="font-mono text-xs font-medium tracking-wider text-foreground">
                        {setup.loginCode}
                      </code>
                      <Button
                        size="icon-xs"
                        variant="ghost-muted"
                        aria-label={codeCopied ? gt`Copied code` : gt`Copy verification code`}
                        onClick={() => copyCode(setup.loginCode!)}
                      >
                        {codeCopied ? (
                          <CheckIcon className="size-3 text-success" />
                        ) : (
                          <CopyIcon className="size-3" />
                        )}
                      </Button>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    {setup?.loginUrl ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openExternalUrl(setup.loginUrl!)}
                      >
                        <T>Open sign-in page</T>
                        <ExternalLinkIcon aria-hidden className="size-3" />
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void act({ action: "cancel-login" })}
                    >
                      <T>Cancel</T>
                    </Button>
                  </div>
                </div>
              ) : cliReady && !authReady ? (
                <div className="mt-1.5 space-y-2.5">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    <T>
                      Sign in with the Cloudflare account that manages your domain. Don't have an
                      account yet? Create a free one first.
                    </T>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" disabled={busy} onClick={() => void act({ action: "login" })}>
                      <T>Sign in with Cloudflare</T>
                    </Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={refreshSetup}>
                      <T>Check again</T>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openExternalUrl(CF_SIGNUP_URL)}
                    >
                      <T>Create account</T>
                      <ExternalLinkIcon aria-hidden className="size-3" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </li>

        <li className="px-3 py-3.5 sm:px-4">
          <div className={cn("flex gap-3", authReady ? "items-start" : "items-center")}>
            <StepBadge step={3} status={authReady ? "active" : "pending"} />
            <div className={cn("min-w-0 flex-1", authReady && "pt-0.5")}>
              <span
                className={cn(
                  "text-sm",
                  authReady ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {authReady && availableZones.length === 0 ? (
                  <T>Add a domain to Cloudflare</T>
                ) : (
                  <T>Choose a Cloudflare domain</T>
                )}
              </span>

              {authReady ? (
                availableZones.length > 0 ? (
                  <div className="mt-1.5 space-y-2.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      <T>
                        Acvila creates a private tunnel and subdomain under this domain. Cloudflare
                        can read traffic passing through it.
                      </T>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={selectedZone}
                        onValueChange={(value) => {
                          if (typeof value === "string") setPickedZone(value);
                        }}
                      >
                        <SelectTrigger size="sm" className="w-full sm:w-56" aria-label={gt`Domain`}>
                          <SelectValue>{selectedZone}</SelectValue>
                        </SelectTrigger>
                        <SelectPopup>
                          {availableZones.map((item) => (
                            <SelectItem key={item} value={item}>
                              {item}
                            </SelectItem>
                          ))}
                        </SelectPopup>
                      </Select>
                      <Button size="sm" disabled={busy || !selectedZone} onClick={enable}>
                        <T>Enable remote access</T>
                      </Button>
                    </div>
                    {pendingZones.length > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        <T>
                          Waiting for Cloudflare activation: <Var>{pendingZones.join(", ")}</Var>
                        </T>
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-2.5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {pendingZones.length > 0 ? (
                        <T>
                          <Var>{pendingZones.join(", ")}</Var> is still initializing on Cloudflare.
                          Once it becomes active, refresh to continue.
                        </T>
                      ) : (
                        <T>
                          No active domains were found in this Cloudflare account. Purchase or add a
                          domain in Cloudflare, wait for it to become active, then refresh.
                        </T>
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openExternalUrl(CF_DASHBOARD_URL)}
                      >
                        <T>Open Cloudflare dashboard</T>
                        <ExternalLinkIcon aria-hidden className="size-3" />
                      </Button>
                      <Button size="sm" disabled={busy} onClick={refreshSetup}>
                        <T>Refresh domains</T>
                      </Button>
                    </div>
                  </div>
                )
              ) : null}
            </div>
          </div>
        </li>
      </ol>

      {displayError ? (
        <div
          role="alert"
          className="border-t border-border/50 px-3 py-2.5 text-xs text-destructive sm:px-4"
        >
          {displayError}
        </div>
      ) : null}
    </div>
  );
}
