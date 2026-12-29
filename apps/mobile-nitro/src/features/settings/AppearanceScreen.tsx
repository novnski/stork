import { useState } from "react";
import { ThreadStatusBadge, statusColor } from "../home/ThreadStatusBadge.tsx";
import {
  sidebarStatusStyle,
  sidebarStatusControls,
  type SidebarStatus,
} from "@novnski/client-runtime/sidebar-status";
import { TOOL_CALL_VISIBILITY_HELP } from "@novnski/client-runtime/work-log/thread-feed";
import { useAtomValue } from "@effect/atom-react";
import type { ToolCallVisibility } from "@novnski/contracts/settings";
import { msg, type Msg } from "gt-i18n";
import { Platform } from "nitro-ui-core";
import { Text, View } from "nitro-ui-renderer";

import { useFormattingLocale, useMessages } from "../../i18n/messages.ts";
import { preferencesAtom, savePreferences } from "../../state/preferences.ts";
import {
  BASE_FONT_SIZE_STEP,
  CODE_FONT_SIZE_STEP,
  MAX_BASE_FONT_SIZE,
  MAX_CODE_FONT_SIZE,
  MAX_TERMINAL_FONT_SIZE,
  MIN_BASE_FONT_SIZE,
  MIN_CODE_FONT_SIZE,
  MIN_TERMINAL_FONT_SIZE,
  TERMINAL_FONT_SIZE_STEP,
  type MobileFontId,
  type MobileMonoFontId,
  type ThemePreference,
} from "../../state/preferences.logic.ts";
import { useAppearanceTypography } from "../../ui/fonts.ts";
import { GroupedSection, GroupedRow } from "../../ui/Grouped.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ChoiceRow, Note, ToggleRow } from "./controls.tsx";

const MODES: ReadonlyArray<{ readonly id: ThemePreference; readonly label: string | Msg }> = [
  { id: "auto", label: msg({ context: "appearance follows the system" })`System` },
  { id: "light", label: msg({ context: "light appearance" })`Light` },
  { id: "dark", label: msg({ context: "dark appearance" })`Dark` },
];

const TOOL_CALL_VISIBILITY_OPTIONS: ReadonlyArray<{
  readonly value: ToolCallVisibility;
  readonly label: string | Msg;
}> = [
  {
    value: "chat",
    label: msg({ context: "tool call visibility: clean chat with Activity sheet" })`Chat`,
  },
  { value: "showAll", label: msg("Show all") },
  { value: "hideSuccessful", label: msg("Hide successful") },
  { value: "hideAll", label: msg("Hide all") },
  { value: "zen", label: msg({ context: "tool call visibility: only final answers" })`Zen` },
];

interface MenuChoice<Id extends string> {
  readonly id: Id;
  readonly label: string | Msg;
  readonly detail?: string | Msg;
}

const FONT_CHOICES: ReadonlyArray<MenuChoice<MobileFontId>> = [
  {
    id: "system",
    label: msg({ context: "font choice: the device's own system font" })`System`,
    // oxlint-disable-next-line acvila/no-untranslated-copy -- typeface names are not translated
    detail: Platform.OS === "ios" ? "SF Pro" : "Roboto",
  },
  { id: "dm-sans", label: msg({ context: "font choice: the DM Sans typeface name" })`DM Sans` },
];

const MONO_FONT_CHOICES: ReadonlyArray<MenuChoice<MobileMonoFontId>> = [
  {
    id: "system",
    label: msg({ context: "font choice: the device's own system font" })`System`,
    detail: Platform.OS === "ios" ? "SF Mono" : undefined,
  },
  {
    id: "meslo",
    label: msg({ context: "font choice: the MesloLGS NF typeface name" })`MesloLGS NF`,
    detail: msg({
      context: "font choice detail: the font has terminal prompt icons",
    })`Includes Nerd Font symbols`,
  },
];

const fontSizeFormats = new Map<string, Intl.NumberFormat>();

/** Terminal font sizes have one decimal; Hermes takes milliseconds to build a formatter. */
function fontSizeFormat(locale: string) {
  let format = fontSizeFormats.get(locale);
  if (format === undefined) {
    format = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    fontSizeFormats.set(locale, format);
  }
  return format;
}

/** Discrete stepper + visual fill bar matching RN's FontSizeSliderRow at 120fps. */
function FontSizeSliderRow(props: {
  readonly icon: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly valueLabel: string;
  readonly onChange: (value: number) => void;
}) {
  const theme = useTheme();
  const canDecrease = props.value > props.min;
  const canIncrease = props.value < props.max;
  const fraction =
    props.max > props.min
      ? Math.max(0, Math.min(1, (props.value - props.min) / (props.max - props.min)))
      : 0;
  const stepBy = (direction: -1 | 1) => {
    const raw = props.value + direction * props.step;
    const snapped = Math.round(raw / props.step) * props.step;
    const clamped = Math.max(props.min, Math.min(props.max, Number(snapped.toFixed(2))));
    if (clamped !== props.value) props.onChange(clamped);
  };
  return (
    <View
      layout={{ gap: 10, paddingLeft: 18, paddingRight: 18, paddingTop: 12, paddingBottom: 12 }}
    >
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name={props.icon} size={20} color={theme.icon} />
        <Text fontSize={17} color={theme.foreground} layout={{ flex: 1 }}>
          {props.label}
        </Text>
        <Text fontSize={15} color={theme.muted}>
          {props.valueLabel}
        </Text>
      </View>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable
          onPress={() => {
            if (canDecrease) stepBy(-1);
          }}
          layout={{
            width: 34,
            height: 34,
            alignItems: "center",
            justifyContent: "center",
          }}
          style={{
            background: theme.subtle,
            cornerRadius: 17,
            opacity: canDecrease ? 1 : 0.4,
          }}
        >
          <Icon name="minus" size={14} color={theme.foreground} />
        </Pressable>
        <View
          layout={{ flex: 1, height: 6, flexDirection: "row", overflow: "hidden" }}
          style={{ background: theme.subtleStrong, cornerRadius: 3 }}
        >
          {fraction > 0 ? (
            <View
              layout={{ flex: fraction }}
              style={{ background: theme.primary, cornerRadius: 3 }}
            />
          ) : null}
          {fraction < 1 ? <View layout={{ flex: 1 - fraction }} /> : null}
        </View>
        <Pressable
          onPress={() => {
            if (canIncrease) stepBy(1);
          }}
          layout={{
            width: 34,
            height: 34,
            alignItems: "center",
            justifyContent: "center",
          }}
          style={{
            background: theme.subtle,
            cornerRadius: 17,
            opacity: canIncrease ? 1 : 0.4,
          }}
        >
          <Icon name="plus" size={14} color={theme.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

function ChoiceMenuRow<Id extends string>(props: {
  readonly icon: string;
  readonly label: string;
  readonly choices: ReadonlyArray<MenuChoice<Id>>;
  readonly selected: Id;
  readonly onSelect: (id: Id) => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const selected = props.choices.find((choice) => choice.id === props.selected);
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 48,
        paddingLeft: 18,
        paddingRight: 18,
      }}
    >
      <Icon name={props.icon} size={20} color={theme.icon} />
      <Text fontSize={17} color={theme.foreground} layout={{ flex: 1 }}>
        {props.label}
      </Text>
      <Text fontSize={15} color={theme.muted}>
        {selected === undefined ? "" : m(selected.label)}
      </Text>
      <Icon name="chevron.up.chevron.down" size={12} color={theme.chevron} />
      <MenuOverlay
        accessibilityTitle={props.label}
        items={props.choices.map((choice) => ({
          id: choice.id,
          title:
            choice.detail === undefined
              ? m(choice.label)
              : `${m(choice.label)} · ${typeof choice.detail === "string" ? choice.detail : m(choice.detail)}`,
          group: "",
          on: choice.id === props.selected,
        }))}
        onSelect={(id) => {
          const choice = props.choices.find((entry) => entry.id === id);
          if (choice) props.onSelect(choice.id);
        }}
      />
    </View>
  );
}

export function AppearanceScreen() {
  const preferences = useAtomValue(preferencesAtom);
  const [status, setStatus] = useState<SidebarStatus>("working");
  const appearanceStyle = sidebarStatusStyle(status, preferences);
  const statusControls = sidebarStatusControls(
    status,
    preferences,
    setStatus,
    (sidebarStatusStyles) => void savePreferences({ sidebarStatusStyles }),
    (sidebarStatusPlacement) => void savePreferences({ sidebarStatusPlacement }),
  );
  const typography = useAppearanceTypography();
  const theme = useTheme();
  const m = useMessages();
  const locale = useFormattingLocale();
  const terminalFontSizeFormat = fontSizeFormat(locale);
  const { appearance } = typography;

  return (
    <ScrollPage
      gap={24}
      paddingTop={12}
      paddingBottom={32}
      paddingHorizontal={20}
      background={theme.screen}
    >
      <GroupedSection title={m(msg("Color scheme"))}>
        {MODES.map((mode) => (
          <ChoiceRow
            key={mode.id}
            title={m(mode.label)}
            selected={preferences.theme === mode.id}
            onPress={() => void savePreferences({ theme: mode.id })}
          />
        ))}
      </GroupedSection>
      <GroupedSection
        key="text"
        title={m(msg({ context: "settings section for text size" })`Text`)}
      >
        <FontSizeSliderRow
          icon="textformat.size"
          label={m(msg("Text size"))}
          min={MIN_BASE_FONT_SIZE}
          max={MAX_BASE_FONT_SIZE}
          step={BASE_FONT_SIZE_STEP}
          value={appearance.baseFontSize}
          valueLabel={m(msg`${{ size: appearance.baseFontSize }} pt`)}
          onChange={(baseFontSize) => void savePreferences({ baseFontSize })}
        />
        <ChoiceMenuRow
          icon="textformat"
          label={m(msg({ context: "settings row for the app typeface" })`Font`)}
          choices={FONT_CHOICES}
          selected={typography.fontId}
          onSelect={(fontId) => void savePreferences({ fontId })}
        />
        <ChoiceMenuRow
          icon="chevron.left.forwardslash.chevron.right"
          label={m(
            msg({
              context: "settings row for the typeface of code, diffs, and the terminal",
            })`Monospace font`,
          )}
          choices={MONO_FONT_CHOICES}
          selected={typography.monoFontId}
          onSelect={(monoFontId) => void savePreferences({ monoFontId })}
        />
      </GroupedSection>

      <GroupedSection
        title={m(msg("Status badges"))}
        footer={m(
          msg("Choose a status to customize. Select Icon only to show an animation without text."),
        )}
      >
        {statusControls.map((control, index) => (
          <ChoiceMenuRow
            key={m(control.title)}
            icon={
              index === 0 ? "circle.dashed" : index === 1 ? "checkmark.circle.fill" : "waveform"
            }
            label={m(control.title)}
            choices={control.choices}
            selected={control.value}
            onSelect={control.select}
          />
        ))}
        {appearanceStyle.display !== "hidden" ? (
          <View layout={{ alignItems: "flex-end", padding: 16 }}>
            <ThreadStatusBadge
              status={status}
              appearance={appearanceStyle}
              color={statusColor(status, theme)}
            />
          </View>
        ) : null}
        {preferences.sidebarStatusPlacement === "icon" ||
        Object.keys(preferences.sidebarStatusStyles).length > 0 ? (
          <GroupedRow
            title={m(msg("Reset status badges"))}
            tint={theme.primaryText}
            onPress={() =>
              void savePreferences({ sidebarStatusStyles: {}, sidebarStatusPlacement: "right" })
            }
          />
        ) : null}
      </GroupedSection>
      <GroupedSection key="code" title={m(msg("Code & Diffs"))}>
        <ToggleRow
          title={m(msg("Custom font size"))}
          value={appearance.isCodeFontSizeCustom}
          onChange={(enabled) =>
            void savePreferences({ codeFontSize: enabled ? appearance.codeFontSize : null })
          }
        />
        {appearance.isCodeFontSizeCustom ? (
          <FontSizeSliderRow
            icon="textformat.size"
            label={m(msg("Font size"))}
            min={MIN_CODE_FONT_SIZE}
            max={MAX_CODE_FONT_SIZE}
            step={CODE_FONT_SIZE_STEP}
            value={appearance.codeFontSize}
            valueLabel={m(msg`${{ size: appearance.codeFontSize }} pt`)}
            onChange={(codeFontSize) => void savePreferences({ codeFontSize })}
          />
        ) : null}
        <ToggleRow
          title={m(msg("Word break"))}
          value={appearance.codeWordBreak}
          onChange={(codeWordBreak) => void savePreferences({ codeWordBreak })}
        />
      </GroupedSection>

      <GroupedSection
        key="terminal"
        title={m(msg({ context: "settings section for the terminal" })`Terminal`)}
      >
        <ToggleRow
          title={m(msg("Custom font size"))}
          value={appearance.isTerminalFontSizeCustom}
          onChange={(enabled) =>
            void savePreferences({
              terminalFontSize: enabled ? appearance.terminalFontSize : null,
            })
          }
        />
        {appearance.isTerminalFontSizeCustom ? (
          <FontSizeSliderRow
            icon="textformat.size"
            label={m(msg("Font size"))}
            min={MIN_TERMINAL_FONT_SIZE}
            max={MAX_TERMINAL_FONT_SIZE}
            step={TERMINAL_FONT_SIZE_STEP}
            value={appearance.terminalFontSize}
            valueLabel={m(
              msg`${{ size: terminalFontSizeFormat.format(appearance.terminalFontSize) }} pt`,
            )}
            onChange={(terminalFontSize) => void savePreferences({ terminalFontSize })}
          />
        ) : null}
      </GroupedSection>
      <View key="tool-calls" layout={{ gap: 8 }}>
        <GroupedSection title={m(msg("Tool calls in chat"))}>
          {TOOL_CALL_VISIBILITY_OPTIONS.map((option) => (
            <ChoiceRow
              key={option.value}
              title={m(option.label)}
              description={m(TOOL_CALL_VISIBILITY_HELP[option.value])}
              selected={preferences.toolCallVisibility === option.value}
              onPress={() => void savePreferences({ toolCallVisibility: option.value })}
            />
          ))}
        </GroupedSection>
        <Note>{m(msg("Approvals, questions, and conversation errors always show."))}</Note>
      </View>
    </ScrollPage>
  );
}
