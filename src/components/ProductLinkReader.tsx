import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { bookmarkletHref } from "../lib/shopSnapshot";
import { guessCategoryFromUrl, guessFit } from "../lib/alternatives";
import type { ProductInfo } from "../lib/productPage";

interface Props {
  onRead: (info: ProductInfo) => void;
  /** The page couldn't be read: the link alone still says what the piece is (type, who it's for). */
  onFail: (fromLink: ProductInfo | null) => void;
}

type Status = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "done"; message: string };

/** What the link itself says: ".../paljettiminimekko-027me-33x" is a women's dress. */
function infoFromLink(url: string): ProductInfo | null {
  const category = guessCategoryFromUrl(url) ?? undefined;
  if (!category) return null;
  const fit = guessFit(url, "");
  return { url, category, ...(fit ? { fit } : {}) };
}

const TRY_INSTEAD = "Big stores block this. Use the bookmark below on a computer, or screenshot the composition on your phone.";

export function ProductLinkReader({ onRead, onFail }: Props) {
  const [link, setLink] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const inputId = useId();
  const statusId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!link.trim()) return;
    if (isPreview()) {
      setStatus({ kind: "error", message: "Reading product links needs the deployed app's server. It doesn't run in this preview." });
      return;
    }
    setStatus({ kind: "loading" });
    const url = link.trim();
    let readable: ProductInfo | null = null;
    try {
      const res = await fetch(`/api/product?url=${encodeURIComponent(url)}`);
      const body = (await res.json().catch(() => ({}))) as ProductInfo & { error?: string };
      if (res.status === 404 && !body.error) throw new Error("Product links need the server part of the app, which this host doesn't run.");
      if (!res.ok) throw new Error(body.error ?? "Couldn't read that page.");
      // Only a page with a composition replaces the piece on screen. A name alone (or a page that
      // isn't a product at all) would pair the old grade with the new name.
      if (!body.composition) {
        readable = { ...body, url };
        throw new Error(`Read ${body.name ? `"${body.name}"` : "the page"}, but it doesn't list the fibres.`);
      }
      onRead(body);
      setStatus({ kind: "done", message: `Read ${body.name ?? "the page"}. Check the composition below.` });
    } catch (err) {
      // Whatever the page or its link says about the piece still finds swaps for it.
      const fromLink = infoFromLink(url);
      const info = readable ? { ...fromLink, ...readable, category: readable.category ?? fromLink?.category } : fromLink;
      onFail(info?.category ? (info as ProductInfo) : null);
      setStatus({ kind: "error", message: `${(err as Error).message} ${TRY_INSTEAD}` });
    }
  }

  return (
    <form className="field" onSubmit={submit} noValidate>
      <label htmlFor={inputId}>Product link</label>
      <div className="inline-field">
        <input
          id={inputId}
          type="url"
          inputMode="url"
          placeholder="Paste a product page link from any shop"
          value={link}
          aria-describedby={statusId}
          onChange={(e) => setLink(e.target.value)}
        />
        <button type="submit" className="btn btn-ink" disabled={status.kind === "loading" || !link.trim()}>
          {status.kind === "loading" ? "Reading…" : "Read the page"}
        </button>
      </div>
      <p id={statusId} className={`hint${status.kind === "error" ? " is-error" : ""}`} aria-live="polite">
        {status.kind === "idle" || status.kind === "loading"
          ? "Works with many smaller shops. Big stores such as Zara, H&M and Reserved block it: use the bookmark below."
          : status.message}
      </p>
      <GradeItBookmark />
    </form>
  );
}

/**
 * "Grade it in Weft": a bookmark that reads the product page the shopper has open, in their own
 * browser, where no shop blocks it. React won't render javascript: links, so the address is set
 * on the element directly.
 */
function GradeItBookmark() {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.setAttribute("href", bookmarkletHref(window.location.origin));
  }, []);
  return (
    <div className="bookmarklet">
      <a
        ref={ref}
        className="bookmarklet-chip"
        draggable
        onClick={(e) => {
          // Clicking it here would read Weft's own page: it's meant to be dragged.
          e.preventDefault();
        }}
        title="Drag me to your bookmarks bar"
      >
        Grade it in Weft
      </a>
      <p className="bookmarklet-how">
        <strong>For big stores, on a computer:</strong> drag this to your bookmarks bar once. On any product
        page, click it, and Weft opens with that piece's fibres. It reads the page in your own browser, so
        no shop blocks it. <strong>On a phone:</strong> screenshot the composition and add it under{" "}
        <em>Snap the label</em>.
      </p>
    </div>
  );
}

export function isPreview(): boolean {
  return typeof window !== "undefined" && Boolean((window as { __FABRIC_PREVIEW__?: boolean }).__FABRIC_PREVIEW__);
}
