import { cn } from "~/lib/utils";
import { observeVisibleAnimation } from "~/lib/visibleAnimation";

/** The three dots of someone typing. */
export function TypingDots({ still = false, small = false }: { still?: boolean; small?: boolean }) {
  return (
    <span
      ref={observeVisibleAnimation}
      className={cn("inline-flex shrink-0 items-center", small ? "gap-0.75" : "gap-1")}
      aria-hidden
    >
      {["", "[animation-delay:160ms]", "[animation-delay:320ms]"].map((delay) => (
        <span
          key={delay}
          className={cn(
            "rounded-full bg-current",
            small ? "size-1" : "size-1.75",
            !still && "chat-typing-dot",
            delay,
          )}
        />
      ))}
    </span>
  );
}
