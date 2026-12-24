import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function StorkWordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 96 / 70;
  return (
    <Svg
      accessibilityLabel="Acvila"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="16 24 96 70"
    >
      <ThemedPath
        d="M112 42C104 45 99 47 94 47C94 64 81 79 62 84L24 94C36 81 44 71 48 62L16 56C29 48 43 44 56 44L28 24C49 27 67 34 79 44C83 34 90 30 98 31C105 32 109 36 112 42Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
