import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function StorkWordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 100.8 / 58.4;
  return (
    <Svg
      accessibilityLabel="Stork"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="13.6 35.6 100.8 58.4"
    >
      <ThemedPath
        d="M36.3 94C31.5 94 27.0 93.2 22.9 91.7C18.8 90.1 15.7 88.0 13.6 85.4L20.1 75.7C22.0 77.7 24.4 79.4 27.3 80.7C30.2 81.9 33.3 82.6 36.6 82.6C40.1 82.6 42.7 82.0 44.4 80.8C46.1 79.6 46.9 78.0 46.9 76.1C46.9 74.3 46.2 72.9 44.7 71.9C43.3 70.9 40.5 70.0 36.4 69.2L31.6 68.2C26.0 67.1 21.8 65.2 18.9 62.6C16.1 59.9 14.7 56.3 14.7 51.8C14.7 48.6 15.6 45.8 17.4 43.3C19.2 40.8 21.8 38.9 25.1 37.6C28.4 36.2 32.2 35.6 36.6 35.6C40.9 35.6 44.9 36.3 48.5 37.7C52.1 39.1 55.0 41.0 57.1 43.4L50.8 52.8C48.9 50.9 46.7 49.5 44.2 48.5C41.7 47.4 39.1 46.9 36.3 46.9C33.3 46.9 30.9 47.4 29.3 48.4C27.7 49.4 26.9 50.8 26.9 52.6C26.9 54.2 27.6 55.5 29.0 56.4C30.4 57.3 33.0 58.1 36.8 58.9L41.6 59.9C47.5 61.1 51.9 63.0 54.8 65.6C57.7 68.2 59.2 71.8 59.2 76.3C59.2 79.8 58.2 82.9 56.3 85.6C54.4 88.3 51.7 90.4 48.2 91.8C44.7 93.3 40.7 94 36.3 94ZM67.0 93V37H79.9V61.1L99.1 37H113.4L92.2 63.2L114.4 93H99.7L83.5 70.6L79.9 74.9V93H67.0Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
