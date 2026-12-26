import { ICONS, type AcvilaIconDefinition, type AcvilaIconPath } from "@novnski/icons/data";
import {
  MATERIAL_TO_ICON,
  SYMBOL_TO_ICON,
  resolveSymbolIcon,
  type AcvilaMaterialIconName,
  type AcvilaSymbolName,
  type SymbolIconRef,
} from "@novnski/icons/symbols";
import type { SFSymbol, SymbolViewProps } from "expo-symbols";
import { Platform, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

export type { SFSymbol } from "expo-symbols";

export type AppSymbolName =
  | AcvilaSymbolName
  | {
      ios: SFSymbol;
      android: AcvilaMaterialIconName;
    };

export type AppSymbolViewProps = Omit<SymbolViewProps, "name"> & { name: AppSymbolName };

const SYMBOL_LOOKUP: Readonly<Record<string, SymbolIconRef>> = SYMBOL_TO_ICON;
const MATERIAL_LOOKUP: Readonly<Record<string, SymbolIconRef>> = MATERIAL_TO_ICON;

export function isAppSymbolName(name: string): name is Extract<AppSymbolName, string> {
  return Object.prototype.hasOwnProperty.call(SYMBOL_TO_ICON, name);
}

function resolveAppSymbolIcon(name: AppSymbolName): SymbolIconRef | undefined {
  if (typeof name === "string") {
    return SYMBOL_LOOKUP[name] ?? resolveSymbolIcon(name);
  }
  if (Platform.OS === "android") {
    return MATERIAL_LOOKUP[name.android] ?? SYMBOL_LOOKUP[name.ios];
  }
  return SYMBOL_LOOKUP[name.ios] ?? MATERIAL_LOOKUP[name.android];
}

function AppSymbolView(props: AppSymbolViewProps) {
  const ref = resolveAppSymbolIcon(props.name);
  if (!ref) {
    return props.fallback ?? null;
  }

  const def: AcvilaIconDefinition = ICONS[ref.key];
  const paths: ReadonlyArray<AcvilaIconPath> =
    ref.filled && def.filledPaths ? def.filledPaths : def.paths;
  const size = props.size ?? 24;
  const color = props.tintColor ?? "currentColor";

  // react-native-svg applies style.transform to its inner path around (0,0), so a
  // rotated icon draws outside its box. Transform a wrapping View instead.
  const transformed = StyleSheet.flatten(props.style)?.transform !== undefined;
  const icon = (
    <Svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      color={props.tintColor}
      accessibilityLabel={props.accessibilityLabel}
      testID={props.testID}
      style={transformed ? undefined : props.style}
    >
      {paths.map((path) => (
        <Path
          key={path.d}
          d={path.d}
          fill={path.fill === "none" ? "none" : color}
          fillRule={path.fillRule}
          stroke={path.stroke === "currentColor" ? color : undefined}
          strokeWidth={path.stroke === "currentColor" ? (path.strokeWidth ?? 1.33) : undefined}
          strokeLinecap={path.strokeLinecap}
          strokeLinejoin={path.strokeLinejoin}
          opacity={path.opacity}
        />
      ))}
    </Svg>
  );
  return transformed ? <View style={props.style}>{icon}</View> : icon;
}

export const SymbolView = withUniwind(AppSymbolView);
