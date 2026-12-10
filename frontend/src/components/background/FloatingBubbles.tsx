// Floating bubbles (Aesthetic Lab demo option): one fixed, decorative canvas
// behind the background logo on public pages. App.tsx decides where it shows.
// Drawing: ./bubbleCanvas.ts (motion model: ./bubbleField.ts; colours:
// ./bubblePalette.ts). The size styles are in ../../theme/floatingBubbles.ts.
// Styles: the "Floating bubbles" section at the end of src/styles.css.

import { useEffect, useRef } from "react";

import type { BubblePresetId } from "../../theme/floatingBubbles";
import { startFloatingBubbles } from "./bubbleCanvas";

type FloatingBubblesProps = {
  /** The size style picked in the footer-logo menu. */
  preset: BubblePresetId;
};

export function FloatingBubbles({ preset }: FloatingBubblesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (canvas === null) {
      return;
    }

    // Another style starts a new set of bubbles, which fades in.
    return startFloatingBubbles(canvas, preset);
  }, [preset]);

  return (
    <canvas
      ref={canvasRef}
      className="site-floating-bubbles"
      aria-hidden="true"
    />
  );
}
