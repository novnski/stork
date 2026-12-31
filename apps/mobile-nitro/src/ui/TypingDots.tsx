import { View } from "nitro-ui-renderer";

import { Shimmer } from "./Shimmer.tsx";

const DOTS = { flexDirection: "row", alignItems: "center", gap: 4 } as const;
const DOT = { width: 7, height: 7 } as const;
const SMALL_DOTS = { flexDirection: "row", alignItems: "center", gap: 3 } as const;
const SMALL_DOT = { width: 4, height: 4 } as const;

/** The three dots of someone typing. */
export function TypingDots(props: {
  readonly color: string;
  readonly highlight: string;
  readonly still?: boolean;
  readonly small?: boolean;
}) {
  const dots = (color: string) => (
    <View layout={props.small ? SMALL_DOTS : DOTS}>
      {[0, 1, 2].map((dot) => (
        <View
          key={dot}
          layout={props.small ? SMALL_DOT : DOT}
          style={{ background: color, cornerRadius: props.small ? 2 : 3.5 }}
        />
      ))}
    </View>
  );
  return (
    <Shimmer active={!props.still} base={dots(props.color)} highlight={dots(props.highlight)} />
  );
}
