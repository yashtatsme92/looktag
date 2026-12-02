import { create } from "zustand";

export type FeedbackSource = "you" | "footer";

type FeedbackUi = {
  open: boolean;
  source: FeedbackSource;
  show: (source: FeedbackSource) => void;
  hide: () => void;
};

export const useFeedback = create<FeedbackUi>((set) => ({
  open: false,
  source: "you",
  show: (source) => set({ open: true, source }),
  hide: () => set({ open: false }),
}));
