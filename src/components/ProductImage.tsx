import { useEffect, useState } from "react";
import type { Category } from "../data/alternatives";
import type { Material } from "../data/materials";
import { backdropFor, colourFor, weaveFor } from "../lib/swatch";
import { isPreview } from "./ProductLinkReader";
import { Garment } from "./Garment";

interface Props {
  /** A known photo URL, if we have one. */
  src?: string;
  /** A product page to look the photo up from, when `src` is missing. */
  lookupUrl?: string;
  alt: string;
  material?: Material;
  category?: Category | "";
  swatchKey: string;
  className?: string;
}

/** Remembers looked-up photos for the session so cards don't refetch. */
const lookupCache = new Map<string, Promise<string | undefined>>();

function lookupImage(pageUrl: string): Promise<string | undefined> {
  if (!lookupCache.has(pageUrl)) {
    const request = fetch(`/api/product?url=${encodeURIComponent(pageUrl)}`)
      .then((res) => res.json())
      .then((body: { image?: string }) => body.image)
      .catch(() => undefined);
    lookupCache.set(pageUrl, request);
  }
  return lookupCache.get(pageUrl)!;
}

/**
 * Shows the product photo when there is one, otherwise a drawn fabric swatch.
 * Photos load straight from the shop's image server; if it refuses (some block
 * other sites from showing their images), the swatch takes over.
 */
export function ProductImage({ src, lookupUrl, alt, material, category, swatchKey, className }: Props) {
  const [found, setFound] = useState<string | undefined>(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFound(src);
    setFailed(false);
    if (src || !lookupUrl || isPreview()) return;
    let cancelled = false;
    lookupImage(lookupUrl).then((url) => {
      if (!cancelled && url) setFound(url);
    });
    return () => {
      cancelled = true;
    };
  }, [src, lookupUrl]);

  if (found && !failed) {
    return (
      <img
        className={className}
        src={found}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  const colour = colourFor(swatchKey, category);
  return (
    <Garment
      className={className}
      category={category ?? ""}
      weave={weaveFor(material, category)}
      colour={colour}
      backdrop={backdropFor(swatchKey, colour)}
      label={alt ? `${alt}, illustrated` : undefined}
    />
  );
}
