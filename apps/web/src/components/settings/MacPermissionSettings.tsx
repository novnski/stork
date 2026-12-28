import type { DesktopBridge, MacPermissionStatus } from "@novnski/contracts/ipc";
import { T, useGT } from "gt-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

type Manage = NonNullable<DesktopBridge["manageMacPermission"]>;
type Permission = keyof MacPermissionStatus;
const permissions = ["microphone", "camera", "accessibility", "screen"] as const;

export function MacPermissionSettings({ manage }: { manage: Manage }) {
  const setting = useSearchableSetting();
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <SettingsSection id="mac-privacy" title={gt`Privacy`}>
      <SettingsRow
        {...setting("mac-permissions")}
        description={gt`Review access for Acvila and local agents before starting work.`}
        control={
          <Button variant="outline" onClick={() => setOpen(true)}>
            <T>Set up</T>
          </Button>
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>{open ? <PermissionSetup manage={manage} /> : null}</DialogPopup>
      </Dialog>
    </SettingsSection>
  );
}

function PermissionSetup({ manage }: { manage: Manage }) {
  const gt = useGT();
  const [status, setStatus] = useState<MacPermissionStatus>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [autoRestart, setAutoRestart] = useState(false);
  const [waiting, setWaiting] = useState<Permission>();
  const generation = useRef(0);
  const names = {
    microphone: gt`Microphone`,
    camera: gt`Camera`,
    accessibility: gt`Accessibility`,
    screen: gt`Screen Recording`,
  };
  const other = [
    ["full-disk-access", gt`Full Disk Access`],
    ["files", gt`Files and Folders`],
    ["automation", gt`Automation`],
    ["local-network", gt`Local Network`],
    ["calendars", gt`Calendars`],
    ["speech", gt`Speech Recognition`],
  ] as const;

  async function run(action: Parameters<Manage>[0] | "setup" | "full-disk-access") {
    const id = ++generation.current;
    setBusy(true);
    setError(false);
    async function perform() {
      if (action === "full-disk-access") {
        if (!(await window.desktopBridge?.openSystemSettings(action))) setError(true);
        return;
      }
      let current = await manage(action === "setup" ? "status" : action);
      if (generation.current !== id) return;
      setStatus(current);
      if (action === "restart") return;
      if (action !== "setup" && (!waiting || current[waiting] !== "granted")) return;

      // Stop at a System Settings handoff. Resume only after macOS confirms that grant.
      for (const key of permissions) {
        if (current[key] === "granted") continue;
        if (current[key] === "restricted") continue;
        current = await manage(key);
        if (generation.current !== id) return;
        setStatus(current);
        if (current[key] !== "granted") {
          setWaiting(key);
          return;
        }
      }
      setWaiting(undefined);
      if (autoRestart && permissions.every((key) => current[key] === "granted"))
        await manage("restart");
    }
    try {
      await perform();
    } catch {
      if (generation.current === id) {
        setWaiting(undefined);
        setError(true);
      }
    }
    if (generation.current === id) setBusy(false);
  }

  const refresh = useEffectEvent(() => {
    if (!busy) void run("status");
  });
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- Refresh system grants on return from macOS settings and cancel any pending sequence when closed.
  useEffect(() => {
    const id = ++generation.current;
    void manage("status").then(
      (initial) => {
        if (id === generation.current) setStatus(initial);
      },
      () => {
        if (id === generation.current) setError(true);
      },
    );
    window.addEventListener("focus", refresh);
    return () => {
      ++generation.current;
      window.removeEventListener("focus", refresh);
    };
  }, [manage]);

  const ready = permissions.every((key) => status?.[key] === "granted");
  const restricted = permissions.some((key) => status?.[key] === "restricted");
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>Mac permissions</T>
        </DialogTitle>
        <DialogDescription>
          <T>
            Acvila and local commands can use the devices you allow, control your Mac and capture
            your screen. macOS asks separately for each permission.
          </T>
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="divide-y rounded-2xl border bg-card px-4">
          {permissions.map((key) => {
            const state = status?.[key];
            return (
              <div
                key={key}
                className="flex min-h-12 items-center justify-between gap-2 py-2 text-sm"
              >
                <span>{names[key]}</span>
                {state === "granted" ? (
                  <span className="text-success-foreground">
                    <T>Allowed</T>
                  </span>
                ) : state === "restricted" ? (
                  <span className="text-muted-foreground">
                    <T>Restricted</T>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !state || (!!waiting && waiting !== key)}
                    onClick={() => void run(key)}
                  >
                    {state === "denied" || waiting === key ? gt`Open Settings` : gt`Request`}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
        {waiting ? (
          <div role="status" className="space-y-2 text-sm">
            <p>{gt`Allow ${{ permission: names[waiting] }} in System Settings and return here. If macOS still shows the old status, restart Acvila.`}</p>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => setWaiting(undefined)}
            >
              <T>Stop setup</T>
            </Button>
          </div>
        ) : null}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">
            <T>Other privacy settings</T>
          </summary>
          <p className="my-2 text-muted-foreground">
            <T>
              Review these in System Settings. Some permissions appear only after a command uses the
              feature or contacts another app.
            </T>
          </p>
          <div className="flex flex-wrap gap-2">
            {other.map(([action, label]) => (
              <Button
                key={action}
                variant="outline"
                size="sm"
                disabled={busy || !!waiting}
                onClick={() => void run(action)}
              >
                {label}
              </Button>
            ))}
          </div>
        </details>
        {!ready && !restricted && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={autoRestart} disabled={busy} onCheckedChange={setAutoRestart} />
            <T>Restart automatically after all four approvals</T>
          </label>
        )}
        <p className="text-xs text-muted-foreground">
          <T>Restarting stops local agents and terminals. Save your work first.</T>
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            <T>Couldn’t complete this step. Check System Settings and try again.</T>
          </p>
        ) : null}
      </DialogPanel>
      <DialogFooter>
        <Button variant="ghost" disabled={busy} onClick={() => void run("status")}>
          <T>Recheck</T>
        </Button>
        <Button
          variant={ready ? "default" : "outline"}
          disabled={busy}
          onClick={() => void run("restart")}
        >
          <T>Restart Acvila</T>
        </Button>
        {!ready && !restricted && !waiting && (
          <Button disabled={busy || !status} onClick={() => void run("setup")}>
            <T>Request all four</T>
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
