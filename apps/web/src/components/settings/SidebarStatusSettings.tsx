import { BotIcon } from "@novnski/icons";
import { useState } from "react";
import { useGT, useMessages } from "gt-react";
import {
  showStatusOnIcon,
  sidebarStatusControls,
  sidebarStatusStyle,
  type SidebarStatus,
} from "@novnski/client-runtime/sidebar-status";
import { DEFAULT_CLIENT_SETTINGS } from "@novnski/contracts/settings";
import { SidebarStatusBadge } from "../sidebar/SidebarStatusBadge";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

export function SidebarStatusSettings() {
  const gt = useGT();
  const m = useMessages();
  const setting = useSearchableSetting();
  const settings = useScopedSettings();
  const update = useUpdateScopedSettings();
  const [status, setStatus] = useState<SidebarStatus>("working");
  const style = sidebarStatusStyle(status, settings);
  const controls = sidebarStatusControls(
    status,
    settings,
    setStatus,
    (sidebarStatusStyles) => update({ sidebarStatusStyles }),
    (sidebarStatusPlacement) => update({ sidebarStatusPlacement }),
  );
  const changed =
    settings.sidebarStatusPlacement !== DEFAULT_CLIENT_SETTINGS.sidebarStatusPlacement ||
    Object.keys(settings.sidebarStatusStyles).length > 0 ||
    settings.sidebarStatusDisplay !== DEFAULT_CLIENT_SETTINGS.sidebarStatusDisplay ||
    settings.sidebarWorkingAnimation !== DEFAULT_CLIENT_SETTINGS.sidebarWorkingAnimation ||
    settings.sidebarDoneStyle !== DEFAULT_CLIENT_SETTINGS.sidebarDoneStyle;

  return (
    <SettingsRow
      {...setting("sidebar-status-badges")}
      devicePreference
      description={gt`Choose a status to customize. Select Icon only to show an animation without text.`}
      resetAction={
        changed ? (
          <SettingResetButton
            ariaLabel={gt`Reset status badges`}
            onClick={() =>
              update({
                sidebarStatusPlacement: DEFAULT_CLIENT_SETTINGS.sidebarStatusPlacement,
                sidebarStatusStyles: {},
                sidebarStatusDisplay: DEFAULT_CLIENT_SETTINGS.sidebarStatusDisplay,
                sidebarWorkingAnimation: DEFAULT_CLIENT_SETTINGS.sidebarWorkingAnimation,
                sidebarDoneStyle: DEFAULT_CLIENT_SETTINGS.sidebarDoneStyle,
              })
            }
          />
        ) : null
      }
    >
      <div className="@container mt-3 mb-1 flex flex-col gap-3">
        <div className="grid gap-3 @min-[22rem]:grid-cols-2 @min-[40rem]:grid-cols-4">
          {controls.map((control) => (
            <div className="flex min-w-0 flex-col gap-1" key={m(control.title)}>
              <span className="text-xs font-medium text-secondary-label">{m(control.title)}</span>
              <Select
                value={control.value}
                onValueChange={(value) => {
                  if (value !== null) control.select(value);
                }}
              >
                <SelectTrigger size="sm" className="w-full min-w-0" aria-label={m(control.title)}>
                  <SelectValue>{m(control.label)}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="start" alignItemWithTrigger={false}>
                  {control.choices.map(({ id, label }) => (
                    <SelectItem key={id} value={id}>
                      {m(label)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          ))}
        </div>
        <div className="flex min-h-10 items-center justify-between gap-3 rounded-lg bg-sidebar px-3 text-sm">
          <span className="flex items-center gap-3 text-secondary-label">
            <span className="relative flex size-7 items-center justify-center">
              <BotIcon aria-hidden className="size-6" />
              {showStatusOnIcon(settings.sidebarStatusPlacement, style.display) ? (
                <span className="absolute -right-1 -bottom-1 flex rounded-full bg-sidebar ring-1 ring-sidebar">
                  <SidebarStatusBadge status={status} appearance={style} compact />
                </span>
              ) : null}
            </span>
            {gt`Preview`}
          </span>
          {style.display === "hidden" ? (
            <span className="text-xs text-muted-foreground">{gt`Hidden`}</span>
          ) : showStatusOnIcon(settings.sidebarStatusPlacement, style.display) ? null : (
            <SidebarStatusBadge status={status} appearance={style} />
          )}
        </div>
      </div>
    </SettingsRow>
  );
}
