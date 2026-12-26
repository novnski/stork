import { AudioPlayer, type AudioPlayerStatus } from "app-acvilauikit";

export type { AudioPlayerStatus };

export function createAudioPlayer(): AudioPlayer {
  return new AudioPlayer();
}
