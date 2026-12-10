/**
 * The site's "Share" button and its small panel: the device's own share sheet
 * (where the browser offers one), Copy link, and a QR code to scan with
 * another phone. The link comes from `shareLink.ts`.
 *
 * Used on the home header (`App.tsx`) and on product pages
 * (`ProductDetailPage.tsx`); not on Operations. Put it inside a row marked
 * `share-anchor`: the panel drops down from that row, right-aligned. Every
 * style is in the "Share button (2026-12-09)" section at the end of
 * `src/styles.css`, so the look is changed in that one place.
 *
 * The QR code is drawn locally as inline SVG (qrcode.react, already used for
 * MFA setup), so no URL leaves the page and the CSP needs no change.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { QRCodeSVG } from "qrcode.react";

import { displayUrl, shareableUrl } from "./shareLink";

type CopyState = "idle" | "copied" | "failed";

function canUseNativeShare(url: string): boolean {
  if (typeof navigator.share !== "function") {
    return false;
  }

  return typeof navigator.canShare !== "function"
    || navigator.canShare({ url });
}

/** The pre-Clipboard-API way to copy: select hidden text and run "copy". */
function copyWithSelection(text: string, host: HTMLElement): boolean {
  const previousFocus = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  // Inside the panel, so focusing it doesn't count as leaving the panel.
  host.append(field);
  field.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (previousFocus instanceof HTMLElement) {
      previousFocus.focus();
    }
  }
}

export function ShareButton({
  path,
  onOpen,
}: {
  path: string;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const panelId = useId();
  const headingId = useId();

  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstActionRef = useRef<HTMLButtonElement>(null);
  const urlRef = useRef<HTMLParagraphElement>(null);

  const url = shareableUrl(path);
  const nativeShare = canUseNativeShare(url);

  function close(returnFocus: boolean) {
    setOpen(false);
    setCopyState("idle");

    if (returnFocus) {
      toggleRef.current?.focus();
    }
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    firstActionRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node
        && !rootRef.current?.contains(event.target)
      ) {
        close(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (copyState !== "copied") {
      return;
    }

    const timer = window.setTimeout(() => {
      setCopyState("idle");
    }, 2500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [copyState]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState("copied");
      return;
    } catch {
      // Older browsers and some embedded views refuse the Clipboard API.
    }

    if (rootRef.current !== null && copyWithSelection(url, rootRef.current)) {
      setCopyState("copied");
      return;
    }

    // Leave the address selected so it can be copied by hand.
    if (urlRef.current !== null) {
      window.getSelection()?.selectAllChildren(urlRef.current);
    }
    setCopyState("failed");
  }

  async function shareWithDevice() {
    try {
      await navigator.share({ title: "D'Acqua Dolce", url });
    } catch {
      // Dismissing the share sheet rejects too; the panel simply stays open.
    }
  }

  return (
    <div
      ref={rootRef}
      className="share-control"
      onBlur={(event) => {
        // Tabbing out of the panel closes it, like the phone menu.
        if (
          open
          && event.relatedTarget instanceof Node
          && !event.currentTarget.contains(event.relatedTarget)
        ) {
          close(false);
        }
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        className="share-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => {
          if (open) {
            close(false);
          } else {
            setOpen(true);
            onOpen?.();
          }
        }}
      >
        <svg
          className="share-toggle-icon"
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M12 3v12M7.5 7.5 12 3l4.5 4.5M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="share-toggle-label">Share</span>
      </button>

      <div
        id={panelId}
        className="share-panel"
        role="dialog"
        aria-labelledby={headingId}
        hidden={!open}
      >
        <div className="share-panel-header">
          <h2 id={headingId} className="share-panel-title">
            Share this page
          </h2>

          <button
            type="button"
            className="share-panel-close"
            aria-label="Close"
            onClick={() => {
              close(true);
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <p ref={urlRef} className="share-panel-url">{displayUrl(url)}</p>

        <div className="share-panel-body">
          <div className="share-panel-actions">
            {nativeShare ? (
              <button
                ref={firstActionRef}
                type="button"
                className="share-panel-action"
                onClick={() => {
                  void shareWithDevice();
                }}
              >
                Share using your device
              </button>
            ) : null}

            <button
              ref={nativeShare ? undefined : firstActionRef}
              type="button"
              className="share-panel-action"
              data-copied={copyState === "copied" ? "true" : undefined}
              onClick={() => {
                void copyLink();
              }}
            >
              {copyState === "copied" ? "Link copied" : "Copy link"}
            </button>

            <p
              className="share-panel-status"
              role="status"
              data-state={copyState}
            >
              {copyState === "copied"
                ? "Link copied to the clipboard."
                : copyState === "failed"
                  ? "Couldn't copy automatically. The address above is selected, ready to copy."
                  : ""}
            </p>
          </div>

          <div className="share-panel-qr">
            <QRCodeSVG
              value={url}
              size={168}
              level="M"
              marginSize={2}
              title={`QR code for ${displayUrl(url)}`}
            />
          </div>

          <p className="share-panel-qr-hint">
            Scan with a phone camera to open this page.
          </p>
        </div>
      </div>
    </div>
  );
}
