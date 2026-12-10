import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  cancelStockNotification,
  getCatalogProduct,
  subscribeStockNotification,
  type CatalogProductDetail,
  type CatalogImage,
} from "../../api/catalog";
import type { AuthenticationStatus } from "../../api/authentication";
import {
  addCartItem,
} from "../../api/cart";
import { QuoteDialog } from "../quotes/QuoteDialog";
import type { ProductQuoteConfiguration } from "../../api/quotes";
import { InstallationServicesNotice } from "./InstallationServicesNotice";
import { BusinessContactLine } from "../brand/BusinessContactLine";
import { SupportRequestForm } from "../support/SupportRequestForm";
import { ResponsiveProductImage } from "./ResponsiveProductImage";
import { PreviewProductImage } from "./PreviewProductImage";
import { ApprovedMediaImage } from "./ApprovedMediaImage";
import { approvedLandingPhoto, resolveApprovedGallery, type TankFinish, type PhotoSource } from "./productMediaRegistry";
import { ProductImageLightbox } from "./ProductImageLightbox";
import { ShareButton } from "../share/ShareButton";
import { clackConceptImageForOrderNo } from "./clackConceptImage";
import { HarmonyCartridgeConfigurator } from "./HarmonyCartridgeConfigurator";
import { PURELINE_HOUSINGS, harmonyHousingCountForSku, type PurelineHousingPosition, type PurelineHousingChoice, type PurelineHousingSelections } from "./harmonyCartridges";
import { getProductPresentation } from "./productPresentation";
import { ClackFittingThumbnailSelect } from "./ClackFittingThumbnailSelect";
import { getConfigurationFamily } from "./productConfigurations";
import presentationLabels from "./presentationLabels.json";
import { ProductImageNotice, PureLineMaintenanceNotice } from "./ProductContentNotices";
import { CLACK_CONNECTION_SIZES, clackFittingsForSize, shortClackFittingLabel, offersClackInstallationFittings } from "./clackInstallationFittings";
import { exactEntryProps } from "../forms/textEntry";

// These are the same temporary, representative photos used on the landing
// cards. They are NOT approved SKU-specific product images. Verified catalog
// images always take precedence. Replace with approved photos when available.
const DETAIL_IMAGE_FALLBACKS: Readonly<Record<string, CatalogImage>> = {
  Refine: {
    path: "/products/media/refine-1-5-cf.jpeg",
    alt_text: "Earlier Refine softener with brine tank; representative image",
  },
  Harmony: {
    path: "/products/media/1-5cf-pass-through-with-prefilter-dimensions.webp",
    alt_text: "Earlier Harmony conditioner with prefilter; representative image, not a verified Pureline assembly",
  },
};

type ProductDetailPageProps = {
  photoSource: PhotoSource;
  slug: string;
  account: AuthenticationStatus | null;
  onNavigate: (path: string, preserveScroll?: boolean) => void;
  onRequestSignIn: () => void;
};

function formatPrice(
  amountMinor: number,
  currency: string,
): string {
  return new Intl.NumberFormat(
    undefined,
    {
      style: "currency",
      currency,
    },
  ).format(amountMinor / 100);
}

function humanizeOptionKey(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function relationshipLabel(value: string): string {
  if (value === "accessory") {
    return "Accessory";
  }
  if (value === "replacement") {
    return "Replacement";
  }
  return "Option";
}

export function ProductDetailPage({
  photoSource,
  slug,
  account,
  onNavigate,
  onRequestSignIn,
}: ProductDetailPageProps) {
  const [product, setProduct] =
    useState<CatalogProductDetail | null>(
      null,
    );
  const [loading, setLoading] =
    useState(true);
  const [error, setError] =
    useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] =
    useState(0);
  const [selectedDemoImageId, setSelectedDemoImageId] = useState<string | null>(null);
  const [imageLightboxOpen, setImageLightboxOpen] = useState(false);
  // PT53 presentation selectors are independent of the commercial SKU and each other.
  const [tankFinish, setTankFinish] = useState<TankFinish>("stainless");
  const [cartridgeSelections, setCartridgeSelections] = useState<PurelineHousingSelections>({});
  // 2.0 cf Harmony photography is approved; separate commercial SKUs/prices are pending.
  const [harmonyTankSize, setHarmonyTankSize] = useState<"1.5" | "2.0">("1.5");
  const [selectedVariantId, setSelectedVariantId] =
    useState<string | null>(null);
  const [quoteOpen, setQuoteOpen] =
    useState(false);
  const [selectedFittingSize, setSelectedFittingSize] = useState("");
  const [selectedFittingType, setSelectedFittingType] = useState("");
  // Aesthetic Lab preselection is visual only; never silently include an
  // unpriced part in a quote/cart until a visitor explicitly picks its type.
  const [fittingExplicitlyChosen, setFittingExplicitlyChosen] = useState(false);
  const [commerceError, setCommerceError] =
    useState<string | null>(null);
  const [addingToCart, setAddingToCart] =
    useState(false);
  const [notificationEmail, setNotificationEmail] =
    useState(account?.email ?? "");
  const [notificationState, setNotificationState] =
    useState<"idle" | "saving" | "saved" | "cancelling" | "cancelled">("idle");
  const [notificationMessage, setNotificationMessage] =
    useState<string | null>(null);

  useEffect(() => {
    // Preserve layout and scroll position across selections within a family.
    const family = product === null ? null : getConfigurationFamily(product.sku);
    const sameFamilySwitch = family !== null && family.configurations.some(
      (configuration) => configuration.sku.toLowerCase() === slug.toLowerCase());
    let active = true;
    if (!sameFamilySwitch) {
      setLoading(true);
    }
    setError(null);

    void getCatalogProduct(slug)
      .then((result) => {
        if (!active) return;
        setProduct(result);
        setSelectedImageIndex(0);
        if (!sameFamilySwitch) {
          setSelectedDemoImageId(null);
          setTankFinish("stainless");
          setCartridgeSelections({});
          setHarmonyTankSize("1.5");
          setSelectedFittingSize("");
          setSelectedFittingType("");
          setFittingExplicitlyChosen(false);
        }
        setSelectedVariantId(null);
        setNotificationEmail(account?.email ?? "");
        setNotificationState("idle");
        setNotificationMessage(null);
        setCommerceError(null);
        setQuoteOpen(false);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof Error
            ? caught.message
            : "System unavailable.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    // Stale requests must not overwrite a newer selection.
    return () => { active = false; };
    // product is intentionally excluded: refetch only for route/account changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, account]);

  const selectedVariant = useMemo(() => {
    if (product === null || product.variants.length === 0) {
      return null;
    }
    return product.variants.find((variant) => variant.id === selectedVariantId)
      ?? product.variants[0];
  }, [product, selectedVariantId]);

  const selectedImage = useMemo(
    () => (
      selectedVariant?.primary_image
      ?? product?.images[selectedImageIndex]
      ?? product?.primary_image
      ?? null
    ),
    [product, selectedImageIndex, selectedVariant],
  );

  const illustrativeImage = selectedImage === null && product !== null
    ? DETAIL_IMAGE_FALLBACKS[getConfigurationFamily(product.sku)?.name ?? ""] ?? null
    : null;
  if (loading) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="detail-shell"
      >
        <p role="status">
          Loading system…
        </p>
      </main>
    );
  }

  if (
    error !== null
    || product === null
  ) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="detail-shell"
      >
        <button
          type="button"
          className="text-button"
          onClick={() => {
            onNavigate("/");
          }}
        >
          ← Back to systems
        </button>

        <h1 className="detail-error-title">
          System unavailable.
        </h1>

        <p>{error}</p>
      </main>
    );
  }

  const pricing = selectedVariant?.pricing ?? product.pricing;
  const availability = selectedVariant?.availability ?? product.availability;
  const productId = product.id;
  const presentation = getProductPresentation(product);
  const configurationLoading = product.slug.toLowerCase() !== slug.toLowerCase();
  const configurationFamily = getConfigurationFamily(product.sku);
  // The black neoprene jacket fits the whole-house tanks (Refine, Essence,
  // Harmony). Origin is an under-sink RO system: no jacket, ever.
  const jacketOffered = configurationFamily?.name !== "Origin";
  const effectiveTankFinish: TankFinish = jacketOffered ? tankFinish : "stainless";
  const valveSelectable = offersClackInstallationFittings(product.sku);
  const isHarmony = configurationFamily?.name === "Harmony";
  const isHarmonyTwoCf = isHarmony && harmonyTankSize === "2.0";
  const fittingEligible = valveSelectable; // Fitment remains staff-reviewed; photo control is unrelated.
  const fittingOptions = selectedFittingSize === "" ? [] : clackFittingsForSize(selectedFittingSize);
  const matchingFitting = fittingEligible
    ? fittingOptions.find((fitting) => fitting.label === selectedFittingType)
    : undefined;
  // Preserve the user's actual connection size in the internal quote note,
  // including the Clack fitting shared between 1.25-inch and 1.5-inch systems.
  const selectedFitting = matchingFitting === undefined
    ? null : { ...matchingFitting, size: matchingFitting.size === '1.25"' ? matchingFitting.size : selectedFittingSize };
  const fittingForInquiry = fittingExplicitlyChosen ? selectedFitting : null;
  // The equipment cannot be treated as installation-ready without a fitting.
  // A staff-assisted quote is allowed when the customer needs help choosing it.
  const fittingSelectionPending = fittingEligible && fittingForInquiry === null;
  const approvedGallery = resolveApprovedGallery(
    product.sku, effectiveTankFinish,
    selectedFitting?.orderNo ? clackConceptImageForOrderNo(selectedFitting.orderNo) : null,
    harmonyTankSize,
    photoSource,
  ) ?? [];
  const approvedActive = approvedGallery.find((photo) => photo.id === selectedDemoImageId)
    ?? approvedGallery[0] ?? null;
  const displaySku = selectedVariant?.sku ?? product.sku;
  // Public specifications plus variant values. A row that only repeats the
  // SKU is dropped; the SKU is shown once, as the last reference row.
  const specificationRows = (() => {
    const variantValues = selectedVariant?.option_values ?? {};
    const reservedKeys = new Set(["image_path", "image_alt"]);
    const baseKeys = new Set(product.specifications.map((item) => item.spec_key));
    const merged = product.specifications.map((specification) => ({
      ...specification,
      value_text: variantValues[specification.spec_key] ?? specification.value_text,
      unit: variantValues[specification.spec_key] !== undefined ? null : specification.unit,
    }));
    for (const [key, value] of Object.entries(variantValues)) {
      if (reservedKeys.has(key) || baseKeys.has(key)) {
        continue;
      }
      merged.push({
        spec_key: key,
        label: humanizeOptionKey(key),
        value_text: value,
        unit: null,
      });
    }
    return merged.filter((specification) =>
      specification.value_text.trim().toUpperCase() !== displaySku.toUpperCase());
  })();
  const mainImageOriginal = selectedImage ?? illustrativeImage;
  // Only offer the enlarged view when there is a photograph to enlarge.
  const mainImageAvailable = approvedActive !== null
    || mainImageOriginal !== null
    || approvedLandingPhoto(product.sku, photoSource) !== null;
  const mainImage = approvedActive !== null ? (
    <ApprovedMediaImage photo={approvedActive} loading="eager" />
  ) : (
    <PreviewProductImage
      sku={product.sku}
      original={mainImageOriginal}
      photoSource={photoSource}
      loading="eager"
    />
  );
  const activeHousingSelections = PURELINE_HOUSINGS.slice(0, harmonyHousingCountForSku(product.sku))
    .filter((housing) => Boolean(cartridgeSelections[housing]?.category));
  const requestedCustomizations = [
    ...(fittingSelectionPending ? ["Required installation fitting not yet selected; staff must confirm fitting size, type, compatibility, and price before ordering."] : []),
    ...(isHarmonyTwoCf ? ["Harmony tank size: 2.0 cubic feet (2.0 cf commercial SKU and price pending)."] : []),
    ...(effectiveTankFinish === "neoprene" ? ["Optional neoprene jacket requested (additional cost, confirm availability and final price)."] : []),
    ...activeHousingSelections.map((housing) => {
      const selection = cartridgeSelections[housing]!;
      return `Pureline housing ${PURELINE_HOUSINGS.indexOf(housing) + 1}: ${selection.category === "other" ? `Other — ${selection.otherDescription || "consultation requested"}` :
        `${selection.category}${selection.cartridge ? ` — ${selection.cartridge}` : " (specific option pending)"}`} (confirm fit and price).`;
    }),
  ];
  const customizationNote = requestedCustomizations.length > 0
    ? `Unconfirmed system configuration:\n${requestedCustomizations.join("\n")}` : null;
  // A structured, unpriced request is bound to the actual catalog SKU.
  // A Harmony 2.0 selection remains an inquiry tied to its 1.5 SKU until
  // a separately authorized saleable commercial product is introduced.
  const productConfiguration: ProductQuoteConfiguration | null = configurationFamily === null
    ? null : {
      sku: product.sku,
      tank_size_cf: configurationFamily.name === "Origin" ? null
        : isHarmony ? harmonyTankSize
        : product.sku.startsWith("DD20") ? "2.0" : "1.5",
      finish: configurationFamily.name === "Origin" ? null : effectiveTankFinish,
      // The legacy commercial schema requires a valve for these SKUs.
      // Retain the existing Clack-fitting commercial baseline; display preferences are separate.
      valve: valveSelectable ? "clack" : null,
      fitting: fittingForInquiry === null ? null
        : { size: fittingForInquiry.size, order_no: fittingForInquiry.orderNo },
      housings: isHarmony ? activeHousingSelections.map((housing) => {
        const choice = cartridgeSelections[housing]!;
        return {
          position: (PURELINE_HOUSINGS.indexOf(housing) + 1) as 1 | 2 | 3,
          category: choice.category as "sediment" | "carbon" | "iron" | "other",
          cartridge: choice.category === "other" ? null : choice.cartridge || null,
          other_description: choice.category === "other" ? choice.otherDescription || null : null,
        };
      }) : [],
    };
  // Cart and quote requests use the selected product record, never a family ID.
  const contactProductName = `${selectedVariant !== null
    ? `${product.name} — ${selectedVariant.display_name}` : product.name}${isHarmonyTwoCf ? " — 2.0 cf requested" : ""}`;

  async function handleStockNotification() {
    if (notificationEmail.trim() === "") {
      setNotificationMessage("Enter an email address for the availability notice.");
      return;
    }

    setNotificationState("saving");
    setNotificationMessage(null);

    try {
      const result = await subscribeStockNotification(
        slug,
        notificationEmail,
      );
      setNotificationState("saved");
      setNotificationMessage(result.message);
    } catch (caught) {
      setNotificationState("idle");
      setNotificationMessage(
        caught instanceof Error
          ? caught.message
          : "The availability request could not be saved.",
      );
    }
  }

  async function handleStockNotificationCancellation() {
    if (notificationEmail.trim() === "") {
      setNotificationMessage("Enter the email address used for the availability notice.");
      return;
    }

    setNotificationState("cancelling");
    setNotificationMessage(null);

    try {
      const result = await cancelStockNotification(
        slug,
        notificationEmail,
      );
      setNotificationState("cancelled");
      setNotificationMessage(result.message);
    } catch (caught) {
      setNotificationState("idle");
      setNotificationMessage(
        caught instanceof Error
          ? caught.message
          : "The availability request could not be cancelled.",
      );
    }
  }

  async function handlePrimaryAction() {
    if (configurationLoading) return;
    setCommerceError(null);

    // A 2.0 cf Harmony has no current saleable catalog SKU or authorized price.
    if (isHarmonyTwoCf) {
      setQuoteOpen(true);
      return;
    }

    if (
      availability.status === "out_of_stock"
      || availability.status === "discontinued"
    ) {
      if (availability.can_inquire) {
        setQuoteOpen(true);
      } else {
        setCommerceError("This system is not accepting inquiries while unavailable.");
      }
      return;
    }

    if (
      pricing.action === "SIGN_IN"
    ) {
      onRequestSignIn();
      return;
    }

    if (
      pricing.action
      === "REQUEST_QUOTE"
    ) {
      setQuoteOpen(true);
      return;
    }

    if (
      pricing.action
      === "ADD_TO_CART"
    ) {
      // Fittings are not priced cart line items yet; never silently add an
      // unpriced selected fitting to a base-product purchase.
      if (fittingEligible || fittingForInquiry !== null || customizationNote !== null) {
        setQuoteOpen(true);
        return;
      }
      if (account === null) {
        onRequestSignIn();
        return;
      }

      setAddingToCart(true);

      try {
        await addCartItem(
          productId,
          selectedVariant?.id ?? null,
        );
        onNavigate("/account");
      } catch (caught) {
        setCommerceError(
          caught instanceof Error
            ? caught.message
            : "The system could not be added to the cart.",
        );
      } finally {
        setAddingToCart(false);
      }
    }
  }

  return (
    <>
      <QuoteDialog
        open={quoteOpen}
        productId={product.id}
        productName={contactProductName}
        inquiryContext="product"
        initialEmail={
          account?.email ?? null
        }
        recommendationContext={null}
        installationFitting={fittingForInquiry}
        configurationNote={customizationNote}
        productConfiguration={productConfiguration}
        onClose={() => {
          setQuoteOpen(false);
        }}
      />

      <ProductImageLightbox
        open={imageLightboxOpen && mainImageAvailable}
        onClose={() => setImageLightboxOpen(false)}
      >
        {mainImage}
      </ProductImageLightbox>

      <main
        id="main-content"
        tabIndex={-1}
        className="detail-shell"
      >
        <div className="detail-toolbar share-anchor">
          <button
            type="button"
            className="text-button"
            onClick={() => {
              onNavigate("/");
            }}
          >
            ← All systems
          </button>

          <ShareButton path={`/systems/${encodeURIComponent(slug)}`} />
        </div>

        <section className="product-detail">
          <div className="product-detail-gallery">
            {mainImageAvailable ? (
              <button
                type="button"
                className="product-detail-main-image is-zoomable"
                aria-label="View larger image"
                aria-haspopup="dialog"
                onClick={() => setImageLightboxOpen(true)}
              >
                {mainImage}
                <span className="product-detail-zoom-hint" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="20" height="20">
                    <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </span>
              </button>
            ) : (
              <div className="product-detail-main-image">{mainImage}</div>
            )}
            {approvedGallery.length > 0 ? (
              <div className="product-thumbnails product-preview-thumbnails" aria-label="Approved product photography gallery">
                {approvedGallery.map((photo) => (
                  <button key={photo.id} type="button"
                    className={approvedActive?.id === photo.id ? "is-active" : undefined}
                    aria-label={`Show ${photo.label}`}
                    aria-pressed={approvedActive?.id === photo.id}
                    onClick={() => setSelectedDemoImageId(photo.id)}
                  >
                    <ApprovedMediaImage photo={photo} thumbnail />
                    <span className="product-preview-thumb-caption">{photo.label}</span>
                  </button>
                ))}
              </div>
            ) : product.images.length > 1 ? (
              <div className="product-thumbnails" aria-label="Product images">
                {product.images.map((image, index) => (
                  <button type="button" key={image.path}
                    className={index === selectedImageIndex ? "is-active" : undefined}
                    aria-label={`Show image ${index + 1}`}
                    aria-pressed={index === selectedImageIndex}
                    onClick={() => setSelectedImageIndex(index)}
                  >
                    <ResponsiveProductImage image={image} />
                  </button>
                ))}
              </div>
            ) : null}
            {approvedGallery.length === 0 && illustrativeImage !== null ? (
              <p className="product-image-note">Representative image; selected configuration may differ.</p>
            ) : null}
            <ProductImageNotice />
          </div>

          <div className="product-detail-copy">
            <p className="product-meta">
              {presentation.categoryName}
            </p>

            <div className="product-detail-identity">
              <h1>{presentation.familyName}</h1>

              {presentation.variantLabel !== null ? (
                <p className="product-detail-system-type">
                  {presentation.variantLabel}
                </p>
              ) : null}

              {presentation.technologyLabel !== null ? (
                <p className="product-technology">
                  {presentation.technologyLabel}
                </p>
              ) : null}
            </div>

            {presentation.promise !== null ? (
              <p className="product-detail-promise">{presentation.promise}</p>
            ) : null}

            {presentation.highlights.length > 0 ? (
              <ul className="product-detail-highlights" aria-label="At a glance">
                {presentation.highlights.map((highlight) => (
                  <li key={highlight}>{highlight}</li>
                ))}
              </ul>
            ) : null}

            <section
              className="product-detail-overview"
              aria-labelledby="product-overview-heading"
            >
              <p className="eyebrow">Overview</p>
              <h2
                id="product-overview-heading"
                className="product-detail-section-title"
              >
                {presentationLabels.labels.overview_heading}
              </h2>
              <p className="product-detail-description">
                {product.sku === "DD5RO"
                  ? (presentation.catalogSummary ?? product.description).replace(
                      " For everyday drinking water, consider Origin Alkaline Plus.",
                      "",
                    )
                  : (presentation.catalogSummary ?? product.description)}
              </p>
            </section>


            {configurationFamily !== null ? (
              <section
                className="product-variant-selector"
                aria-labelledby="family-configuration-heading"
              >
                <p className="eyebrow">Configuration</p>
                <h2 id="family-configuration-heading" className="product-detail-section-title">
                  Choose your {configurationFamily.name} system
                </h2>

                {/* Product selection: size → jacket → fittings. Photography valve is global
                    Aesthetic Lab state only; Pureline options remain Harmony-specific. */}
                {isHarmony ? (
                  <label>
                    <span>{presentationLabels.labels.tank_size_label}</span>
                    <select value={harmonyTankSize}
                      onChange={(event) => {
                        setHarmonyTankSize(event.target.value as "1.5" | "2.0");
                        setSelectedDemoImageId("system");
                      }}>
                      <option value="1.5">1.5 Cubic Feet</option>
                      <option value="2.0">2.0 Cubic Feet — request quote</option>
                    </select>
                  </label>
                ) : (
                  <label>
                    <span>{configurationFamily.name === "Origin" ? presentationLabels.labels.system_configuration_label : presentationLabels.labels.tank_size_label}</span>
                    <select
                      value={product.sku}
                      onChange={(event) => {
                        const path = `/systems/${event.target.value.toLowerCase()}`;
                        if (path !== product.public_path) onNavigate(path, true);
                      }}
                    >
                      {configurationFamily.configurations.map((configuration) => (
                        <option key={configuration.sku} value={configuration.sku}>
                          {configuration.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {isHarmony ? (
                  <label className="product-photo-jacket-label">
                    <input type="checkbox" checked={tankFinish === "neoprene"}
                      onChange={(event) => setTankFinish(event.target.checked ? "neoprene" : "stainless")} />
                    Black Neoprene Jacket (+$100)
                  </label>
                ) : null}
                {configurationFamily.name === "Origin" ? (
                  <p className="product-ownership-guidance">
                    {configurationFamily.configurations.find(
                      (configuration) => configuration.sku === product.sku)?.details}
                  </p>
                ) : null}

                {isHarmony ? (
                  <p className="product-ownership-guidance">Control valve: Pass-Through Valve with red caps.</p>
                ) : null}
                {!isHarmony && jacketOffered ? (
                  <label className="product-photo-jacket-label">
                    <input type="checkbox" checked={tankFinish === "neoprene"}
                      onChange={(event) => setTankFinish(event.target.checked ? "neoprene" : "stainless")} />
                    Black Neoprene Jacket (+$100)
                  </label>
                ) : null}
                {fittingEligible ? (
                  <div
                    className="product-variant-selector product-installation-fittings"
                    role="group"
                    aria-label="Fitting selection"
                  >
                    <label>
                      <span>{presentationLabels.labels.fitting_size_label}</span>
                      <select
                        value={selectedFittingSize}
                        onChange={(event) => {
                          const nextSize = event.target.value;
                          setSelectedFittingSize(nextSize);
                          setSelectedFittingType("");
                          setFittingExplicitlyChosen(false);
                          setSelectedDemoImageId("system");
                        }}
                      >
                        <option value="">{presentationLabels.labels.connection_size_prompt}</option>
                        {CLACK_CONNECTION_SIZES.map((size) => (
                          <option key={size} value={size}>{size}</option>
                        ))}
                      </select>
                    </label>
                    <div className="product-fitting-type-field">
                      <span id="clack-fitting-type-label">{presentationLabels.labels.fitting_type_label}</span>
                      <ClackFittingThumbnailSelect
                        options={fittingOptions}
                        value={selectedFittingType}
                        disabled={selectedFittingSize === ""}
                        onChange={(nextType) => {
                          setSelectedFittingType(nextType);
                          setFittingExplicitlyChosen(nextType !== "");
                          setSelectedDemoImageId(nextType === "" ? "system" : "hookup");
                        }}
                      />
                    </div>
                    {selectedFitting !== null ? (
                      <p className="product-ownership-guidance">
                        Selected: {selectedFitting.size} — {shortClackFittingLabel(selectedFitting)}.
                      </p>
                    ) : null}
                    <p className="product-ownership-guidance">
                      Every installation needs connection fittings. Not sure which size or
                      type you need? Leave this blank and we&apos;ll confirm the right
                      hardware, availability and cost with your quote.
                    </p>
                  </div>
                ) : null}

                {isHarmonyTwoCf ? (
                  <p className="product-ownership-guidance" role="status">
                    The 2.0 cubic foot Harmony is available by quote. We confirm its price
                    with your quote; the 1.5 cubic foot price does not apply.
                  </p>
                ) : null}

                {isHarmony ? (
                  <>
                    <label>
                      <span>{presentationLabels.labels.pureline_configuration_label}</span>
                      <select
                        value={product.sku}
                        onChange={(event) => {
                          const path = `/systems/${event.target.value.toLowerCase()}`;
                          if (path !== product.public_path) onNavigate(path, true);
                        }}
                      >
                        {configurationFamily.configurations.map((configuration) => (
                          <option key={configuration.sku} value={configuration.sku}>
                            {configuration.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="product-ownership-guidance">
                      {configurationFamily.configurations.find(
                        (configuration) => configuration.sku === product.sku)?.details}
                    </p>
                  </>
                ) : null}
                {configurationLoading ? (
                  <p role="status">Updating configuration…</p>
                ) : null}
                {isHarmony ? (
                  <HarmonyCartridgeConfigurator
                    sku={product.sku}
                    selections={cartridgeSelections}
                    onChange={(housing: PurelineHousingPosition, choice: PurelineHousingChoice) =>
                      setCartridgeSelections((old) => ({ ...old, [housing]: choice }))}
                  />
                ) : null}
                {isHarmony ? <PureLineMaintenanceNotice /> : null}
              </section>
            ) : null}

            {product.variants.length > 0 ? (
              <section
                className="product-variant-selector"
                aria-labelledby="product-variant-selector-heading"
              >
                <p className="eyebrow">Configuration</p>
                <h2
                  id="product-variant-selector-heading"
                  className="product-detail-section-title"
                >
                  {presentationLabels.labels.system_size_heading}
                </h2>
                <label>
                  <span>{presentationLabels.labels.media_volume_label}</span>
                  <select
                    value={selectedVariant?.id ?? product.variants[0].id}
                    onChange={(event) => {
                      setSelectedVariantId(event.target.value);
                      setSelectedImageIndex(0);
                    }}
                  >
                    {product.variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.option_values.media_volume ?? variant.display_name}
                      </option>
                    ))}
                  </select>
                </label>
              </section>
            ) : null}

            {availability.lifecycle_status === "soon_discontinued" ? (
              <aside className="product-availability product-lifecycle-notice">
                <p className="eyebrow">Availability</p>
                <h2 className="product-detail-section-title">Soon to be discontinued</h2>
                <p>Availability may be limited as this system approaches end of sale.</p>
              </aside>
            ) : availability.lifecycle_status === "discontinued" ? (
              <aside className="product-availability product-lifecycle-notice">
                <p className="eyebrow">Availability</p>
                <h2 className="product-detail-section-title">Discontinued</h2>
                <p>This system is no longer offered.</p>
              </aside>
            ) : null}

            {availability?.status === "out_of_stock" ? (
              <aside
                className="product-availability product-availability-out"
                aria-labelledby="product-availability-heading"
              >
                <p className="eyebrow">Availability</p>
                <h2
                  id="product-availability-heading"
                  className="product-detail-section-title"
                >
                  Out of stock
                </h2>

                {availability.expected_available_on !== null ? (
                  <p>
                    Expected availability: {new Date(`${availability.expected_available_on}T00:00:00`).toLocaleDateString()}
                  </p>
                ) : availability.estimated_lead_time !== null ? (
                  <p>
                    Estimated availability: {availability.estimated_lead_time}
                  </p>
                ) : (
                  <p>
                    We&apos;ll update the timing here as soon as we have a reliable estimate.
                  </p>
                )}

                {availability.can_notify_when_in_stock ? (
                  <div className="stock-notification-form">
                    <label>
                      <span>Email for availability notice</span>
                      <input
                        {...exactEntryProps}
                        type="email"
                        autoComplete="email"
                        value={notificationEmail}
                        onChange={(event) => {
                          setNotificationEmail(event.target.value);
                          setNotificationState("idle");
                          setNotificationMessage(null);
                        }}
                      />
                    </label>
                    <div className="stock-notification-actions">
                      <button
                        type="button"
                        className="primary-button"
                        disabled={
                          notificationState === "saving"
                          || notificationState === "cancelling"
                        }
                        onClick={() => void handleStockNotification()}
                      >
                        {notificationState === "saving"
                          ? "Saving…"
                          : notificationState === "saved"
                            ? "Notification requested ✓"
                            : "Notify When in Stock"}
                      </button>
                      <button
                        type="button"
                        className="text-button compact"
                        disabled={
                          notificationState === "saving"
                          || notificationState === "cancelling"
                        }
                        onClick={() => void handleStockNotificationCancellation()}
                      >
                        {notificationState === "cancelling"
                          ? "Cancelling…"
                          : notificationState === "cancelled"
                            ? "Request cancelled"
                            : "Cancel availability notice"}
                      </button>
                    </div>
                    <small>
                      We&apos;ll email you once, after we&apos;ve confirmed this system
                      is available again.
                    </small>
                    {notificationMessage !== null ? (
                      <p role="status">{notificationMessage}</p>
                    ) : null}
                  </div>
                ) : null}
              </aside>
            ) : null}

            <div className="detail-commerce">
              {isHarmonyTwoCf ? (
                <p className="detail-policy">2.0 cf Harmony — price provided with quote</p>
              ) : pricing.display_price
              && pricing.amount_minor
                !== null
              && pricing.currency
                !== null ? (
                <strong className="detail-price">
                  {formatPrice(
                    pricing.amount_minor,
                    pricing.currency,
                  )}
                </strong>
              ) : (
                <p className="detail-policy">
                  {pricing.action === "REQUEST_QUOTE"
                    ? "Priced by quote"
                    : pricing.action_label}
                </p>
              )}

              {effectiveTankFinish === "neoprene" ? (
                <p className="product-ownership-guidance">The price shown does not include the optional neoprene jacket. We confirm the total in your quote.</p>
              ) : null}

              {commerceError !== null ? (
                <p
                  className="commerce-error"
                  role="alert"
                >
                  {commerceError}
                </p>
              ) : null}

              <button
                type="button"
                className="detail-primary-action"
                disabled={
                  addingToCart
                  || configurationLoading
                  || (!isHarmonyTwoCf && (availability.status === "out_of_stock" || availability.status === "discontinued")
                    && !availability.can_inquire)
                }
                onClick={() => {
                  void handlePrimaryAction();
                }}
              >
                {addingToCart
                  ? "Adding…"
                  : isHarmonyTwoCf ? "Request 2.0 cf quote"
                  : (availability.status === "out_of_stock" || availability.status === "discontinued")
                    ? (availability.can_inquire ? "Send inquiry" : "Unavailable")
                    : pricing.action === "ADD_TO_CART" && (fittingEligible || fittingForInquiry !== null || customizationNote !== null)
                      ? "Request configuration quote"
                      : pricing.action_label}
              </button>

              {pricing.action === "REQUEST_QUOTE" || isHarmonyTwoCf ? (
                <p className="detail-reassurance">
                  A quote request is not an order. We confirm fit, availability and
                  your final price with you before anything is purchased.
                </p>
              ) : null}

              <InstallationServicesNotice />
            </div>

            {presentation.education !== null ? (
              <aside
                className="product-technology-note"
                aria-label="About CLEAR Technology"
              >
                <p className="eyebrow">
                  CLEAR Technology
                </p>
                <h2 className="product-detail-section-title">
                  How CLEAR works
                </h2>
                <p className="product-technology-explanation">
                  {presentation.education}
                </p>

                {presentation.technologyFacts.length > 0 ? (
                  <div className="product-technology-terms">
                    <p className="product-technology-terms-title">
                      CLEAR terminology
                    </p>
                    <dl>
                      {presentation.technologyFacts.map((fact) => (
                        <div key={fact.label}>
                          <dt>{fact.label}</dt>
                          <dd>{fact.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : null}

                {presentation.technologyGuidance !== null ? (
                  <p className="product-technology-guidance">
                    {presentation.technologyGuidance}
                  </p>
                ) : null}
              </aside>
            ) : null}


            {presentation.installationFacts.length > 0 ? (
              <section
                className="product-installation"
                aria-labelledby="product-installation-heading"
              >
                <p className="eyebrow">
                  Care &amp; maintenance
                </p>
                <h2
                  id="product-installation-heading"
                  className="product-detail-section-title"
                >
                  Designed for straightforward ownership.
                </h2>

                <dl className="product-facts">
                  {presentation.installationFacts.map((fact) => (
                    <div key={fact.label}>
                      <dt>{fact.label}</dt>
                      <dd>{fact.value}</dd>
                    </div>
                  ))}
                </dl>

                {presentation.ownershipGuidance !== null ? (
                  <p className="product-ownership-guidance">
                    {presentation.ownershipGuidance}
                  </p>
                ) : null}
              </section>
            ) : null}

            {product.replacements.length > 0 ? (
              <section
                className="product-options"
                aria-labelledby="product-replacements-heading"
              >
                <p className="eyebrow">Current alternatives</p>
                <h2
                  id="product-replacements-heading"
                  className="product-detail-section-title"
                >
                  Recommended replacement
                </h2>
                <p className="product-options-intro">
                  Our recommended current alternative to this system.
                </p>

                <div className="product-option-list">
                  {product.replacements.map((replacement) => (
                    <article
                      className="product-option-row"
                      key={`replacement-${replacement.id}`}
                    >
                      <div>
                        <p className="product-option-type">Replacement</p>
                        <h3>{replacement.name}</h3>
                        {replacement.system_type !== null ? (
                          <p className="product-option-system-type">
                            {replacement.system_type}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          onNavigate(replacement.public_path);
                        }}
                      >
                        View replacement
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            {product.options_accessories.length > 0 ? (
              <section
                className="product-options"
                aria-labelledby="product-options-heading"
              >
                <p className="eyebrow">Options &amp; accessories</p>
                <h2
                  id="product-options-heading"
                  className="product-detail-section-title"
                >
                  Compatible additions
                </h2>
                <p className="product-options-intro">
                  Additions we offer for this system.
                </p>

                <div className="product-option-list">
                  {product.options_accessories.map((option) => (
                    <article
                      className="product-option-row"
                      key={`${option.relationship_type}-${option.id}`}
                    >
                      <div>
                        <p className="product-option-type">
                          {relationshipLabel(option.relationship_type)}
                        </p>
                        <h3>{option.name}</h3>
                        {option.system_type !== null ? (
                          <p className="product-option-system-type">
                            {option.system_type}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          onNavigate(option.public_path);
                        }}
                      >
                        View {relationshipLabel(option.relationship_type).toLowerCase()}
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            {product.manufacturer_claims.length > 0 ? (
              <section
                className="product-manufacturer-claims"
                aria-labelledby="product-manufacturer-claims-heading"
              >
                <p className="eyebrow">From the manufacturer</p>
                <h2
                  id="product-manufacturer-claims-heading"
                  className="product-detail-section-title"
                >
                  Manufacturer-stated claims
                </h2>
                <p className="product-claims-intro">
                  These statements come from the manufacturer. The source is shown
                  with each one.
                </p>
                <div className="product-claim-list">
                  {product.manufacturer_claims.map((claim) => (
                    <article className="product-claim-card" key={`${claim.claim_text}-${claim.source_reference}`}>
                      <span className="product-claim-provenance">{claim.provenance_label}</span>
                      <p>{claim.claim_text}</p>
                      <small>Source: {claim.source_reference}</small>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}

            {specificationRows.length > 0 ? (
              <section
                className="product-specifications"
                aria-labelledby="product-specifications-heading"
              >
                <p className="eyebrow">System details</p>
                <h2
                  id="product-specifications-heading"
                  className="product-detail-section-title"
                >
                  Specifications
                </h2>

                <dl className="product-facts">
                  {specificationRows.map((specification) => (
                    <div key={specification.spec_key}>
                      <dt>{specification.label}</dt>
                      <dd>
                        {specification.value_text}
                        {specification.unit !== null ? ` ${specification.unit}` : ""}
                      </dd>
                    </div>
                  ))}
                  <div>
                    <dt>SKU</dt>
                    <dd>{displaySku}</dd>
                  </div>
                </dl>
              </section>
            ) : (
              <p className="product-reference-line">SKU {displaySku}</p>
            )}

            {product.documents.length > 0 ? (
              <section className="product-documents">
                <h2>Documents</h2>

                <ul>
                  {product.documents.map(
                    (document) => (
                      <li
                        key={
                          document.path
                        }
                      >
                        <a
                          href={
                            document.path
                          }
                        >
                          {document.title}
                        </a>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            ) : null}

            <section
              className="product-support"
              aria-labelledby="product-support-heading"
            >
              <p className="eyebrow">Warranty &amp; support</p>
              <h2
                id="product-support-heading"
                className="product-detail-section-title"
              >
                Support for your system.
              </h2>
              <p>
                Manufacturer warranty coverage applies to residential use only. When
                the manufacturer&apos;s warranty document is available for this system,
                you&apos;ll find it on this page. Have a warranty or product question?
                Send it to us and we&apos;ll help; the manufacturer&apos;s warranty
                terms apply as written.
              </p>
              <details className="product-support-request">
                <summary>Start a warranty or support request</summary>
                <SupportRequestForm
                  account={account}
                  productId={product.id}
                  productName={contactProductName}
                  defaultKind="warranty"
                />
              </details>
              <p className="product-support-email">
                <BusinessContactLine />
              </p>
            </section>
          </div>
        </section>
      </main>
    </>
  );
}
