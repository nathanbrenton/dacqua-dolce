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

import { useToast } from "../toast/ToastProvider";

import { displayUrl, shareableUrl } from "./shareLink";

type CopyState = "idle" | "copied" | "failed";

function canUseNativeShare(url: string): boolean {
  if (typeof navigator.share !== "function") {
    return false;
  }

  return typeof navigator.canShare !== "function"
    || navigator.canShare({ url });
}

/**
 * Copies `text` right away, inside the click. Safari (Mac and iPhone) only
 * allows a copy while the click is still being handled, so this must run
 * before any `await`. It selects the text in a hidden span (iPhones ignore
 * `select()` on a read-only textarea) and also sets the clipboard data in the
 * `copy` event, which is what Safari and Chrome actually write.
 */
function copyDuringClick(text: string, host: HTMLElement): boolean {
  const selection = window.getSelection();
  if (selection === null) {
    return false;
  }

  const previousFocus = document.activeElement;
  const holder = document.createElement("span");
  holder.textContent = text;
  holder.setAttribute("aria-hidden", "true");
  Object.assign(holder.style, {
    position: "fixed",
    top: "0",
    left: "0",
    opacity: "0",
    pointerEvents: "none",
    whiteSpace: "pre",
    userSelect: "text",
    webkitUserSelect: "text",
  });
  // Inside the panel, so the selection doesn't count as leaving the panel.
  host.append(holder);

  let wroteData = false;
  function handleCopy(event: ClipboardEvent) {
    if (event.clipboardData !== null) {
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      wroteData = true;
    }
  }

  const range = document.createRange();
  range.selectNodeContents(holder);
  selection.removeAllRanges();
  selection.addRange(range);
  document.addEventListener("copy", handleCopy);

  try {
    return document.execCommand("copy") || wroteData;
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", handleCopy);
    selection.removeAllRanges();
    holder.remove();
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
  const toast = useToast();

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

  function copied() {
    setCopyState("copied");
    toast.success("Link copied!");
  }

  function couldNotCopy() {
    // Leave the address selected so it can be copied by hand.
    if (urlRef.current !== null) {
      window.getSelection()?.selectAllChildren(urlRef.current);
    }
    setCopyState("failed");
  }

  /** Not async: the first attempt has to happen inside the click (Safari). */
  function copyLink() {
    if (rootRef.current !== null && copyDuringClick(url, rootRef.current)) {
      copied();
      return;
    }

    // Some embedded browsers refuse the old way but allow the Clipboard API.
    if (typeof navigator.clipboard?.writeText === "function") {
      navigator.clipboard.writeText(url).then(copied, couldNotCopy);
      return;
    }

    couldNotCopy();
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
        // Tabbing out of the panel closes it, like the phone menu. Clicks
        // can't trigger this: they keep focus inside (the panel's tabIndex
        // and the toggle's onMouseDown), and clicks outside are handled by
        // the pointerdown listener.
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
        // Safari doesn't focus a button that is clicked; it focuses the nearest
        // focusable ancestor (the page's <main tabIndex={-1}>), which is
        // outside this control, so the panel would close on mousedown and the
        // click would reopen it. Keeping focus where it is lets the click
        // toggle the panel in every browser.
        onMouseDown={(event) => {
          event.preventDefault();
        }}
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
        // Focusable (not in the tab order) so that a click anywhere in the
        // panel keeps focus inside it. Safari, and DuckDuckGo on Apple
        // devices, don't focus clicked buttons: without this, focus jumped to
        // the page's <main tabIndex={-1}>, the onBlur rule on the wrapper
        // closed the panel on mousedown, and Copy link / Send never got their
        // click. Chromium focuses the button itself, so it hid the bug.
        tabIndex={-1}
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
                Send by text, email…
              </button>
            ) : null}

            <button
              ref={nativeShare ? undefined : firstActionRef}
              type="button"
              className="share-panel-action"
              data-copied={copyState === "copied" ? "true" : undefined}
              onClick={copyLink}
            >
              {copyState === "copied" ? "Link copied" : "Copy link"}
            </button>

            <p
              className="share-panel-status"
              role="status"
              data-state={copyState}
            >
              {copyState === "failed"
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
