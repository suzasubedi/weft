import { useId, useState, type FormEvent } from "react";
import type { ProductInfo } from "../lib/productPage";

interface Props {
  onRead: (info: ProductInfo) => void;
  onFail: () => void;
}

type Status = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "done"; message: string };

const TRY_INSTEAD = "Snap the label or type what it says instead.";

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
    try {
      const res = await fetch(`/api/product?url=${encodeURIComponent(link.trim())}`);
      const body = (await res.json().catch(() => ({}))) as ProductInfo & { error?: string };
      if (res.status === 404 && !body.error) throw new Error("Product links need the server part of the app, which this host doesn't run.");
      if (!res.ok) throw new Error(body.error ?? "Couldn't read that page.");
      // Only a page with a composition replaces the piece on screen. A name alone (or a page that
      // isn't a product at all) would pair the old grade with the new name.
      if (!body.composition) {
        throw new Error(`Read ${body.name ? `"${body.name}"` : "the page"}, but it doesn't list the fibres.`);
      }
      onRead(body);
      setStatus({ kind: "done", message: `Read ${body.name ?? "the page"}. Check the composition below.` });
    } catch (err) {
      onFail();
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
          ? "Works with many smaller shops. Big stores such as Zara and H&M block it; for those, snap the label or type it."
          : status.message}
      </p>
    </form>
  );
}

export function isPreview(): boolean {
  return typeof window !== "undefined" && Boolean((window as { __FABRIC_PREVIEW__?: boolean }).__FABRIC_PREVIEW__);
}
