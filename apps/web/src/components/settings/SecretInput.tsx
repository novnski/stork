import { useRef } from "react";
import { InlineButton } from "../ui/button";
import { useGT } from "gt-react";

import { cn } from "~/lib/utils";

import { DraftInput, type DraftInputProps } from "../ui/draft-input";
import { Input, type InputProps } from "../ui/input";

type SecretInputProps = Omit<InputProps, "type" | "autoComplete" | "defaultValue" | "value"> & {
  /** Pass only the replacement draft as `value`. */
  readonly configured?: boolean;
  readonly value: string;
  readonly onCommit?: DraftInputProps["onCommit"];
};

export function SecretInput({
  configured = false,
  placeholder,
  onCommit,
  ...props
}: SecretInputProps) {
  const gt = useGT();
  const field = useRef<HTMLDivElement>(null);
  // Masked with CSS instead of type="password", as storkchat does, so browsers and password managers
  // do not offer to save an API key as a site password. The placeholder stays readable.
  const shared = {
    ...props,
    type: "text" as const,
    autoComplete: "off",
    spellCheck: false,
    autoCapitalize: "off",
    autoCorrect: "off",
    "data-1p-ignore": true,
    "data-lpignore": "true",
    "data-bwignore": true,
    className: cn(
      "[&:has(input:not(:placeholder-shown))]:[-webkit-text-security:disc] [&:has(input:not(:placeholder-shown))]:[text-security:disc]",
      props.className,
    ),
    placeholder: configured
      ? gt`Stored secret, enter a new value to replace`
      : (placeholder ?? gt`Not set`),
  };
  const control = onCommit ? (
    <DraftInput
      {...shared}
      onCommit={(next) => {
        if (configured && next.trim() === "") return;
        onCommit(next);
      }}
    />
  ) : (
    <Input {...shared} />
  );
  if (!configured) return control;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1" ref={field}>
      {control}
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
        <span>{gt`Stored separately`}</span>
        {!props.readOnly ? (
          <InlineButton
            disabled={props.disabled}
            onClick={() => field.current?.querySelector("input")?.focus()}
          >{gt`Replace`}</InlineButton>
        ) : null}
      </div>
    </div>
  );
}
