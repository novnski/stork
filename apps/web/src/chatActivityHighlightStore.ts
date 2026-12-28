import type { RunId } from "@novnski/contracts/baseSchemas";
import { createContext, type ReactNode } from "react";
import { create } from "zustand";

export const ActivityDetailsContext = createContext<ReactNode>(null);
export type ActivityPanelTab = "activity" | "library" | "details";

interface ChatActivityHighlightState {
  focusedRunId: RunId | null;
  focusSequence: number;
  activeTab: ActivityPanelTab;
  focusRun: (runId: RunId | null, tab?: ActivityPanelTab) => void;
  setActiveTab: (tab: ActivityPanelTab) => void;
}

export const useChatActivityHighlightStore = create<ChatActivityHighlightState>((set) => ({
  focusedRunId: null,
  focusSequence: 0,
  activeTab: "details",
  focusRun: (focusedRunId, tab) =>
    set((state) => ({
      focusedRunId,
      focusSequence: state.focusSequence + 1,
      activeTab: tab ?? (focusedRunId ? "activity" : "details"),
    })),
  setActiveTab: (activeTab) =>
    set((state) => (state.activeTab === activeTab ? state : { activeTab, focusedRunId: null })),
}));
