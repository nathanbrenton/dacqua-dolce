/** Floating bubbles (Aesthetic Lab demo option): sizes, motion, colours, the menu, layering and pause rules. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  advanceField,
  BUBBLE_SIZES,
  bubbleCountFor,
  createField,
  isPhoneSized,
  QUICKEST_RISE_SECONDS,
  resizeField,
  riseSecondsFor,
  SLOWEST_RISE_SECONDS,
  swayOffset,
} from '../src/components/background/bubbleField.ts';
import {
  bubblePalette,
  HUE_TURN_DEGREES,
  rgbToHsl,
} from '../src/components/background/bubblePalette.ts';
import {
  BUBBLE_STYLE_STORAGE_KEY,
  BUBBLE_STYLES,
  DEFAULT_BUBBLE_STYLE,
  getInitialBubbleStyle,
  readBubbleStyle,
} from '../src/theme/floatingBubbles.ts';

const app = readFileSync('src/App.tsx', 'utf8');
const controls = readFileSync('src/components/developer/DeveloperControls.tsx', 'utf8');
const component = readFileSync('src/components/background/FloatingBubbles.tsx', 'utf8');
const drawing = readFileSync('src/components/background/bubbleCanvas.ts', 'utf8');
const css = readFileSync('src/styles.css', 'utf8');
const bubblesCss = css.slice(css.indexOf('/* Floating bubbles (2026-12-10)'));

/** Repeatable random numbers, so any failure can be replayed. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const desktop = { width: 1440, height: 900 };
const iphonePortrait = { width: 393, height: 852 };
const iphoneLandscape = { width: 852, height: 393 };
const tablet = { width: 820, height: 1180 };
const extraLarge = BUBBLE_SIZES['extra-large'];

test('30 bubbles on computers and tablets, 15 on phones in either orientation', () => {
  assert.equal(bubbleCountFor(desktop), 30);
  assert.equal(bubbleCountFor({ width: 1920, height: 1080 }), 30);
  assert.equal(bubbleCountFor(tablet), 30);
  assert.equal(bubbleCountFor(iphonePortrait), 15);
  assert.equal(bubbleCountFor(iphoneLandscape), 15);
  assert.equal(isPhoneSized(iphoneLandscape), true);
  assert.equal(isPhoneSized(tablet), false);
});

test('each size style keeps to its range and leans small; small bubbles are barely more than dots', () => {
  assert.deepEqual(Object.keys(BUBBLE_SIZES), ['small', 'medium', 'extra-large']);
  assert.ok(BUBBLE_SIZES.small.largest <= 6, 'small bubbles stay tiny');
  assert.ok(BUBBLE_SIZES.small.largest < BUBBLE_SIZES.medium.largest);
  assert.ok(BUBBLE_SIZES.medium.largest < extraLarge.largest);
  assert.ok(extraLarge.largest < 40, 'extra-large is smaller than the first version (4–40 px)');

  for (const [style, sizes] of Object.entries(BUBBLE_SIZES)) {
    const random = seeded(7);
    const bubbles = Array.from({ length: 40 }, () => createField(desktop, sizes, random)).flat();
    const diameters = bubbles.map((bubble) => bubble.diameter).sort((a, b) => a - b);
    const span = sizes.largest - sizes.smallest;

    assert.ok(diameters[0] >= sizes.smallest && diameters.at(-1) <= sizes.largest, style);
    assert.ok(diameters[Math.floor(diameters.length / 2)] < sizes.smallest + span * 0.35, `${style}: most are small`);
    assert.ok(diameters.at(-1) > sizes.smallest + span * 0.85, `${style}: a few are large`);

    for (const bubble of bubbles) {
      assert.ok(bubble.share >= 0 && bubble.share <= 1);
      assert.ok(Math.abs(bubble.diameter - (sizes.smallest + span * bubble.share)) < 1e-9);
      assert.ok(bubble.riseSeconds >= QUICKEST_RISE_SECONDS && bubble.riseSeconds <= SLOWEST_RISE_SECONDS);
    }
  }
});

test('every size style moves the same way, and bigger bubbles rise faster', () => {
  const fields = Object.values(BUBBLE_SIZES).map((sizes) => createField(desktop, sizes, seeded(23)));

  for (const field of fields.slice(1)) {
    field.forEach((bubble, index) => {
      assert.equal(bubble.riseSeconds, fields[0][index].riseSeconds);
      assert.equal(bubble.sway, fields[0][index].sway);
      assert.equal(bubble.y, fields[0][index].y);
    });
  }

  const random = seeded(3);

  for (let round = 0; round < 200; round += 1) {
    assert.ok(riseSecondsFor(1, random) < riseSecondsFor(0, random));
  }
});

test('a new field fills the window at once; bubbles rise, then come back in from below', () => {
  const random = seeded(11);
  const field = createField(desktop, extraLarge, random);
  const heights = field.map((bubble) => bubble.y);

  assert.ok(Math.min(...heights) < desktop.height * 0.25);
  assert.ok(Math.max(...heights) > desktop.height * 0.75);

  const [bubble] = field;
  const before = bubble.y;
  advanceField([bubble], desktop, 1, random);
  assert.ok(Math.abs(before - bubble.y - desktop.height / bubble.riseSeconds) < 1e-9);

  bubble.y = -bubble.diameter;
  advanceField([bubble], desktop, 0.016, random);
  assert.ok(bubble.y > desktop.height, 'restarts fully below the bottom edge');
  assert.ok(bubble.lane >= 0 && bubble.lane <= desktop.width);
});

test('the sway is gentle, never past its limit, and bigger bubbles sway more', () => {
  const random = seeded(19);
  const bubbles = Array.from({ length: 20 }, () => createField(desktop, BUBBLE_SIZES.medium, random)).flat();

  for (const bubble of bubbles) {
    for (let second = 0; second < 20; second += 0.25) {
      assert.ok(Math.abs(swayOffset(bubble, second)) <= bubble.sway + 1e-9);
    }
    assert.ok(bubble.sway <= 14);
  }

  const small = bubbles.filter((bubble) => bubble.share < 0.1);
  const large = bubbles.filter((bubble) => bubble.share > 0.7);
  const average = (list) => list.reduce((sum, bubble) => sum + bubble.sway, 0) / list.length;
  assert.ok(average(large) > average(small) * 2);
});

test('rotating or resizing keeps bubbles in the window, and the count follows the size', () => {
  const random = seeded(5);
  const field = createField(desktop, extraLarge, random);

  resizeField(field, desktop, iphonePortrait, extraLarge, random);
  assert.equal(field.length, 15);
  for (const bubble of field) {
    assert.ok(bubble.lane >= 0 && bubble.lane <= iphonePortrait.width);
    assert.ok(bubble.y >= 0 && bubble.y <= iphonePortrait.height);
  }

  resizeField(field, iphonePortrait, desktop, extraLarge, random);
  assert.equal(field.length, 30);
  for (const added of field.slice(15)) {
    assert.ok(added.y > desktop.height, 'added bubbles rise into view rather than appear');
    assert.ok(added.diameter >= extraLarge.smallest && added.diameter <= extraLarge.largest);
  }
});

test('each bubble takes the theme accent or one of its two neighbours on the colour wheel', () => {
  const teal = [8, 124, 130]; // Lagoon Editorial's accent (light appearance)
  const palette = bubblePalette(teal);
  const [hue, saturation, lightness] = rgbToHsl(teal);

  assert.equal(palette.length, 3);
  assert.deepEqual(palette[0], teal);
  const turned = palette.slice(1).map((colour) => rgbToHsl(colour));
  assert.ok(Math.abs(turned[0][0] - (hue - HUE_TURN_DEGREES)) < 2);
  assert.ok(Math.abs(turned[1][0] - (hue + HUE_TURN_DEGREES)) < 2);
  for (const [, otherSaturation, otherLightness] of turned) {
    assert.ok(Math.abs(otherSaturation - saturation) < 0.03, 'as strong a colour as the accent');
    assert.ok(Math.abs(otherLightness - lightness) < 0.01, 'as light as the accent');
  }

  // Teal gives a sea green and a blue; Culinary Atelier's brick gives a plum and an ochre.
  const [, seaGreen, blue] = palette;
  assert.ok(seaGreen[1] > seaGreen[2] && blue[2] > blue[1]);
  const [, plum, ochre] = bubblePalette([123, 45, 31]);
  assert.ok(plum[2] > plum[1] && ochre[1] > ochre[2]);
  // A grey accent stays grey.
  assert.deepEqual(bubblePalette([128, 128, 128]), [[128, 128, 128], [128, 128, 128], [128, 128, 128]]);

  // The drawing follows the theme, and smaller bubbles show more faintly.
  assert.match(drawing, /palette = bubblePalette\(rim\)/);
  assert.match(drawing, /FAINTEST_STRENGTH \+ \(1 - FAINTEST_STRENGTH\) \* bubble\.share/);
  assert.match(bubblesCss, /--bubble-rim: var\(--accent\)/);
  assert.match(drawing, /getPropertyValue\("--bubble-rim"\)/);
  assert.match(drawing, /attributeFilter: \["data-theme", "data-appearance"\]/);
});

test('the style starts Off, remembers the choice, and falls back to Off', () => {
  assert.equal(DEFAULT_BUBBLE_STYLE, 'off');
  assert.equal(BUBBLE_STYLE_STORAGE_KEY, 'dacqua-dolce-floating-bubbles-v1');
  assert.equal(readBubbleStyle(null), 'off');
  assert.equal(readBubbleStyle({ getItem: () => null }), 'off');

  for (const id of ['off', 'small', 'medium', 'extra-large']) {
    assert.equal(readBubbleStyle({ getItem: (key) => (key === BUBBLE_STYLE_STORAGE_KEY ? id : null) }), id);
  }

  assert.equal(readBubbleStyle({ getItem: () => 'true' }), 'off', 'an unknown value');
  assert.equal(readBubbleStyle({ getItem: () => { throw new Error('blocked'); } }), 'off');
  // No browser storage at all.
  assert.equal(getInitialBubbleStyle(), 'off');
});

test('the footer-logo menu has a "Floating bubbles" dropdown after the background logo switch', () => {
  assert.deepEqual(BUBBLE_STYLES.map((style) => style.id), ['off', 'small', 'medium', 'extra-large']);
  assert.deepEqual(BUBBLE_STYLES.map((style) => style.label), ['Off', 'Small', 'Medium', 'Extra-large']);
  assert.match(controls, /<label htmlFor="developer-floating-bubbles">\s*Floating bubbles\s*<\/label>/);
  assert.match(controls, /<select\s+id="developer-floating-bubbles"\s+value=\{bubbleStyle\}/);
  assert.match(controls, /isBubbleStyleId\(value\)/);
  assert.match(controls, /\{BUBBLE_STYLES\.map\(\(option\) => \(/);
  assert.ok(controls.indexOf('id="developer-background-logo-visible"') < controls.indexOf('id="developer-floating-bubbles"'));
  assert.match(app, /useState<BubbleStyleId>\(\s*getInitialBubbleStyle,?\s*\)/);
  assert.match(app, /saveBubbleStyle\(bubbleStyle\)/);
});

test('bubbles show only where the background logo may, on a layer behind it', () => {
  assert.match(app, /bubbleStyle !== "off" && isBackgroundLogoAllowedPath\(path\)/);
  const bubblesAt = app.indexOf('<FloatingBubbles preset={bubblePreset} />');
  const logoAt = app.indexOf('className="site-background-logo"');
  assert.ok(bubblesAt > 0 && bubblesAt < logoAt, 'rendered just before the logo');

  assert.match(component, /className="site-floating-bubbles"/);
  assert.match(component, /aria-hidden="true"/);
  assert.match(component, /return startFloatingBubbles\(canvas, preset\);\s*\}, \[preset\]\);/);
  assert.match(bubblesCss, /\.site-floating-bubbles \{[^}]*position: fixed/);
  assert.match(bubblesCss, /\.site-floating-bubbles \{[^}]*z-index: -2;/);
  assert.match(bubblesCss, /\.site-floating-bubbles \{[^}]*pointer-events: none/);
  assert.match(bubblesCss, /\.site-floating-bubbles \{[^}]*user-select: none/);
  assert.match(css, /\.site-background-logo \{[^}]*z-index: -1;/);
  assert.match(css, /#root \{\s*isolation: isolate/);
  // Full-page surfaces that would hide the bubbles are cleared while they're on, product pages included.
  assert.match(bubblesCss, /\.site-floating-bubbles ~ :is\(\.support-page-route, \.product-detail-route, \.detail-shell\)/);
  assert.match(bubblesCss, /\.site-floating-bubbles ~ \.product-detail-route > \.detail-shell \{\s*background: transparent;/);

  // Operations never loads the bubbles.
  const operationsDir = 'src/components/operations';
  for (const file of readdirSync(operationsDir, { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue;
    assert.doesNotMatch(readFileSync(`${operationsDir}/${file}`, 'utf8'), /FloatingBubbles|bubbleCanvas/, file);
  }
});

test('it stops while the tab is hidden, holds still for reduced motion, and draws 30 frames a second at most', () => {
  assert.match(drawing, /addEventListener\("visibilitychange", followSettings\)/);
  assert.match(drawing, /document\.visibilityState === "hidden"/);
  assert.match(drawing, /cancelAnimationFrame\(frameRequest\)/);
  assert.match(drawing, /"\(prefers-reduced-motion: reduce\)"/);
  assert.match(drawing, /reducedMotion\.addEventListener\("change", followSettings\)/);
  assert.match(drawing, /MAX_PIXEL_SCALE = 2;/);
  // One frame rate for every screen.
  assert.match(drawing, /\nconst FRAMES_PER_SECOND = 30;/);
  assert.equal(drawing.match(/FRAMES_PER_SECOND =/g).length, 1);
});
