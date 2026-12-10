/**
 * Floating bubbles: draws the field from bubbleField.ts on one fixed canvas
 * behind the background logo (Aesthetic Lab demo option).
 *
 * - Each bubble is painted once into its own small sprite: a see-through
 *   body, a soft rim and a highlight. Bubbles too small for a rim to show
 *   are painted as soft specks instead. A frame only clears the canvas and
 *   copies the sprites, so it stays cheap on phones.
 * - Colours come from the theme, through the canvas's CSS custom properties
 *   (--bubble-rim and --bubble-glint, in the "Floating bubbles" section of
 *   styles.css). Each bubble takes the rim colour or one of its two
 *   neighbours on the colour wheel (bubblePalette.ts). The colours are read
 *   again whenever the theme or appearance changes.
 * - Bubbles are faint on purpose, and the smaller they are, the fainter.
 * - Nothing is drawn while the tab is hidden. When the visitor prefers
 *   reduced motion, one still frame is drawn instead of an animation.
 * - Every screen gets at most 30 frames a second: a bubble moves about a
 *   pixel per frame at that rate, so more frames would cost battery without
 *   looking smoother. No window draws more than 2 device pixels per CSS
 *   pixel (iPhones have 3).
 */
import type { BubblePresetId } from "../../theme/floatingBubbles";
import {
  advanceField,
  type Bubble,
  BUBBLE_SIZES,
  createField,
  type FieldSize,
  resizeField,
  swayOffset,
} from "./bubbleField";
import {
  bubblePalette,
  type Rgb,
} from "./bubblePalette";

const MAX_PIXEL_SCALE = 2;
const FRAMES_PER_SECOND = 30;

/** Allows for timer jitter, so a 60 Hz screen draws exactly every other frame. */
const FRAME_JITTER_MS = 4;

/** Bubbles fade in over this long when a style is picked or a page opens. */
const FADE_IN_SECONDS = 1.2;

/** After a stall (a busy page, a laptop waking up), bubbles carry on rather than jump. */
const LONGEST_STEP_SECONDS = 0.1;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Used if the CSS colours can't be read: Lagoon Editorial's accent, and white. */
const FALLBACK_RIM: Rgb = [8, 124, 130];
const FALLBACK_GLINT: Rgb = [255, 255, 255];

/**
 * Which palette colour each bubble takes, by its place in the field: half
 * get the rim colour itself, a quarter each one of its neighbours.
 */
const TINT_ORDER = [0, 1, 0, 2];

/** The smallest bubble of a style shows at this strength, the largest in full. */
const FAINTEST_STRENGTH = 0.5;

/** Up to this many device pixels across, a bubble is too small for a rim and highlight, so it is painted as a speck. */
const SPECK_PIXELS = 6;

/** From this many device pixels across, a bubble is painted in full. Sizes between blend the two looks. */
const FULL_BUBBLE_PIXELS = 16;

/**
 * The body's opacity from the middle (0) to the edge (1), for a full bubble
 * and for a speck: [where, bubble, speck]. A bubble is clear in the middle,
 * with colour gathering into a thin rim; a speck is a soft dot.
 */
const BODY_STOPS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0.5],
  [0.6, 0.02, 0.45],
  [0.8, 0.06, 0.32],
  [0.9, 0.22, 0.2],
  [0.955, 0.5, 0.1],
  [1, 0, 0],
];

function rgba(
  [red, green, blue]: Rgb,
  alpha: number,
): string {
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function sameColour(first: Rgb, second: Rgb): boolean {
  return first[0] === second[0]
    && first[1] === second[1]
    && first[2] === second[2];
}

/**
 * Turns a CSS colour into red, green and blue. A canvas normalises any
 * colour it is given to "#rrggbb" or "rgba(r, g, b, a)", which is easy to
 * read back.
 */
function readColour(
  value: string,
  scratch: CanvasRenderingContext2D | null,
  fallback: Rgb,
): Rgb {
  const colour = value.trim();

  if (
    scratch === null
    || colour === ""
    || !CSS.supports("color", colour)
  ) {
    return fallback;
  }

  scratch.fillStyle = colour;

  const normal = String(scratch.fillStyle);
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(normal);

  if (hex !== null) {
    return [
      Number.parseInt(hex[1], 16),
      Number.parseInt(hex[2], 16),
      Number.parseInt(hex[3], 16),
    ];
  }

  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(normal);

  return rgb === null
    ? fallback
    : [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
}

/**
 * A soft, stretched highlight centred on (x, y), lying along the bubble's
 * curve.
 */
function paintGlint(
  pen: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  squash: number,
  glint: Rgb,
  strength: number,
): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(-Math.PI / 4);
  pen.scale(1, squash);

  const glow = pen.createRadialGradient(0, 0, 0, 0, 0, length);
  glow.addColorStop(0, rgba(glint, strength));
  glow.addColorStop(1, rgba(glint, 0));

  pen.fillStyle = glow;
  pen.beginPath();
  pen.arc(0, 0, length, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
}

/**
 * Paints one bubble, `across` device pixels wide, into its own canvas.
 * `strength` (0 to 1) scales how strongly all of it shows.
 */
function paintBubble(
  sprite: HTMLCanvasElement,
  across: number,
  colour: Rgb,
  glint: Rgb,
  strength: number,
): void {
  // A spare pixel on each side, so the soft edge isn't clipped.
  const side = Math.ceil(across) + 2;

  // Resizing a canvas also clears it.
  sprite.width = side;
  sprite.height = side;

  const pen = sprite.getContext("2d");

  if (pen === null) {
    return;
  }

  const middle = side / 2;
  const radius = across / 2;
  // 1 for a speck, 0 for a full bubble.
  const speck = Math.min(
    1,
    Math.max(
      0,
      (FULL_BUBBLE_PIXELS - across)
        / (FULL_BUBBLE_PIXELS - SPECK_PIXELS),
    ),
  );

  pen.globalAlpha = strength;

  const body = pen.createRadialGradient(
    middle,
    middle,
    0,
    middle,
    middle,
    radius,
  );

  for (const [where, bubbleAlpha, speckAlpha] of BODY_STOPS) {
    body.addColorStop(
      where,
      rgba(colour, bubbleAlpha + (speckAlpha - bubbleAlpha) * speck),
    );
  }

  pen.fillStyle = body;
  pen.beginPath();
  pen.arc(middle, middle, radius, 0, Math.PI * 2);
  pen.fill();

  // Specks are too small for a highlight.
  const shine = 1 - speck;

  if (shine === 0) {
    return;
  }

  // Light from the upper left, and a faint reflection opposite it.
  paintGlint(
    pen,
    middle - radius * 0.4,
    middle - radius * 0.42,
    radius * 0.36,
    0.45,
    glint,
    0.75 * shine,
  );
  paintGlint(
    pen,
    middle + radius * 0.42,
    middle + radius * 0.44,
    radius * 0.2,
    0.6,
    glint,
    0.3 * shine,
  );
}

/** Safari holds on to a canvas's memory until it is resized to nothing. */
function release(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function currentPixelScale(): number {
  return Math.min(
    window.devicePixelRatio || 1,
    MAX_PIXEL_SCALE,
  );
}

/**
 * Starts bubbles of the given size style on `canvas`. Returns a function
 * that stops them and frees their memory.
 */
export function startFloatingBubbles(
  canvas: HTMLCanvasElement,
  preset: BubblePresetId,
): () => void {
  const canvasContext = canvas.getContext("2d");

  if (canvasContext === null) {
    return () => undefined;
  }

  const context: CanvasRenderingContext2D = canvasContext;
  const sizes = BUBBLE_SIZES[preset];
  const scratch = document
    .createElement("canvas")
    .getContext("2d");
  const reducedMotion = window.matchMedia(
    REDUCED_MOTION_QUERY,
  );
  const sprites: HTMLCanvasElement[] = [];

  let size: FieldSize = { width: 0, height: 0 };
  let pixelScale = 0;
  let field: Bubble[] = [];
  let rim = FALLBACK_RIM;
  let glint = FALLBACK_GLINT;
  let palette = bubblePalette(rim);
  let frameRequest = 0;
  let lastFrameAt: number | null = null;

  // Seconds of animation so far. It drives the sway and stops while paused.
  let clock = 0;
  let fade = 0;

  function readColours(): boolean {
    const style = getComputedStyle(canvas);
    const nextRim = readColour(
      style.getPropertyValue("--bubble-rim"),
      scratch,
      FALLBACK_RIM,
    );
    const nextGlint = readColour(
      style.getPropertyValue("--bubble-glint"),
      scratch,
      FALLBACK_GLINT,
    );
    const changed = !sameColour(nextRim, rim)
      || !sameColour(nextGlint, glint);

    rim = nextRim;
    glint = nextGlint;
    palette = bubblePalette(rim);

    return changed;
  }

  function paintSprites(): void {
    while (sprites.length > field.length) {
      const spare = sprites.pop();

      if (spare !== undefined) {
        release(spare);
      }
    }

    for (let index = 0; index < field.length; index += 1) {
      if (index === sprites.length) {
        sprites.push(document.createElement("canvas"));
      }

      const bubble = field[index];

      paintBubble(
        sprites[index],
        bubble.diameter * pixelScale,
        palette[TINT_ORDER[index % TINT_ORDER.length]],
        glint,
        FAINTEST_STRENGTH + (1 - FAINTEST_STRENGTH) * bubble.share,
      );
    }
  }

  /**
   * Matches the canvas to its CSS size and the screen's sharpness. Returns
   * whether anything changed (a change also clears the canvas).
   */
  function measure(): boolean {
    const box = canvas.getBoundingClientRect();
    const next: FieldSize = {
      width: Math.max(1, Math.round(box.width)),
      height: Math.max(1, Math.round(box.height)),
    };
    const nextScale = currentPixelScale();

    if (
      next.width === size.width
      && next.height === size.height
      && nextScale === pixelScale
    ) {
      return false;
    }

    if (field.length === 0) {
      field = createField(next, sizes);
    } else {
      resizeField(field, size, next, sizes);
    }

    size = next;
    pixelScale = nextScale;
    canvas.width = Math.round(size.width * pixelScale);
    canvas.height = Math.round(size.height * pixelScale);
    paintSprites();

    return true;
  }

  function paintFrame(): void {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.globalAlpha = Math.min(1, fade / FADE_IN_SECONDS);

    for (let index = 0; index < field.length; index += 1) {
      const bubble = field[index];
      const sprite = sprites[index];
      const half = sprite.width / 2;
      const left = (bubble.lane + swayOffset(bubble, clock))
        * pixelScale - half;
      const top = bubble.y * pixelScale - half;

      if (top < canvas.height && top + sprite.height > 0) {
        context.drawImage(sprite, left, top);
      }
    }

    context.globalAlpha = 1;
  }

  function onFrame(now: number): void {
    frameRequest = window.requestAnimationFrame(onFrame);

    // The window moved to a screen with a different pixel density.
    if (currentPixelScale() !== pixelScale) {
      measure();
    }

    if (lastFrameAt === null) {
      lastFrameAt = now;
      paintFrame();
      return;
    }

    const elapsed = now - lastFrameAt;

    // Slow bubbles look smooth at this rate, for a fraction of the work.
    if (elapsed < 1000 / FRAMES_PER_SECOND - FRAME_JITTER_MS) {
      return;
    }

    const seconds = Math.min(
      elapsed / 1000,
      LONGEST_STEP_SECONDS,
    );

    lastFrameAt = now;
    clock += seconds;
    fade += seconds;
    advanceField(field, size, seconds);
    paintFrame();
  }

  function play(): void {
    if (frameRequest === 0) {
      lastFrameAt = null;
      frameRequest = window.requestAnimationFrame(onFrame);
    }
  }

  function pause(): void {
    if (frameRequest !== 0) {
      window.cancelAnimationFrame(frameRequest);
      frameRequest = 0;
    }
  }

  /** Animates only while the tab is visible and the visitor accepts motion. */
  function followSettings(): void {
    if (document.visibilityState === "hidden") {
      pause();
      return;
    }

    if (reducedMotion.matches) {
      pause();
      // A still frame shows in full straight away.
      fade = FADE_IN_SECONDS;
      paintFrame();
      return;
    }

    play();
  }

  // A paused canvas has to be redrawn here; a running one redraws itself.
  const resizeObserver = new ResizeObserver(() => {
    if (measure() && frameRequest === 0) {
      paintFrame();
    }
  });

  const themeObserver = new MutationObserver(() => {
    if (readColours()) {
      paintSprites();

      if (frameRequest === 0) {
        paintFrame();
      }
    }
  });

  readColours();
  measure();
  resizeObserver.observe(canvas);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-appearance"],
  });
  document.addEventListener("visibilitychange", followSettings);
  reducedMotion.addEventListener("change", followSettings);
  followSettings();

  return () => {
    pause();
    resizeObserver.disconnect();
    themeObserver.disconnect();
    document.removeEventListener("visibilitychange", followSettings);
    reducedMotion.removeEventListener("change", followSettings);

    for (const sprite of sprites) {
      release(sprite);
    }

    sprites.length = 0;
    release(canvas);
  };
}
