import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getInitialBackgroundLogoVisible,
  isBackgroundLogoAllowedPath,
  saveBackgroundLogoVisible,
} from "./theme/backgroundLogo";
import {
  type BubbleStyleId,
  getInitialBubbleStyle,
  saveBubbleStyle,
} from "./theme/floatingBubbles";
import {
  getCurrentAccount,
  logoutAccount,
  requestEmailVerification,
  type AuthenticationStatus,
} from "./api/authentication";
import {
  getBackendHealth,
} from "./api/backend";
import { DEVELOPER_MODE } from "./config/environment";
import {
  type RecommendationContext,
} from "./api/quotes";
import {
  AccountPage,
} from "./components/account/AccountPage";
import {
  AuthDialog,
} from "./components/auth/AuthDialog";
import {
  FloatingBubbles,
} from "./components/background/FloatingBubbles";
import {
  BrandLogo,
} from "./components/brand/BrandLogo";
import {
  DeveloperFooterLogo,
} from "./components/brand/DeveloperFooterLogo";
import {
  FooterCopyright,
} from "./components/brand/FooterCopyright";
import { FooterContact } from "./components/brand/BusinessContactLine";
import {
  CatalogSection,
} from "./components/catalog/CatalogSection";
import {
  ProductDetailPage,
} from "./components/catalog/ProductDetailPage";
import { DEFAULT_PHOTO_SOURCE, type PhotoSource } from "./components/catalog/productMediaRegistry";
import {
  DeveloperControls,
} from "./components/developer/DeveloperControls";
import {
  ShareButton,
} from "./components/share/ShareButton";
import {
  WaterProblemsSection,
} from "./components/home/WaterProblemsSection";
import {
  QuoteDialog,
  type QuoteInquiryContext,
} from "./components/quotes/QuoteDialog";
import {
  SystemRecommendationSection,
} from "./components/recommendation/SystemRecommendationSection";
import {
  ForgotPasswordPage,
} from "./pages/ForgotPasswordPage";
import {
  ResetPasswordPage,
} from "./pages/ResetPasswordPage";
import {
  PolicyStatusPage,
} from "./pages/PolicyStatusPage";
import {
  SupportPage,
} from "./pages/SupportPage";
import {
  VerifyEmailPage,
} from "./pages/VerifyEmailPage";
import {
  getInitialAppearance,
  saveAppearance,
  type AppearanceMode,
} from "./theme/appearance";
import {
  DEFAULT_LOGO_VARIANT,
  isLogoVariantId,
  type LogoVariantId,
} from "./theme/branding";
import {
  DEFAULT_THEME,
  isThemeId,
  type ThemeId,
} from "./theme/themes";
import {
  getInitialTypography,
  saveTypography,
  type TypographySchemeId,
} from "./theme/typography";

type BackendState =
  | "checking"
  | "online"
  | "offline";

const THEME_STORAGE_KEY =
  "dacqua-dolce-theme-v2";

// v3 (2026-11-15): header and footer now show the same artwork; bumping the
// key returns every visitor to the default (Metallic / Aqua, no subtitle).
const LOGO_STORAGE_KEY =
  "dacqua-dolce-logo-v3";

function getInitialTheme(): ThemeId {
  const storedTheme =
    localStorage.getItem(
      THEME_STORAGE_KEY,
    );

  if (
    storedTheme !== null
    && isThemeId(storedTheme)
  ) {
    return storedTheme;
  }

  return DEFAULT_THEME;
}

function getInitialLogo(): LogoVariantId {
  const storedLogo =
    localStorage.getItem(
      LOGO_STORAGE_KEY,
    );

  if (
    storedLogo !== null
    && isLogoVariantId(storedLogo)
  ) {
    return storedLogo;
  }

  return DEFAULT_LOGO_VARIANT;
}


const OPERATIONS_ROLE_NAMES = new Set([
  "employee",
  "manager",
  "administrator",
  "developer",
]);

const LazyOperationsPage = lazy(
  () => import(
    "./components/operations/OperationsPage"
  ).then((module) => ({
    default: module.OperationsPage,
  })),
);

function OperationsRouteLoading() {
  return (
    <main
      id="main-content"
      className="operations-shell"
      tabIndex={-1}
    >
      <section
        className="operations-route-loading"
        role="status"
        aria-live="polite"
      >
        <p className="eyebrow">Operations</p>
        <h1>Restoring your workspace…</h1>
        <p>Loading the Operations workspace.</p>
      </section>
    </main>
  );
}

type CustomerSiteFooterProps = {
  logoVariant: LogoVariantId;
  controlsOpen: boolean;
  onToggleControls: () => void;
  backendState: BackendState;
  onNavigate: (path: string) => void;
};

function CustomerSiteFooter({
  logoVariant,
  controlsOpen,
  onToggleControls,
  backendState,
  onNavigate,
}: CustomerSiteFooterProps) {
  return (
    <footer className="site-footer">
      <DeveloperFooterLogo
        variant={logoVariant}
        controlsOpen={controlsOpen}
        onToggleControls={onToggleControls}
      />

      <div className="site-footer-meta">
        <FooterContact />

        <nav
          className="footer-policy-links"
          aria-label="Policies"
        >
          <a
            href="/privacy"
            onClick={(event) => {
              event.preventDefault();
              onNavigate("/privacy");
            }}
          >
            Privacy
          </a>

          <a
            href="/terms"
            onClick={(event) => {
              event.preventDefault();
              onNavigate("/terms");
            }}
          >
            Terms &amp; Policies
          </a>
        </nav>

        <FooterCopyright />

        {DEVELOPER_MODE ? (
          <div className="development-status">
            <span
              className={
                `status-dot `
                + `status-${backendState}`
              }
              aria-hidden="true"
            />

            Local API: {backendState}
          </div>
        ) : null}
      </div>
    </footer>
  );
}

function hasOperationsRole(
  account: AuthenticationStatus | null,
): boolean {
  return (
    account?.roles.some((role) =>
      OPERATIONS_ROLE_NAMES.has(role),
    ) ?? false
  );
}

export function App() {
  const [
    backendState,
    setBackendState,
  ] = useState<BackendState>(
    "checking",
  );

  const [theme, setTheme] =
    useState<ThemeId>(
      getInitialTheme,
    );

  const [appearance, setAppearance] =
    useState<AppearanceMode>(
      getInitialAppearance,
    );

  const [
    typography,
    setTypography,
  ] = useState<TypographySchemeId>(
    getInitialTypography,
  );

  const [
    logoVariant,
    setLogoVariant,
  ] = useState<LogoVariantId>(
    getInitialLogo,
  );

  const [account, setAccount] =
    useState<
      AuthenticationStatus | null
    >(null);

  const [
    pendingAuthentication,
    setPendingAuthentication,
  ] = useState<
    AuthenticationStatus | null
  >(null);

  const [
    accountReady,
    setAccountReady,
  ] = useState(false);

  const [
    authDialogOpen,
    setAuthDialogOpen,
  ] = useState(false);

  const [
    quoteInquiryContext,
    setQuoteInquiryContext,
  ] = useState<
    Exclude<QuoteInquiryContext, "product"> | null
  >(null);

  const [
    recommendationContext,
    setRecommendationContext,
  ] = useState<RecommendationContext | null>(null);

  // Local Aesthetic Lab presentation only; never persisted or sent to commerce.
  const [photoSource, setPhotoSource] = useState<PhotoSource>(DEFAULT_PHOTO_SOURCE);

  const [
    developerControlsOpen,
    setDeveloperControlsOpen,
  ] = useState(false);

  const [
    backgroundLogoVisible,
    setBackgroundLogoVisible,
  ] = useState<boolean>(
    getInitialBackgroundLogoVisible,
  );

  const [
    bubbleStyle,
    setBubbleStyle,
  ] = useState<BubbleStyleId>(
    getInitialBubbleStyle,
  );

  const [path, setPath] =
    useState(
      window.location.pathname,
    );

  // Phone-width header: the primary navigation collapses behind a Menu button.
  const [primaryNavOpen, setPrimaryNavOpen] =
    useState(false);

  const preserveRouteFocusRef = useRef(false);
  const routeFocusReadyRef =
    useRef(false);

  useEffect(() => {
    document.documentElement
      .dataset.theme = theme;

    localStorage.setItem(
      THEME_STORAGE_KEY,
      theme,
    );
  }, [theme]);

  useEffect(() => {
    document.documentElement
      .dataset.appearance = appearance;

    saveAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    document.documentElement
      .dataset.typography = typography;

    saveTypography(typography);
  }, [typography]);

  useEffect(() => {
    localStorage.setItem(
      LOGO_STORAGE_KEY,
      logoVariant,
    );
  }, [logoVariant]);

  useEffect(() => {
    saveBackgroundLogoVisible(backgroundLogoVisible);
  }, [backgroundLogoVisible]);

  useEffect(() => {
    saveBubbleStyle(bubbleStyle);
  }, [bubbleStyle]);

  useEffect(() => {
    void getBackendHealth()
      .then(() => {
        setBackendState(
          "online",
        );
      })
      .catch(() => {
        setBackendState(
          "offline",
        );
      });
  }, []);

  useEffect(() => {
    void getCurrentAccount()
      .then((currentAccount) => {
        if (
          currentAccount
          === null
        ) {
          setAccount(null);
          setPendingAuthentication(
            null,
          );
          return;
        }

        if (
          currentAccount.authenticated
        ) {
          setAccount(
            currentAccount,
          );
          setPendingAuthentication(
            null,
          );
          return;
        }

        if (
          currentAccount
            .email_verification_required
          || currentAccount.mfa_required
          || currentAccount
            .mfa_enrollment_required
        ) {
          setAccount(null);
          setPendingAuthentication(
            currentAccount,
          );

          if (
            !window.location.pathname
              .startsWith(
                "/verify-email/",
              )
          ) {
            setAuthDialogOpen(true);
          }

          return;
        }

        setAccount(null);
        setPendingAuthentication(
          null,
        );
      })
      .catch(() => {
        setAccount(null);
        setPendingAuthentication(
          null,
        );
      })
      .finally(() => {
        setAccountReady(true);
      });
  }, []);

  useEffect(() => {
    function handlePopState() {
      setPath(
        window.location.pathname,
      );
    }

    window.addEventListener(
      "popstate",
      handlePopState,
    );

    return () => {
      window.removeEventListener(
        "popstate",
        handlePopState,
      );
    };
  }, []);

  useEffect(() => {
    if (!routeFocusReadyRef.current) {
      routeFocusReadyRef.current = true;
      return;
    }
    if (preserveRouteFocusRef.current) {
      preserveRouteFocusRef.current = false;
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById("main-content")
        ?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [path]);

  function navigate(
    nextPath: string,
    preserveScroll = false,
  ) {
    if (
      window.location.pathname
      !== nextPath
    ) {
      window.history.pushState(
        {},
        "",
        nextPath,
      );
    }

    // Family configuration switches opt into scroll/focus preservation.
    // Normal page-to-page navigation retains the existing top/focus behavior.
    preserveRouteFocusRef.current = preserveScroll;
    setPath(nextPath);
    setDeveloperControlsOpen(false);
    setPrimaryNavOpen(false);

    if (!preserveScroll) {
      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    }
  }

  async function signOut() {
    try {
      await logoutAccount();
    } finally {
      setAccount(null);
      setPendingAuthentication(
        null,
      );
      navigate("/");
    }
  }

  async function refreshAuthenticationAfterVerification() {
    try {
      const currentAccount =
        await getCurrentAccount();

      if (currentAccount === null) {
        setAccount(null);
        setPendingAuthentication(
          null,
        );
        return;
      }

      if (currentAccount.authenticated) {
        setAccount(currentAccount);
        setPendingAuthentication(
          null,
        );
        setAuthDialogOpen(false);
        return;
      }

      if (
        currentAccount
          .email_verification_required
        || currentAccount.mfa_required
        || currentAccount
          .mfa_enrollment_required
      ) {
        setAccount(null);
        setPendingAuthentication(
          currentAccount,
        );

        if (
          currentAccount.mfa_required
          || currentAccount
            .mfa_enrollment_required
        ) {
          setAuthDialogOpen(true);
        }

        return;
      }

      setAccount(null);
      setPendingAuthentication(null);
    } finally {
      setAccountReady(true);
    }
  }

  async function cancelPendingAuthentication() {
    try {
      await logoutAccount();
    } finally {
      setPendingAuthentication(
        null,
      );
      setAccount(null);
      setAuthDialogOpen(false);
    }
  }

  const detailMatch = path.match(
    /^\/systems\/([^/]+)\/?$/,
  );

  const detailSlug =
    detailMatch?.[1] ?? null;

  const resetMatch = path.match(
    /^\/reset-password\/([^/]+)\/?$/,
  );

  const resetToken =
    resetMatch?.[1] ?? null;

  const verifyEmailMatch = path.match(
    /^\/verify-email\/([^/]+)\/?$/,
  );

  const verifyEmailToken =
    verifyEmailMatch?.[1] ?? null;

  const isHome =
    path === "/" || path === "";

  // The preference is retained, but protected workspaces never receive the decoration.
  const showBackgroundLogo =
    backgroundLogoVisible && isBackgroundLogoAllowedPath(path);

  // Same pages as the background logo, whether or not the logo is switched on.
  const bubblePreset =
    bubbleStyle !== "off" && isBackgroundLogoAllowedPath(path)
      ? bubbleStyle
      : null;

  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
      >
        Skip to main content
      </a>

      {/* Bubbles first: they sit one layer behind the background logo. */}
      {bubblePreset !== null ? <FloatingBubbles preset={bubblePreset} /> : null}

      {showBackgroundLogo ? (
        <div className="site-background-logo" aria-hidden="true" />
      ) : null}

      <DeveloperControls
        backgroundLogoVisible={backgroundLogoVisible}
        onBackgroundLogoChange={setBackgroundLogoVisible}
        bubbleStyle={bubbleStyle}
        onBubbleStyleChange={setBubbleStyle}
        photoSource={photoSource}
        onPhotoSourceChange={setPhotoSource}
        open={developerControlsOpen}
        onClose={() => {
          setDeveloperControlsOpen(false);
        }}
        theme={theme}
        onThemeChange={setTheme}
        appearance={appearance}
        onAppearanceChange={setAppearance}
        typography={typography}
        onTypographyChange={setTypography}
        logoVariant={logoVariant}
        onLogoVariantChange={
          setLogoVariant
        }
      />

      <AuthDialog
        open={authDialogOpen}
        pendingAuthentication={
          pendingAuthentication
        }
        onClose={() => {
          setAuthDialogOpen(
            false,
          );
        }}
        onAuthenticated={(
          authenticatedAccount,
        ) => {
          setAccount(
            authenticatedAccount,
          );
          setPendingAuthentication(
            null,
          );
          setAccountReady(true);
        }}
        onAuthenticationPending={(
          pendingAccount,
        ) => {
          setAccount(null);
          setPendingAuthentication(
            pendingAccount,
          );
          setAccountReady(true);
        }}
        onCancelPendingAuthentication={() => {
          void cancelPendingAuthentication();
        }}
        onForgotPassword={() => {
          navigate(
            "/forgot-password",
          );
        }}
      />

      <QuoteDialog
        open={quoteInquiryContext !== null}
        productId={null}
        productName={null}
        inquiryContext={
          quoteInquiryContext ?? "general"
        }
        initialEmail={
          account?.email ?? null
        }
        recommendationContext={
          quoteInquiryContext === "recommendation"
            ? recommendationContext
            : null
        }
        onClose={() => {
          setQuoteInquiryContext(
            null,
          );
          setRecommendationContext(null);
        }}
      />

      {path === "/support" ? (
        <div className="support-page-route">
          <SupportPage
            account={account}
            onNavigate={navigate}
          />
          <CustomerSiteFooter
            logoVariant={logoVariant}
            controlsOpen={developerControlsOpen}
            onToggleControls={() => {
              setDeveloperControlsOpen((current) => !current);
            }}
            backendState={backendState}
            onNavigate={navigate}
          />
        </div>
      ) : path === "/privacy" ? (
        <PolicyStatusPage
          kind="privacy"
          onNavigate={navigate}
        />
      ) : path === "/terms" ? (
        <PolicyStatusPage
          kind="terms"
          onNavigate={navigate}
        />
      ) : path === "/operations" ? (
        accountReady ? (
          <Suspense
            fallback={<OperationsRouteLoading />}
          >
            <LazyOperationsPage
              roles={account?.roles ?? []}
              currentUserEmail={account?.email ?? null}
              mfaBypassedInDevelopment={
                account?.mfa_bypassed_in_development === true
              }
              onNavigate={navigate}
              onSignOut={() => {
                void signOut();
              }}
              appearance={appearance}
              logoVariant={logoVariant}
              developerControlsOpen={
                developerControlsOpen
              }
              onToggleDeveloperControls={() => {
                setDeveloperControlsOpen(
                  (current) => !current,
                );
              }}
            />
          </Suspense>
        ) : (
          <OperationsRouteLoading />
        )
      ) : path === "/account" ? (
        <AccountPage
          account={account}
          theme={theme}
          onThemeChange={setTheme}
          appearance={appearance}
          onAppearanceChange={setAppearance}
          onNavigate={navigate}
          onRequestSignIn={() => {
            setAuthDialogOpen(true);
          }}
          onMfaReconfigurationStarted={(
            pendingAccount,
          ) => {
            setAccount(null);
            setPendingAuthentication(
              pendingAccount,
            );
            setAuthDialogOpen(true);
          }}
        />
      ) : path
        === "/forgot-password" ? (
        <ForgotPasswordPage
          onNavigate={navigate}
        />
      ) : verifyEmailToken
        !== null ? (
        <VerifyEmailPage
          token={decodeURIComponent(
            verifyEmailToken,
          )}
          canResend={
            pendingAuthentication
              ?.email_verification_required === true
          }
          onResend={requestEmailVerification}
          onRequestSignIn={() => {
            setAuthDialogOpen(true);
          }}
          onNavigate={navigate}
          onVerified={
            refreshAuthenticationAfterVerification
          }
        />
      ) : resetToken
        !== null ? (
        <ResetPasswordPage
          token={decodeURIComponent(
            resetToken,
          )}
          onNavigate={navigate}
          onResetComplete={() => {
            setAccount(null);
            setAccountReady(true);
            setAuthDialogOpen(true);
          }}
        />
      ) : detailSlug
        !== null ? (
        <div className="product-detail-route">
          <ProductDetailPage
                    photoSource={photoSource}
            slug={decodeURIComponent(
              detailSlug,
            )}
            account={account}
            onNavigate={navigate}
            onRequestSignIn={() => {
              setAuthDialogOpen(true);
            }}
          />

          <CustomerSiteFooter
            logoVariant={logoVariant}
            controlsOpen={developerControlsOpen}
            onToggleControls={() => {
              setDeveloperControlsOpen(
                (current) => !current,
              );
            }}
            backendState={backendState}
            onNavigate={navigate}
          />
        </div>
      ) : isHome ? (
        <main
          id="main-content"
          className="site-shell"
          tabIndex={-1}
        >
          <header className="site-header share-anchor">
            <a
              className="brand-logo-link"
              href="#"
              aria-label="D'Acqua Dolce home"
            >
              <span className="brand-logo-frame">
                <BrandLogo
                  variant={
                    logoVariant
                  }
                  className="brand-logo"
                />
              </span>
            </a>

            <button
              type="button"
              className="site-nav-toggle"
              aria-expanded={primaryNavOpen}
              aria-controls="primary-navigation"
              onClick={() => {
                setPrimaryNavOpen((current) => !current);
              }}
            >
              <span className="site-nav-toggle-icon" aria-hidden="true" />
              {primaryNavOpen ? "Close" : "Menu"}
            </button>

            <nav
              id="primary-navigation"
              aria-label="Primary navigation"
              data-open={primaryNavOpen ? "true" : "false"}
              onClick={(event) => {
                // Choosing any destination or action closes the phone menu.
                if (
                  event.target instanceof Element
                  && event.target.closest("a, button") !== null
                ) {
                  setPrimaryNavOpen(false);
                }
              }}
            >
              <a href="#systems">
                Systems
              </a>

              <a href="#service">
                Service
              </a>

              <a
                href="/support"
                onClick={(event) => {
                  event.preventDefault();
                  navigate("/support");
                }}
              >
                Support
              </a>

              <a href="#about">
                About
              </a>

              {!accountReady ? (
                <button
                  type="button"
                  disabled
                >
                  Checking...
                </button>
              ) : account === null ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthDialogOpen(
                      true,
                    );
                  }}
                >
                  Sign In
                </button>
              ) : (
                <div className="account-controls">
                  <span
                    className="account-email"
                    title={
                      account.email
                      ?? undefined
                    }
                  >
                    {account.email}
                  </span>

                  {hasOperationsRole(
                    account,
                  ) ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigate(
                          "/operations",
                        );
                      }}
                    >
                      Operations
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      navigate(
                        "/account",
                      );
                    }}
                  >
                    Account
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void signOut();
                    }}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </nav>

            <ShareButton
              path={path}
              onOpen={() => {
                setPrimaryNavOpen(false);
              }}
            />
          </header>

          <section className="hero">
            <p className="eyebrow">
              Premium Water Systems
            </p>

            <h1>
              Water,{" "}
              <br />
              Elevated.
            </h1>

            <p className="hero-copy">
              Thoughtfully designed systems
              for the water problems homes
              really have, supported
              throughout the life of the
              system.
            </p>

            <div className="hero-actions">
              <a
                className="primary-button"
                href="#recommend-system"
              >
                Help Me Choose a System
              </a>

              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setQuoteInquiryContext(
                    "general",
                  );
                }}
              >
                Talk to an Expert
              </button>
            </div>
          </section>

          <WaterProblemsSection
            onNavigate={navigate}
            onTalkToExpert={() => {
              setQuoteInquiryContext("general");
            }}
          />

          <CatalogSection
                    photoSource={photoSource}
            onNavigate={navigate}
          />

          <SystemRecommendationSection
            onRequestConsultation={(context) => {
              setRecommendationContext(context);
              setQuoteInquiryContext(
                "recommendation",
              );
            }}
          />

          <section
            id="service"
            className="service-statement"
          >
            <p className="eyebrow">
              Service
            </p>

            <h2>
              Support for your system.
            </h2>

            <p>
              Warranty and product questions
              go straight to our team, and
              the conversation stays in one
              place from the first message
              to the last.
            </p>

            <button
              type="button"
              className="primary-button service-action"
              onClick={() => {
                navigate("/support");
              }}
            >
              Warranty &amp; support
            </button>
          </section>

          <section
            id="about"
            className="brand-statement"
          >
            <p className="eyebrow">
              D&apos;Acqua Dolce
            </p>

            <h2>
              Water is where well-being begins.
            </h2>

            <p>
              It is part of the kitchen,
              the ritual, everyday life,
              and the experience.
            </p>
          </section>

          <CustomerSiteFooter
            logoVariant={logoVariant}
            controlsOpen={developerControlsOpen}
            onToggleControls={() => {
              setDeveloperControlsOpen(
                (current) => !current,
              );
            }}
            backendState={backendState}
            onNavigate={navigate}
          />
        </main>
      ) : (
        <main
          id="main-content"
          className="detail-shell"
          tabIndex={-1}
        >
          <button
            type="button"
            className="text-button"
            onClick={() => {
              navigate("/");
            }}
          >
            ← Home
          </button>

          <h1 className="detail-error-title">
            Page not found.
          </h1>
        </main>
      )}
    </>
  );
}
