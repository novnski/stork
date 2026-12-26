import { DEFAULT_CLIENT_SETTINGS, DockIcon } from "@novnski/contracts/settings";
import * as Equal from "effect/Equal";
import { useGT } from "gt-react";
import { CheckIcon } from "@novnski/icons";
import { useId } from "react";

import light from "../../../../../assets/dock/light.svg";
import dark from "../../../../../assets/dock/dark.svg";
import signature from "../../../../../assets/dock/signature.svg";
import citron from "../../../../../assets/dock/citron.svg";
import alloy from "../../../../../assets/dock/alloy.svg";
import { Switch } from "../ui/switch";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

const previews: Record<DockIcon, string> = { light, dark, signature, citron, alloy };

function IconChoices({
  label,
  value,
  onChange,
}: {
  label: string;
  value: DockIcon;
  onChange: (icon: DockIcon) => void;
}) {
  const gt = useGT();
  const name = useId();
  const labels: Record<DockIcon, string> = {
    light: gt`Light`,
    dark: gt`Dark`,
    signature: "Signature",
    citron: "Citron",
    alloy: "Alloy",
  };

  return (
    <SettingsRow
      title={label}
      devicePreference
      control={
        <fieldset
          aria-label={label}
          className="grid w-full max-w-88 min-w-0 grid-cols-5 gap-0.5 @min-[22rem]/settings-row:gap-1"
        >
          {DockIcon.literals.map((icon) => (
            <label
              key={icon}
              className="relative flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg py-1 text-2xs tracking-tight text-muted-foreground @min-[22rem]/settings-row:px-0.5 @min-[22rem]/settings-row:text-xs hover:bg-foreground/5 has-checked:font-semibold has-checked:text-foreground"
            >
              <input
                type="radio"
                className="peer sr-only"
                name={name}
                value={icon}
                checked={value === icon}
                onChange={() => onChange(icon)}
              />
              <img
                src={previews[icon]}
                alt=""
                draggable={false}
                className="aspect-square w-14 max-w-full rounded-xl peer-checked:ring-2 peer-checked:ring-inset peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-4 peer-focus-visible:outline-ring"
              />
              {icon === value ? (
                <span className="absolute top-0 right-0 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <CheckIcon aria-hidden className="size-3" strokeWidth={3} />
                </span>
              ) : null}
              <span className="text-center">{labels[icon]}</span>
            </label>
          ))}
        </fieldset>
      }
    />
  );
}

export function DockIconSettings({ appearance }: { appearance: "light" | "dark" }) {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const icons = useScopedSettings((settings) => settings.dockIcons);
  const updateSettings = useUpdateScopedSettings();
  const sharedLabel = gt`Use the same icon for both modes`;
  const defaults = DEFAULT_CLIENT_SETTINGS.dockIcons;

  return (
    <SettingsSection
      {...searchableSetting("dock-icon")}
      headerAction={
        !Equal.equals(icons, defaults) ? (
          <SettingResetButton
            ariaLabel={gt`Reset Dock icons to default`}
            onClick={() => updateSettings({ dockIcons: defaults })}
          />
        ) : null
      }
    >
      <SettingsRow
        title={sharedLabel}
        devicePreference
        control={
          <Switch
            aria-label={sharedLabel}
            checked={icons.both !== null}
            onCheckedChange={(checked) =>
              updateSettings({ dockIcons: { ...icons, both: checked ? icons[appearance] : null } })
            }
          />
        }
      />
      {icons.both !== null ? (
        <IconChoices
          label={gt`Both modes`}
          value={icons.both}
          onChange={(both) => updateSettings({ dockIcons: { ...icons, both } })}
        />
      ) : (
        <>
          <IconChoices
            label={gt`Light mode`}
            value={icons.light}
            onChange={(light) => updateSettings({ dockIcons: { ...icons, light } })}
          />
          <IconChoices
            label={gt`Dark mode`}
            value={icons.dark}
            onChange={(dark) => updateSettings({ dockIcons: { ...icons, dark } })}
          />
        </>
      )}
    </SettingsSection>
  );
}
