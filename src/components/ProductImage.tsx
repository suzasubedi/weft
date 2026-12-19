import { useEffect, useState } from "react";
import type { Category } from "../data/alternatives";
import type { Material } from "../data/materials";
import { backdropFor, colourFor, weaveFor } from "../lib/swatch";
import { Garment } from "./Garment";

interface Props {
  /** A known photo URL, if we have one. */
  src?: string;
  alt: string;
  material?: Material;
  category?: Category | "";
  swatchKey: string;
  className?: string;
  /** Photo to show when there is no product photo (the cover uses this). Otherwise a drawing. */
  fallbackSrc?: string;
}

/**
 * Shows the product photo when there is one, otherwise the fallback photo if given,
 * otherwise a drawing of the right garment type in its main fibre's weave. It never
 * shows a photo of a different garment.
 * Photos load straight from the shop's image server; if it refuses (some block
 * other sites from showing their images), the swatch takes over.
 */
export function ProductImage({ src, alt, material, category, swatchKey, className, fallbackSrc }: Props) {
  const [found, setFound] = useState<string | undefined>(src);
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const stand = fallbackSrc;

  useEffect(() => {
    setFound(src);
    setFailed(false);
  }, [src]);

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
        alt={alt}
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
