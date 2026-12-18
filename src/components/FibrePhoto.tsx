import { useState } from "react";
import type { Material } from "../data/materials";
import { photoFor, photoUrl } from "../data/photos";
import { colourFor, weaveFor } from "../lib/swatch";
import { Swatch } from "./Swatch";

interface Props {
  material: Material;
  className?: string;
  /** Rendered size in CSS pixels, used to pick the image width. */
  size?: number;
}

/** A real photo of the fibre, or the drawn swatch if the photo can't load. */
export function FibrePhoto({ material, className, size = 240 }: Props) {
  const [failed, setFailed] = useState(false);
  const photo = photoFor(material.id);
  if (!photo || failed) {
    return <Swatch className={className} weave={weaveFor(material)} colour={colourFor(material.id)} />;
  }
  return (
    <img
      className={`${className ?? ""} fibre-photo`}
      src={photoUrl(photo, size * 2, size * 2)}
      alt={photo.alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
