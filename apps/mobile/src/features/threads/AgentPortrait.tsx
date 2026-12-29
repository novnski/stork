import { Image } from "react-native";

const images = [
  require("@novnski/client-runtime/agent-avatars/mountains.png"),
  require("@novnski/client-runtime/agent-avatars/sunset.png"),
  require("@novnski/client-runtime/agent-avatars/lake.png"),
];

export function AgentPortrait({ portrait, overlap }: { portrait: number; overlap?: boolean }) {
  return (
    <Image
      accessible={false}
      source={images[portrait]}
      style={{ width: 20, height: 20, marginStart: overlap ? -6 : 0 }}
    />
  );
}
