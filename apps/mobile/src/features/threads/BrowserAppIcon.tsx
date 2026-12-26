import { ICONS } from "@novnski/icons/data";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedSvg = withUniwind(Svg);

export function BrowserAppIcon(props: {
  readonly size: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  return (
    <ThemedSvg
      width={props.size}
      height={props.size}
      viewBox="0 0 20 20"
      fill="none"
      color={props.color}
      colorClassName={props.colorClassName}
      accessible={false}
    >
      {ICONS.OaiWebBrowserCursor.paths.map((path) => (
        <Path key={path.d} d={path.d} fill="currentColor" />
      ))}
    </ThemedSvg>
  );
}
