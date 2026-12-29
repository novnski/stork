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
  PersonalAccessState,
} from "@novnski/contracts/ipc";
import * as DateTime from "effect/DateTime";
import { T, useGT } from "gt-react";
import { useEffect, useRef, useState } from "react";
import { useBroadcastModeEnabled } from "../../hooks/useBroadcastMode";
import { useNowSecond } from "../../hooks/useNowSecond";
import { Button } from "../ui/button";
import { QRCodeSvg } from "../ui/qr-code";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingsRow } from "./settingsLayout";
import { authEnvironment } from "~/state/auth";
import { readEnvironmentScope } from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";

function PairingCode({
  link,
  hostname,
  environmentId,
}: {
  link: AuthPairingCredentialResult;
  hostname: string;
  environmentId: EnvironmentId;
}) {
  const gt = useGT();
  const now = useNowSecond();
  if (DateTime.toEpochMillis(link.expiresAt) <= now) return <T>Expired</T>;
  return (
    <div className="flex flex-wrap items-center gap-4 py-3">
      <QRCodeSvg
        size={192}
        marginSize={4}
        title={gt`Pairing link`}
        value={ConnectionOnboarding.personalPairingUrl(
          "https://" + hostname,
          environmentId,
          link.credential,
        )}
      />
      <p className="max-w-60 text-sm text-muted-foreground">
        <T>
          Scan in Acvila on your phone. This code grants full access and expires in five minutes.
        </T>
      </p>
    </div>
  );
}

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
  const [zones, setZones] = useState<readonly string[]>();
  const [zone, setZone] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [link, setLink] = useState<AuthPairingCredentialResult>();
  const active = state !== undefined && state.phase !== "off";
  const generation = useRef(0);
  const issue = useAtomCommand(authEnvironment.createPairingCredential, { reportFailure: false });
  const revoke = useAtomCommand(authEnvironment.revokePairingLink, { reportFailure: false });
  const missing = gt`Could not load remote access. Check your Cloudflare CLI login.`;

  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- The desktop owns the tunnel and checks the public address between settings visits.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const current = ++generation.current;
    const refresh = async () => {
      try {
        const result = await command({ action: "status" });
        if (current !== generation.current) return;
        setState(result);
        if (result.phase !== "off")
          timer = setTimeout(() => void refresh(), result.phase === "online" ? 15000 : 3000);
      } catch {
        if (current === generation.current) setError(missing);
      }
    };
    if (!busy) void refresh();
    return () => {
      generation.current++;
      clearTimeout(timer);
    };
  }, [busy, command, missing]);

  const pair = async () => {
    if (
      broadcast ||
      !readEnvironmentScope(environmentId, AuthAccessWriteScope) ||
      !AuthStandardClientScopes.every((scope) => readEnvironmentScope(environmentId, scope))
    )
      return;
    const result = await issue({ environmentId, input: { scopes: [...AuthStandardClientScopes] } });
    if (result._tag === "Success") setLink(result.value);
    else setError(gt`Failed to create pairing URL.`);
  };
  const perform = async (input: PersonalAccessCommand | { action: "pair" }) => {
    if (link && (input.action === "disable" || input.action === "pair")) {
      if (links.some((item) => item.id === link.id))
        await revoke({ environmentId, input: { id: link.id } });
      setLink(undefined);
    }
    if (input.action === "pair") return await pair();
    const next = await command(input);
    setState(next);
    if (next.error) {
      setError(next.error);
      return;
    }
    if (input.action === "zones") {
      if (!next.zones?.length) {
        setError(missing);
        return;
      }
      setZones(next.zones);
      setZone(next.zones[0] ?? "");
      return;
    }
    setZones(undefined);
    if (input.action === "enable") await pair();
  };
  const act = async (input: PersonalAccessCommand | { action: "pair" }) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setConfirm(false);
    await perform(input).catch(() => setError(missing));
    setBusy(false);
  };
  const hostname = state?.hostname;
  const domain = hostname?.slice(hostname.indexOf(".") + 1) ?? zone;
  const visibleLink = link && links.some((item) => item.id === link.id) ? link : undefined;
  const enable = () => void act({ action: "enable", zone: domain, environmentId });
  const message =
    state?.phase === "online"
      ? gt`Online`
      : state?.phase === "unreachable"
        ? gt`Checking the public address. New DNS records can take a few minutes.`
        : state?.phase === "starting"
          ? gt`Connecting…`
          : gt`Off`;
  return (
    <SettingsRow
      title={gt`Remote access`}
      description={gt`Connect your phone through Cloudflare without a VPN. Keep Acvila open and your Mac plugged in.`}
      managed={active ? undefined : managed}
      status={
        <span role="status" className="block wrap-anywhere">
          {error || state?.error ? (
            <span className="text-destructive">{error ?? state?.error}</span>
          ) : busy ? (
            gt`Working…`
          ) : state && hostname ? (
            <>
              {message} · <bdi>{hostname}</bdi>
            </>
          ) : null}
        </span>
      }
      control={
        active ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void act({ action: "disable" })}
          >
            <T>Disable</T>
          </Button>
        ) : zones ? null : (
          <Button
            size="sm"
            disabled={busy || !state}
            onClick={() => (hostname ? enable() : void act({ action: "zones" }))}
          >
            {hostname ? gt`Enable` : gt`Set up`}
          </Button>
        )
      }
    >
      {zones && !active ? (
        <div className="space-y-3 pb-3 text-sm">
          <p className="text-muted-foreground">
            <T>
              Choose a domain. Acvila creates a public address for paired devices. Cloudflare can
              read traffic passing through it.
            </T>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={zone}
              onValueChange={(v) => {
                if (typeof v === "string") setZone(v);
              }}
            >
              <SelectTrigger size="sm" className="w-full sm:w-52" aria-label={gt`Domain`}>
                <SelectValue>{zone}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {zones.map((z) => (
                  <SelectItem key={z} value={z}>
                    {z}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
            <Button size="sm" disabled={busy || !zone} onClick={enable}>
              <T>Enable remote access</T>
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setZones(undefined)}>
              <T>Cancel</T>
            </Button>
          </div>
        </div>
      ) : null}
      {active && hostname && !broadcast && state.phase !== "error" ? (
        <div className="pb-3">
          {visibleLink ? (
            <PairingCode link={visibleLink} hostname={hostname} environmentId={environmentId} />
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void act({ action: "pair" })}
          >
            {visibleLink ? <T>New code</T> : <T>Pair phone</T>}
          </Button>
        </div>
      ) : null}
      {!active && hostname ? (
        <div className="flex flex-wrap items-center gap-2 pb-3 text-sm">
          {confirm ? (
            <>
              <T>Delete this tunnel and its DNS record? Paired phones will need a new code.</T>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(false)}>
                <T>Cancel</T>
              </Button>
            </>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => (confirm ? void act({ action: "remove" }) : setConfirm(true))}
          >
            <T>Remove tunnel</T>
          </Button>
        </div>
      ) : null}
    </SettingsRow>
  );
}
