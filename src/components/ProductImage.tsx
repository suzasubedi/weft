import { useEffect, useState } from "react";
import type { Category } from "../data/alternatives";
import type { Material } from "../data/materials";
import { photoFor, photoUrl } from "../data/photos";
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
  /** Photo to show when there is no product photo. Defaults to a photo of the main fibre. */
  fallbackSrc?: string;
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
 * Shows the product photo when there is one, otherwise a real photo of the main
 * fibre (or the fallback given), and a drawn garment only if neither loads.
 * Photos load straight from the shop's image server; if it refuses (some block
 * other sites from showing their images), the swatch takes over.
 */
export function ProductImage({ src, lookupUrl, alt, material, category, swatchKey, className, fallbackSrc }: Props) {
  const [found, setFound] = useState<string | undefined>(src);
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const fibrePhoto = photoFor(material?.id);
  const stand = fallbackSrc ?? (fibrePhoto ? photoUrl(fibrePhoto, 800, 1000) : undefined);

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
  if (stand && !fallbackFailed) {
    return (
      <img
        className={className}
        src={stand}
        alt={fallbackSrc ? alt : (fibrePhoto?.alt ?? alt)}
        loading="lazy"
        decoding="async"
        onError={() => setFallbackFailed(true)}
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
