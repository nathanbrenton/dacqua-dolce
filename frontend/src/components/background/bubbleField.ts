/**
 * Floating bubbles: the motion model (Aesthetic Lab demo option).
 *
 * Plain TypeScript with no DOM access, so tests/floating-bubbles.test.mjs can
 * run it in Node. bubbleCanvas.ts draws the result. Units are CSS pixels and
 * seconds.
 *
 * Bubbles rise from below the window to above it, swaying gently from side to
 * side. Bigger bubbles rise faster and sway more, as they do in water. Speed
 * and sway follow a bubble's place in its style's size range, so every size
 * style in the menu moves the same way.
 */
import type { BubblePresetId } from "../../theme/floatingBubbles";

export type SizeRange = {
  /** CSS pixels across. Most bubbles are near the smallest size. */
  smallest: number;
  /** CSS pixels across. Few bubbles reach it. */
  largest: number;
};

/** Sizes for each style in the footer-logo menu. Small ones are barely more than dots. */
export const BUBBLE_SIZES: Record<BubblePresetId, SizeRange> = {
  small: { smallest: 3, largest: 6 },
  medium: { smallest: 4, largest: 14 },
  "extra-large": { smallest: 4, largest: 28 },
};

/** Seconds a bubble takes to rise the height of the window. */
export const QUICKEST_RISE_SECONDS = 30;
export const SLOWEST_RISE_SECONDS = 60;

export const DESKTOP_BUBBLE_COUNT = 30;
export const PHONE_BUBBLE_COUNT = 15;

/**
 * A window is phone-sized when its shorter side is narrower than this, in
 * either orientation (an iPhone 15 is 393 × 852). Tablets and computers are
 * wider.
 */
export const PHONE_SHORT_SIDE_LIMIT = 560;

export type FieldSize = {
  width: number;
  height: number;
};

export type Bubble = {
  /** Size across, in CSS pixels. Fixed for the bubble's whole life. */
  diameter: number;
  /**
   * Where that size sits in its style's range: 0 for the smallest, 1 for
   * the largest. It sets the bubble's speed and sway, and how strongly it
   * shows.
   */
  share: number;
  /** The line the bubble sways around, measured from the left edge. */
  lane: number;
  /** Height of the bubble's centre from the top; it falls as the bubble rises. */
  y: number;
  /** Seconds this bubble takes to rise the height of the window. */
  riseSeconds: number;
  /** Furthest the bubble sways from its lane, in CSS pixels. */
  sway: number;
  /** Seconds for one full sway, left and back. */
  swayPeriod: number;
  /** Where in its sway the bubble starts, in radians. */
  swayPhase: number;
};

/** Returns a number from 0 up to (not including) 1, like Math.random. */
export type RandomSource = () => number;

export function isPhoneSized(size: FieldSize): boolean {
  return Math.min(size.width, size.height) < PHONE_SHORT_SIDE_LIMIT;
}

export function bubbleCountFor(size: FieldSize): number {
  return isPhoneSized(size) ? PHONE_BUBBLE_COUNT : DESKTOP_BUBBLE_COUNT;
}

function between(
  random: RandomSource,
  low: number,
  high: number,
): number {
  return low + (high - low) * random();
}

/** Raising the random number to a power leans the sizes towards small. */
export function pickShare(random: RandomSource): number {
  return random() ** 2.2;
}

export function diameterFor(
  share: number,
  sizes: SizeRange,
): number {
  return sizes.smallest
    + (sizes.largest - sizes.smallest) * share;
}

/** Bigger bubbles rise faster, give or take a little. */
export function riseSecondsFor(
  share: number,
  random: RandomSource,
): number {
  const bySize = SLOWEST_RISE_SECONDS
    - (SLOWEST_RISE_SECONDS - QUICKEST_RISE_SECONDS) * share;
  const varied = bySize * between(random, 0.88, 1.12);

  return Math.min(
    SLOWEST_RISE_SECONDS,
    Math.max(QUICKEST_RISE_SECONDS, varied),
  );
}

/** Gives a bubble a new lane, speed and sway for its next trip up. */
function startTrip(
  bubble: Bubble,
  size: FieldSize,
  random: RandomSource,
): void {
  bubble.lane = between(random, 0, size.width);
  bubble.riseSeconds = riseSecondsFor(bubble.share, random);
  bubble.sway = (2 + 12 * bubble.share) * between(random, 0.6, 1);
  bubble.swayPeriod = between(random, 5, 9);
  bubble.swayPhase = between(random, 0, Math.PI * 2);
}

/**
 * "anywhere" places the bubble somewhere in the window, so a new field fills
 * the window at once. "below" places it under the bottom edge, so it rises
 * into view instead of appearing.
 */
export function createBubble(
  size: FieldSize,
  sizes: SizeRange,
  random: RandomSource,
  placement: "anywhere" | "below",
): Bubble {
  const share = pickShare(random);
  const bubble: Bubble = {
    diameter: diameterFor(share, sizes),
    share,
    lane: 0,
    y: 0,
    riseSeconds: SLOWEST_RISE_SECONDS,
    sway: 0,
    swayPeriod: 1,
    swayPhase: 0,
  };

  startTrip(bubble, size, random);

  bubble.y = placement === "anywhere"
    ? between(random, 0, size.height)
    : size.height + bubble.diameter / 2
      + between(random, 0, size.height);

  return bubble;
}

export function createField(
  size: FieldSize,
  sizes: SizeRange,
  random: RandomSource = Math.random,
): Bubble[] {
  return Array.from(
    { length: bubbleCountFor(size) },
    () => createBubble(size, sizes, random, "anywhere"),
  );
}

/**
 * Moves every bubble up by `seconds` of travel. A bubble that has risen
 * past the top of the window starts again just below the bottom, in a new
 * lane.
 */
export function advanceField(
  field: Bubble[],
  size: FieldSize,
  seconds: number,
  random: RandomSource = Math.random,
): void {
  for (const bubble of field) {
    bubble.y -= (size.height / bubble.riseSeconds) * seconds;

    const radius = bubble.diameter / 2;

    if (bubble.y < -radius) {
      startTrip(bubble, size, random);
      bubble.y = size.height + radius;
    }
  }
}

/**
 * How far the bubble is from its lane at `seconds` on the animation clock.
 * Two slow waves are mixed so the path doesn't look mechanical; the result
 * never exceeds `bubble.sway`.
 */
export function swayOffset(
  bubble: Bubble,
  seconds: number,
): number {
  const angle = (seconds / bubble.swayPeriod) * Math.PI * 2
    + bubble.swayPhase;

  return bubble.sway
    * (Math.sin(angle) + 0.3 * Math.sin(angle * 2.7 + 1.3))
    / 1.3;
}

/**
 * Keeps the field in step with a new window size (a rotated phone, a resized
 * window). Positions scale with the window, and the number of bubbles
 * follows the new size; added bubbles rise into view from below.
 */
export function resizeField(
  field: Bubble[],
  from: FieldSize,
  to: FieldSize,
  sizes: SizeRange,
  random: RandomSource = Math.random,
): void {
  const across = from.width > 0 ? to.width / from.width : 1;
  const down = from.height > 0 ? to.height / from.height : 1;

  for (const bubble of field) {
    bubble.lane *= across;
    bubble.y *= down;
  }

  const wanted = bubbleCountFor(to);

  if (field.length > wanted) {
    field.length = wanted;
  }

  while (field.length < wanted) {
    field.push(createBubble(to, sizes, random, "below"));
  }
}
