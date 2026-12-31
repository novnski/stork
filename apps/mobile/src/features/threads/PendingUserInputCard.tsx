import { Button } from "../../components/ui/Button";
import { QuestionAttachments } from "./QuestionAttachments";
import type { EnvironmentId, RuntimeRequestId, ThreadId } from "@novnski/contracts/baseSchemas";
import type { ThreadUserInputQuestion } from "@novnski/client-runtime/state/thread-requests";
import {
  markdownFieldsDirection,
  markdownProseDirection,
  textDirection,
  type TextDirection,
} from "@novnski/shared/textDirection";
import { useNavigation } from "@react-navigation/native";
import { T, useGT } from "gt-react-native";
import { useEffect, useRef } from "react";
import { Keyboard, Platform, Pressable, ScrollView, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type DerivedValue,
  type SharedValue,
} from "react-native-reanimated";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { ControlPill } from "../../components/ui/ControlPill";
import { cn } from "../../lib/cn";
import { useStableCallback } from "../../lib/useStableCallback";
import { resolveMarkdownLinkPresentation } from "../../lib/markdownLinks";
import { SelectableMarkdownText } from "../../native/SelectableMarkdownText";
import { useOpenPullRequest } from "../../native/useOpenPullRequest";
import { useMarkdownPreviewStyles } from "../files/FileMarkdownPreview";
import { useScaledTextRole } from "../settings/appearance/useScaledTextRole";
import {
  fileRoutePathSegments,
  resolveFileLinkPath,
  resolveWorkspaceRelativeFilePath,
} from "../files/filePath";
import { appAtomRegistry } from "../../state/atom-registry";
import { useLiveThreadLinkLabels } from "../../state/entities";
import { serverEnvironment } from "../../state/server";
import { postponeRequest } from "../../state/postponed-requests";
import {
  buildPendingUserInputAnswers,
  isPendingUserInputOptionSelected,
  type PendingUserInputDraftAnswer,
} from "@novnski/client-runtime/state/pending-user-input";
import type { PendingUserInput } from "@novnski/client-runtime/work-log/thread-feed";
import { ComposerRequest } from "./ComposerRequest";

const AUTO_ADVANCE_MS = 200;

export interface PendingUserInputCardProps {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly workspaceRoot: string | null;
  readonly canOperateThread: boolean;
  readonly pendingUserInput: PendingUserInput;
  readonly maxHeight: DerivedValue<number>;
  /** Kept by the screen, so a question put off reopens where it was. */
  readonly questionIndex: number;
  readonly onQuestionIndexChange: (index: number) => void;
  readonly onStopThread?: () => void;
  readonly cardCoverage: SharedValue<number>;
  readonly onInputFocusChange?: (focused: boolean) => void;
  readonly drafts: Record<string, PendingUserInputDraftAnswer>;
  readonly answers: Record<string, string | ReadonlyArray<string>> | null;
  readonly respondingUserInputId: RuntimeRequestId | null;
  /** False when the option could not be taken; the card then does not advance. */
  readonly onSelectOption: (
    requestId: RuntimeRequestId,
    question: ThreadUserInputQuestion,
    value: string,
  ) => boolean;
  readonly onChangeCustomAnswer: (
    requestId: RuntimeRequestId,
    questionId: string,
    customAnswer: string,
  ) => void;
  readonly onSubmit: () => Promise<unknown>;
  readonly onDismiss: () => Promise<unknown>;
}

function proseDirectionStyle(text: string, setDirection: TextDirection | undefined) {
  const direction = textDirection(text);
  return {
    ...(direction ? { direction, writingDirection: direction } : null),
    textAlign: (direction === "rtl") === (setDirection === "rtl") ? "left" : "right",
  } as const;
}

function QuestionText(props: {
  readonly markdown: string;
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly workspaceRoot: string | null;
  readonly setDirection: TextDirection | undefined;
  readonly preserveSoftBreaks?: boolean;
  /** The question itself; a long one stays at reading size. */
  readonly prominent?: boolean;
}) {
  const { nativeTextStyle } = useMarkdownPreviewStyles();
  const { fontSize, lineHeight } = useScaledTextRole("headline");
  const large =
    props.prominent === true && props.markdown.length <= 180 && !props.markdown.includes("\n");
  const markdown = useLiveThreadLinkLabels(props.markdown, props.environmentId);
  const navigation = useNavigation();
  const openPullRequest = useOpenPullRequest();
  const openLink = (href: string) => {
    const link = resolveMarkdownLinkPresentation(href);
    if (link.kind !== "file") {
      void openPullRequest(href);
      return;
    }
    const path = resolveFileLinkPath(
      props.workspaceRoot,
      link.path,
      appAtomRegistry.get(serverEnvironment.configValueAtom(props.environmentId))?.homeDirectory,
    );
    if (path === null) return;
    navigation.navigate("ThreadFile", {
      environmentId: String(props.environmentId),
      threadId: String(props.threadId),
      path: fileRoutePathSegments(
        resolveWorkspaceRelativeFilePath(props.workspaceRoot, path) ?? path,
      ),
      ...(link.line ? { line: String(link.line) } : {}),
    });
  };
  return (
    <SelectableMarkdownText
      markdown={markdown}
      textStyle={
        large
          ? {
              ...nativeTextStyle,
              fontSize,
              lineHeight,
              fontFamily: nativeTextStyle.headingFontFamily,
            }
          : nativeTextStyle
      }
      writingDirection={markdownProseDirection(markdown)}
      // Android's renderer aligns relative to each paragraph's direction.
      textAlign={
        Platform.OS === "android" ? undefined : props.setDirection === "rtl" ? "right" : "left"
      }
      onLinkPress={openLink}
      preserveSoftBreaks={props.preserveSoftBreaks}
    />
  );
}

export function PendingUserInputCard(props: PendingUserInputCardProps) {
  const gt = useGT();
  const { cardCoverage, drafts, maxHeight, pendingUserInput } = props;
  const { questions, requestId } = pendingUserInput;
  const questionIndex = Math.min(props.questionIndex, questions.length - 1);
  const question = questions[questionIndex];
  const isLastQuestion = questionIndex === questions.length - 1;
  const canRespond = pendingUserInput.responseCapability !== "not_resumable";
  const isResponding = props.respondingUserInputId === requestId;
  const responseDisabled = !canRespond || isResponding;
  const canAdvance =
    props.canOperateThread &&
    !responseDisabled &&
    question !== undefined &&
    (isLastQuestion
      ? props.answers !== null
      : buildPendingUserInputAnswers([question], drafts) !== null);
  const setDirection = markdownFieldsDirection(
    questions.flatMap((entry) => [
      entry.header,
      entry.question,
      ...entry.options.flatMap((option) => [option.label, option.description ?? ""]),
    ]),
  );

  const advance = useStableCallback(() => {
    if (!canAdvance) return;
    if (isLastQuestion) void props.onSubmit();
    else props.onQuestionIndexChange(questionIndex + 1);
  });
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAutoAdvance = () => {
    if (autoAdvanceTimer.current !== null) clearTimeout(autoAdvanceTimer.current);
    autoAdvanceTimer.current = null;
  };
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- clears the auto-advance timer when the card unmounts
  useEffect(
    () => () => {
      if (autoAdvanceTimer.current !== null) clearTimeout(autoAdvanceTimer.current);
    },
    [],
  );
  const selectOption = (value: string) => {
    if (!question || !props.onSelectOption(requestId, question, value) || question.multiSelect)
      return;
    clearAutoAdvance();
    // Long enough to see the check before the next question takes the card.
    autoAdvanceTimer.current = setTimeout(advance, AUTO_ADVANCE_MS);
  };

  // Android hit-tests inside the parent; its height is also the space the card takes below the feed.
  const androidBoundsStyle = useAnimatedStyle(() => ({ paddingTop: cardCoverage.value }));
  const overlayHeightStyle = useAnimatedStyle(() => ({ height: maxHeight.value }));
  if (!question) return null;
  return (
    <Animated.View
      className="relative"
      style={Platform.OS === "android" ? androidBoundsStyle : undefined}
    >
      <Animated.View
        pointerEvents="box-none"
        className="absolute inset-x-0 bottom-0 justify-end"
        style={overlayHeightStyle}
      >
        <ComposerRequest
          title={<T>Needs your answer</T>}
          detail={question.header.trim() === question.question.trim() ? null : question.header}
          position={questions.length > 1 ? `${questionIndex + 1}/${questions.length}` : undefined}
          maxHeight={maxHeight}
          // The card resizes with the keyboard every frame, so easing each sample would leave the
          // feed inset and floating controls trailing it.
          onLayout={(event) => cardCoverage.set(event.nativeEvent.layout.height)}
          onLater={() => {
            Keyboard.dismiss();
            postponeRequest(requestId);
          }}
          dismiss={
            pendingUserInput.dismissible
              ? {
                  label: gt`Dismiss question without answering`,
                  disabled: isResponding,
                  onDismiss: () => void props.onDismiss(),
                }
              : undefined
          }
        >
          {/* Keyed, so a new question starts at its top. */}
          <ScrollView
            key={question.id}
            bounces={false}
            className="min-h-0 shrink"
            contentContainerClassName="gap-3 pb-0.5"
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            {!canRespond ? (
              <Text className="font-sans text-sm leading-5 text-foreground-muted">
                <T>
                  The provider process for this request is no longer available. Interrupt or restart
                  the run to continue.
                </T>
              </Text>
            ) : null}
            <QuestionText
              prominent
              markdown={question.question}
              environmentId={props.environmentId}
              threadId={props.threadId}
              workspaceRoot={props.workspaceRoot}
              setDirection={setDirection}
              preserveSoftBreaks
            />
            {question.multiSelect ? (
              <Text textRole="footnote" className="text-foreground-secondary">
                <T>Select all that apply</T>
              </Text>
            ) : null}
            <View className="gap-2">
              {question.options.map((option, index) => {
                const optionValue = option.value ?? option.label.trim();
                const selected = isPendingUserInputOptionSelected(
                  question,
                  drafts[question.id],
                  optionValue,
                );
                const description =
                  option.description !== option.label ? option.description : undefined;
                return (
                  <View key={optionValue} className="gap-2">
                    <Pressable
                      accessibilityRole={question.multiSelect ? "checkbox" : "radio"}
                      accessibilityLabel={[option.label, description].filter(Boolean).join(", ")}
                      accessibilityState={{ checked: selected, disabled: responseDisabled }}
                      disabled={responseDisabled}
                      className={cn(
                        "min-h-14 flex-row items-center gap-3 rounded-2xl border-2 px-3 py-2.5 active:opacity-70",
                        selected
                          ? "border-primary bg-primary/18"
                          : "border-transparent bg-foreground/7",
                        responseDisabled && "opacity-45",
                      )}
                      onPress={() => selectOption(optionValue)}
                    >
                      <OptionMark selected={selected} number={index + 1} />
                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          textRole="body"
                          className="font-acvila-medium"
                          style={proseDirectionStyle(option.label, setDirection)}
                        >
                          {option.label}
                        </Text>
                        {description ? (
                          <Text
                            textRole="footnote"
                            className="text-foreground-secondary"
                            style={proseDirectionStyle(description, setDirection)}
                          >
                            {description}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                    {option.preview ? (
                      <View className="px-3 pb-1">
                        <QuestionText
                          markdown={option.preview}
                          environmentId={props.environmentId}
                          threadId={props.threadId}
                          workspaceRoot={props.workspaceRoot}
                          setDirection={setDirection}
                          preserveSoftBreaks
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </ScrollView>
          {question.allowCustomAnswer === false ? (
            <Text textRole="footnote" className="text-foreground-muted">
              {gt`Choose an option above`}
            </Text>
          ) : (
            <QuestionAttachments
              key={`${requestId}:${question.id}`}
              requestId={requestId}
              question={question}
              questions={questions}
              disabled={responseDisabled}
              value={drafts[question.id]?.customAnswer ?? ""}
              onChangeText={(value) => props.onChangeCustomAnswer(requestId, question.id, value)}
              onInputFocusChange={props.onInputFocusChange}
            />
          )}
          <View className="flex-row items-center gap-2">
            {questionIndex > 0 ? (
              <ControlPill
                accessibilityLabel={gt`Previous question`}
                icon="chevron.left"
                disabled={isResponding}
                onPress={() => {
                  clearAutoAdvance();
                  props.onQuestionIndexChange(questionIndex - 1);
                }}
              />
            ) : null}
            <View className="min-w-0 flex-1">
              <Button
                label={
                  isResponding
                    ? gt`Submitting...`
                    : !isLastQuestion
                      ? gt`Next question`
                      : questions.length > 1
                        ? gt`Submit answers`
                        : gt`Submit answer`
                }
                fullWidth
                tone={canAdvance ? "primary" : "secondary"}
                disabled={!canAdvance}
                onPress={() => {
                  clearAutoAdvance();
                  advance();
                }}
              />
            </View>
            {props.onStopThread ? (
              <ControlPill
                accessibilityLabel={gt({ context: "verb, stops the thread" })`Stop`}
                icon="stop.fill"
                variant="danger"
                disabled={!props.canOperateThread}
                onPress={props.onStopThread}
              />
            ) : null}
          </View>
          {!props.canOperateThread ? (
            <Text className="font-sans text-xs text-foreground-tertiary">
              <T>This connection cannot submit answers.</T>
            </Text>
          ) : null}
        </ComposerRequest>
      </Animated.View>
    </Animated.View>
  );
}

/** An option's number, which turns into a check once it is picked. */
function OptionMark(props: { readonly selected: boolean; readonly number: number }) {
  return (
    <View
      className={cn(
        "size-7 items-center justify-center rounded-lg",
        props.selected ? "bg-primary" : "bg-foreground/10",
      )}
    >
      {props.selected ? (
        <SymbolView
          name="checkmark"
          size={14}
          tintColorClassName="accent-primary-foreground"
          type="monochrome"
          weight="semibold"
        />
      ) : (
        <Text className="font-acvila-semibold text-xs tabular-nums text-foreground-secondary">
          {props.number}
        </Text>
      )}
    </View>
  );
}
