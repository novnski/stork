import type { RunId } from "@novnski/contracts/baseSchemas";
import { create } from "zustand";

export type ActivityPanelTab = "activity" | "library";

interface ChatActivityHighlightState {
  hoveredRunId: RunId | null;
  focusedRunId: RunId | null;
  focusSequence: number;
  activeTab: ActivityPanelTab;
  setHoveredRunId: (runId: RunId | null) => void;
  focusRun: (runId: RunId | null, tab?: ActivityPanelTab) => void;
  setActiveTab: (tab: ActivityPanelTab) => void;
}

export const useChatActivityHighlightStore = create<ChatActivityHighlightState>((set) => ({
  hoveredRunId: null,
  focusedRunId: null,
  focusSequence: 0,
  activeTab: "activity",
  setHoveredRunId: (hoveredRunId) =>
    set((state) => (state.hoveredRunId === hoveredRunId ? state : { hoveredRunId })),
  focusRun: (focusedRunId, tab) =>
    set((state) => ({
      focusedRunId,
      focusSequence: state.focusSequence + 1,
      ...(tab === undefined ? {} : { activeTab: tab }),
    })),
  setActiveTab: (activeTab) =>
    set((state) => (state.activeTab === activeTab ? state : { activeTab })),
}));
