import { useAtomValue } from "@effect/atom-react";
import { environmentThreadShells } from "../../state/threads.ts";
import { leadingBoundary } from "@novnski/client-runtime/composer-editor/inline-context-references";
import {
  COMPOSER_CONTEXT_TERMINAL_TEXT_MAX_CHARS,
  ComposerContextId,
  type ComposerContextRecord,
} from "@novnski/contracts/composerContext";
import { formatComposerContextReference } from "@novnski/shared/composerContextReferences";
import { msg } from "gt-i18n";
import { useState } from "react";
import { type StackNavigationProp, useNavigation, useRoute } from "nitro-ui-navigation";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { copyText, randomUUID } from "../../platform/native.ts";
import type { DetailRoutes } from "../../routes.ts";
import { addComposerDraftRecord, readComposerDraft } from "../../state/composerDrafts.ts";
import { Button } from "../../ui/Button.tsx";
import { useAppearanceTypography } from "../../ui/fonts.ts";
import { NavigationBar } from "../../ui/NavigationBar.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useFloatingBottom } from "../../ui/bottomInsets.ts";
import { useSafeArea } from "../../ui/safeArea.ts";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";
import { alert } from "../../ui/uikit.ts";
import { queueComposerDraft } from "../thread/Composer.tsx";

export function ToolOutputScreen() {
  const theme = useTheme();
  const { monoFont } = useAppearanceTypography();
  const m = useMessages();
  const { text } = useRoute().params as DetailRoutes["ThreadToolOutput"];
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const [copied, setCopied] = useState(false);
  const bottom = useFloatingBottom(0, 16);
  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <NavigationBar title={{ text: m(msg("Tool output")) }} />
      <ScrollPage paddingHorizontal={16} paddingTop={12} paddingBottom={16}>
        <Text
          fontSize={13}
          lineHeight={19}
          color={theme.foreground}
          numberOfLines={0}
          {...(monoFont ? { font: monoFont } : {})}
        >
          {text}
        </Text>
      </ScrollPage>
      <View
        layout={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 44,
          paddingHorizontal: 16,
          paddingBottom: bottom,
        }}
      >
        <Button
          tone="text"
          label={copied ? m(msg("Copied")) : m(msg("Copy output"))}
          onPress={() => {
            copyText(text);
            setCopied(true);
          }}
        />
        <Button tone="text" label={m(msg("Done"))} onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}

/**
 * apps/mobile's TerminalContextSheet: the terminal's captured visible output, one row per line.
 * Tapping a first and a last line selects that range, which attaches to the thread's draft as a
 * terminal context chip.
 */
export function TerminalOutputScreen() {
  const theme = useTheme();
  const m = useMessages();
  const insets = useSafeArea("left", "right");
  const footerBottom = useFloatingBottom(0, 16);
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const params = useRoute().params as DetailRoutes["ThreadTerminalOutput"];
  const thread = useAtomValue(
    environmentThreadShells.quietThreadShellAtom({
      environmentId: params.environmentId,
      threadId: params.threadId,
    }),
  );
  const [lines] = useState(() => params.text.replace(/\n+$/, "").split("\n"));
  const [range, setRange] = useState({ start: 0, end: lines.length - 1 });
  const [anchor, setAnchor] = useState<number | null>(null);
  const selectedText = lines.slice(range.start, range.end + 1).join("\n");
  const tooLarge = selectedText.length > COMPOSER_CONTEXT_TERMINAL_TEXT_MAX_CHARS;

  const attach = () => {
    if (!selectedText.trim() || tooLarge) return;
    const record: ComposerContextRecord = {
      version: 1,
      kind: "terminal",
      contextId: ComposerContextId.make(randomUUID()),
      // oxlint-disable-next-line acvila/no-untranslated-copy -- context label sent to the agent with the terminal text
      label: `${params.terminalLabel} · visible lines ${range.start + 1}–${range.end + 1}`,
      terminalId: params.terminalId,
      // oxlint-disable-next-line acvila/no-untranslated-copy -- context label sent to the agent with the terminal text
      terminalLabel: `${params.terminalLabel} (visible output)`,
      lineStart: range.start + 1,
      lineEnd: range.end + 1,
      text: selectedText,
    };
    const threadRef = { environmentId: params.environmentId, threadId: params.threadId };
    const draftKey = `${params.environmentId}:${params.threadId}`;
    if (!addComposerDraftRecord(draftKey, record)) {
      alert(
        m(msg("Too many context items")),
        m(msg("Remove some context from the draft and try again.")),
      );
      return;
    }
    const draft = readComposerDraft(draftKey).text;
    const separator = leadingBoundary(draft, draft.length);
    queueComposerDraft(
      threadRef,
      `${draft}${separator}${formatComposerContextReference(record)} `,
      "append",
    );
    // Back past the terminal to the thread, whose composer now holds the chip.
    navigation.pop(2);
  };

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <NavigationBar title={{ text: m(msg("Terminal output")), subtitle: params.terminalLabel }} />
      <ScrollPage gap={12} paddingTop={12} paddingBottom={20} paddingHorizontal={16}>
        <Text key="hint" fontSize={14} color={theme.secondary} numberOfLines={0}>
          {m(msg("Tap the first and last line to select a range."))}
        </Text>
        <View
          key="lines"
          layout={{ overflow: "hidden" }}
          style={{ background: theme.groupedCard, cornerRadius: 12 }}
        >
          {lines.map((line, index) => {
            const selected = index >= range.start && index <= range.end;
            return (
              <Pressable
                // oxlint-disable-next-line react/no-array-index-key -- selection is addressed by line number in this captured snapshot
                key={index}
                onPress={() => {
                  if (anchor === null) {
                    setAnchor(index);
                    setRange({ start: index, end: index });
                  } else {
                    setRange({ start: Math.min(anchor, index), end: Math.max(anchor, index) });
                    setAnchor(null);
                  }
                }}
                layout={{
                  flexDirection: "row",
                  gap: 12,
                  paddingLeft: 12,
                  paddingRight: 12,
                  paddingTop: 6,
                  paddingBottom: 6,
                }}
                style={selected ? { background: theme.subtle } : {}}
              >
                <Text fontSize={13} color={theme.muted} layout={{ width: 32 }} textAlign="end">
                  {String(index + 1)}
                </Text>
                <Text fontSize={13} color={theme.foreground} layout={{ flex: 1 }} numberOfLines={0}>
                  {line || " "}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollPage>
      <View
        layout={{
          gap: 12,
          paddingLeft: insets.left + 20,
          paddingRight: insets.right + 20,
          paddingTop: 16,
          paddingBottom: footerBottom,
        }}
      >
        <Text fontSize={14} color={theme.secondary} numberOfLines={2}>
          {m(
            msg`Lines ${{ start: range.start + 1 }}–${{ end: range.end + 1 }} · Draft in ${{ title: thread?.title ?? m(msg("this thread")) }}`,
          )}
        </Text>
        {tooLarge ? (
          <Text fontSize={14} color={theme.secondary} numberOfLines={0}>
            {m(msg("Select fewer lines to fit the context limit."))}
          </Text>
        ) : null}
        <Button
          label={m(msg("Add to draft"))}
          tone="primary"
          fullWidth
          disabled={!selectedText.trim() || tooLarge}
          onPress={attach}
        />
        <Button label={m(msg("Cancel"))} tone="text" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}
