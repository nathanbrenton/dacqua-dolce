/**
 * Floating bubbles: a few related colours from the theme's accent.
 *
 * Plain TypeScript with no DOM access (tested in Node). Each bubble takes
 * one of three colours: the accent itself, or a neighbour either side of it
 * on the colour wheel. Lagoon Editorial's teal gives sea green and blue;
 * Culinary Atelier's brick gives plum and ochre. The neighbours keep the
 * accent's saturation and lightness, so a quiet theme stays quiet.
 */

export type Rgb = readonly [number, number, number];

/** How far the neighbouring colours turn from the accent, in degrees. */
export const HUE_TURN_DEGREES = 35;

/** Hue in degrees (0–360); saturation and lightness from 0 to 1. */
export function rgbToHsl(
  [red, green, blue]: Rgb,
): [number, number, number] {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;

  if (max === min) {
    return [0, 0, lightness];
  }

  const delta = max - min;
  const saturation = lightness > 0.5
    ? delta / (2 - max - min)
    : delta / (max + min);

  let sixths: number;

  if (max === r) {
    sixths = (g - b) / delta + (g < b ? 6 : 0);
  } else if (max === g) {
    sixths = (b - r) / delta + 2;
  } else {
    sixths = (r - g) / delta + 4;
  }

  return [sixths * 60, saturation, lightness];
}

export function hslToRgb(
  hue: number,
  saturation: number,
  lightness: number,
): Rgb {
  if (saturation === 0) {
    const grey = Math.round(lightness * 255);

    return [grey, grey, grey];
  }

  const turn = (((hue % 360) + 360) % 360) / 360;
  const high = lightness < 0.5
    ? lightness * (1 + saturation)
    : lightness + saturation - lightness * saturation;
  const low = 2 * lightness - high;

  function channel(offset: number): number {
    let t = turn + offset;

    if (t < 0) t += 1;
    if (t > 1) t -= 1;

    let value = low;

    if (t < 1 / 6) {
      value = low + (high - low) * 6 * t;
    } else if (t < 1 / 2) {
      value = high;
    } else if (t < 2 / 3) {
      value = low + (high - low) * (2 / 3 - t) * 6;
    }

    return Math.round(value * 255);
  }

  return [channel(1 / 3), channel(0), channel(-1 / 3)];
}

/** The accent, then its neighbour on each side of the colour wheel. */
export function bubblePalette(accent: Rgb): Rgb[] {
  const [hue, saturation, lightness] = rgbToHsl(accent);

  return [
    accent,
    hslToRgb(hue - HUE_TURN_DEGREES, saturation, lightness),
    hslToRgb(hue + HUE_TURN_DEGREES, saturation, lightness),
  ];
}
