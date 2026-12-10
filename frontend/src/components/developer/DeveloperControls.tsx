import { AVAILABLE_PHOTO_SOURCES, type PhotoSource } from "../catalog/productMediaRegistry";
import {
  DEFAULT_APPEARANCE,
  isAppearanceMode,
  type AppearanceMode,
} from "../../theme/appearance";
import {
  DEFAULT_LOGO_VARIANT,
  isLogoVariantId,
  LOGO_VARIANTS,
  type LogoVariantId,
} from "../../theme/branding";
import {
  BUBBLE_STYLES,
  type BubbleStyleId,
  DEFAULT_BUBBLE_STYLE,
  isBubbleStyleId,
} from "../../theme/floatingBubbles";
import {
  DEFAULT_THEME,
  isThemeId,
  THEMES,
  type ThemeId,
} from "../../theme/themes";
import {
  DEFAULT_TYPOGRAPHY_SCHEME,
  isTypographySchemeId,
  TYPOGRAPHY_SCHEMES,
  type TypographySchemeId,
} from "../../theme/typography";

type DeveloperControlsProps = {
  backgroundLogoVisible: boolean;
  onBackgroundLogoChange: (visible: boolean) => void;
  bubbleStyle: BubbleStyleId;
  onBubbleStyleChange: (style: BubbleStyleId) => void;
  open: boolean;
  onClose: () => void;
  photoSource: PhotoSource;
  onPhotoSourceChange: (source: PhotoSource) => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  appearance: AppearanceMode;
  onAppearanceChange: (
    appearance: AppearanceMode,
  ) => void;
  typography: TypographySchemeId;
  onTypographyChange: (
    typography: TypographySchemeId,
  ) => void;
  logoVariant: LogoVariantId;
  onLogoVariantChange: (
    logo: LogoVariantId,
  ) => void;
};

export function DeveloperControls({
  backgroundLogoVisible,
  onBackgroundLogoChange,
  bubbleStyle,
  onBubbleStyleChange,
  open,
  onClose,
  photoSource,
  onPhotoSourceChange,
  theme,
  onThemeChange,
  appearance,
  onAppearanceChange,
  typography,
  onTypographyChange,
  logoVariant,
  onLogoVariantChange,
}: DeveloperControlsProps) {
  if (!open) {
    return null;
  }

  return (
    <aside
      className="developer-controls"
      aria-label="Aesthetic lab"
    >
      <div className="developer-controls-heading">
        <span className="developer-mode-label">
          Aesthetic Lab
        </span>

        <button
          type="button"
          className="developer-controls-close"
          aria-label="Close aesthetic lab"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div className="developer-imagery-preview">
        <label htmlFor="developer-photo-source">Photography source (display only)</label>
        <select
          id="developer-photo-source"
          value={photoSource}
          onChange={(event) => {
            const next = event.target.value;
            onPhotoSourceChange(next === "legacy-original" ? "legacy-original" : next === "product-photo" && AVAILABLE_PHOTO_SOURCES["product-photo"] ? "product-photo" : "ai-placeholder");
          }}
        >
          <option value="ai-placeholder">Current AI placeholder photography</option>
          <option value="legacy-original">Original / legacy catalog photography</option>
          <option value="product-photo" disabled={!AVAILABLE_PHOTO_SOURCES["product-photo"]}>
            Actual product photography (not supplied yet)
          </option>
        </select>
        <p>Display preference only. Product configuration, fitting selections, quotes, pricing, inventory, carts, and orders are unaffected.</p>
      </div>

      <label htmlFor="developer-theme">
        Color theme
      </label>

      <select
        id="developer-theme"
        value={theme}
        onChange={(event) => {
          const value = event.target.value;

          onThemeChange(
            isThemeId(value)
              ? value
              : DEFAULT_THEME,
          );
        }}
      >
        {THEMES.map((option) => (
          <option
            key={option.id}
            value={option.id}
          >
            {option.label}
          </option>
        ))}
      </select>

      <label htmlFor="developer-appearance">
        Appearance
      </label>

      <select
        id="developer-appearance"
        value={appearance}
        onChange={(event) => {
          const value = event.target.value;

          onAppearanceChange(
            isAppearanceMode(value)
              ? value
              : DEFAULT_APPEARANCE,
          );
        }}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>

      <label htmlFor="developer-typography">
        Typography
      </label>

      <select
        id="developer-typography"
        value={typography}
        onChange={(event) => {
          const value = event.target.value;

          onTypographyChange(
            isTypographySchemeId(value)
              ? value
              : DEFAULT_TYPOGRAPHY_SCHEME,
          );
        }}
      >
        {TYPOGRAPHY_SCHEMES.map((option) => (
          <option
            key={option.id}
            value={option.id}
          >
            {option.label}
            {" — "}
            {option.detail}
          </option>
        ))}
      </select>

      <label className="developer-background-logo-toggle" htmlFor="developer-background-logo-visible">
        <input
          id="developer-background-logo-visible"
          type="checkbox"
          checked={backgroundLogoVisible}
          onChange={(event) => onBackgroundLogoChange(event.target.checked)}
        />
        Background logo visible
      </label>
      <p className="developer-background-logo-note">
        A fixed, decorative watermark on public pages. Hidden on Operations and Account pages.
      </p>

      <label htmlFor="developer-floating-bubbles">
        Floating bubbles
      </label>

      <select
        id="developer-floating-bubbles"
        value={bubbleStyle}
        onChange={(event) => {
          const value = event.target.value;

          onBubbleStyleChange(
            isBubbleStyleId(value)
              ? value
              : DEFAULT_BUBBLE_STYLE,
          );
        }}
      >
        {BUBBLE_STYLES.map((option) => (
          <option
            key={option.id}
            value={option.id}
          >
            {option.label}
          </option>
        ))}
      </select>
      <p className="developer-floating-bubbles-note">
        Faint bubbles rising behind the background logo, in shades of the theme&apos;s accent. Public pages only; they stay still when the device asks for less motion.
      </p>

      <label htmlFor="developer-logo">
        Logo artwork
      </label>

      <select
        id="developer-logo"
        value={logoVariant}
        onChange={(event) => {
          const value = event.target.value;

          onLogoVariantChange(
            isLogoVariantId(value)
              ? value
              : DEFAULT_LOGO_VARIANT,
          );
        }}
      >
        {LOGO_VARIANTS.map((option) => (
          <option
            key={option.id}
            value={option.id}
          >
            {option.label}
          </option>
        ))}
      </select>
    </aside>
  );
}
