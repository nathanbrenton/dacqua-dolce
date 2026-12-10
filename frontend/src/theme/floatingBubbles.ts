/** Floating bubbles: local, display-only Aesthetic Lab preference (off by default). */
export const BUBBLE_STYLES = [
  { id: "off", label: "Off" },
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "extra-large", label: "Extra-large" },
] as const;

export type BubbleStyleId = (typeof BUBBLE_STYLES)[number]["id"];

/** A style that draws bubbles: every style except Off. */
export type BubblePresetId = Exclude<BubbleStyleId, "off">;

export const BUBBLE_STYLE_STORAGE_KEY = "dacqua-dolce-floating-bubbles-v1";
export const DEFAULT_BUBBLE_STYLE: BubbleStyleId = "off";

export function isBubbleStyleId(value: string): value is BubbleStyleId {
  return BUBBLE_STYLES.some((style) => style.id === value);
}

/** The saved style, or Off when there is none or storage can't be read. */
export function readBubbleStyle(
  storage: Pick<Storage, "getItem"> | null,
): BubbleStyleId {
  try {
    const stored = storage?.getItem(BUBBLE_STYLE_STORAGE_KEY) ?? null;

    return stored !== null && isBubbleStyleId(stored)
      ? stored
      : DEFAULT_BUBBLE_STYLE;
  } catch {
    return DEFAULT_BUBBLE_STYLE;
  }
}

export function getInitialBubbleStyle(): BubbleStyleId {
  try {
    return readBubbleStyle(window.localStorage);
  } catch {
    // Reading window.localStorage itself throws when storage is blocked.
    return DEFAULT_BUBBLE_STYLE;
  }
}

export function saveBubbleStyle(style: BubbleStyleId): void {
  try {
    window.localStorage.setItem(BUBBLE_STYLE_STORAGE_KEY, style);
  } catch {
    // The menu still works for the current page when storage is blocked.
  }
}
