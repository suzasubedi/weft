import { useId } from "react";
import type { Category } from "../data/alternatives";
import type { SwatchColour, Weave } from "../lib/swatch";
import { weavePattern } from "./Swatch";

interface Props {
  category: Category | "";
  weave: Weave;
  colour: SwatchColour;
  backdrop: string;
  className?: string;
  label?: string;
}

/**
 * A flat-lay "product shot": the garment's silhouette cut from the fabric it's made of,
 * laid on a colour-block backdrop. Shown whenever there's no real product photo.
 */
export function Garment({ category, weave, colour, backdrop, className, label }: Props) {
  const id = useId().replace(/:/g, "");
  const pid = `gw${id}`;
  const lid = `gl${id}`;
  const shape = SHAPES[category || "tee"];

  return (
    <svg
      className={className}
      viewBox="0 0 400 500"
      preserveAspectRatio="xMidYMid slice"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        {weavePattern(weave, pid, colour.fg)}
        <linearGradient id={lid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.25" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill={backdrop} />
      {/* drop shadow */}
      <path d={shape.body} fill="#000" fillOpacity="0.18" transform="translate(9 12)" />
      <path d={shape.body} fill={colour.bg} />
      <path d={shape.body} fill={`url(#${pid})`} />
      <path d={shape.body} fill={`url(#${lid})`} />
      {shape.details && (
        <path
          d={shape.details}
          fill="none"
          stroke={colour.fg}
          strokeOpacity="0.45"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/** Simple flat-lay outlines, drawn in a 400×500 box. */
const SHAPES: Record<Category, { body: string; details?: string }> = {
  tee: {
    body: "M116 104 L168 82 Q200 108 232 82 L284 104 L352 168 L310 214 L286 192 L286 412 L114 412 L114 192 L90 214 L48 168 Z",
    details: "M168 82 Q200 122 232 82 M114 394 L286 394",
  },
  shirt: {
    body: "M134 86 L172 70 L200 92 L228 70 L266 86 L318 116 L352 336 L316 344 L282 176 L282 436 L118 436 L118 176 L84 344 L48 336 L82 116 Z",
    details:
      "M172 70 L188 108 L200 92 L212 108 L228 70 M200 100 L200 436 M207 140 L207 141 M207 190 L207 191 M207 240 L207 241 M207 290 L207 291 M207 340 L207 341 M84 336 L50 328 M316 336 L350 328",
  },
  sweater: {
    body: "M136 84 Q200 112 264 84 L318 112 L352 338 L314 348 L282 176 L284 432 L116 432 L118 176 L86 348 L48 338 L82 112 Z",
    details:
      "M136 84 Q200 126 264 84 M116 414 L284 414 M116 422 L284 422 M54 322 L86 330 M346 322 L314 330 M160 200 L160 400 M200 200 L200 400 M240 200 L240 400",
  },
  hoodie: {
    body: "M150 92 Q150 34 200 30 Q250 34 250 92 L318 116 L352 338 L314 348 L282 176 L284 432 L116 432 L118 176 L86 348 L48 338 L82 116 Z",
    details:
      "M164 96 Q164 52 200 48 Q236 52 236 96 M188 100 L184 160 M212 100 L216 160 M146 300 L254 300 L240 360 L160 360 Z M116 414 L284 414",
  },
  jacket: {
    body: "M140 70 L176 62 L200 90 L224 62 L260 70 L322 104 L356 350 L318 360 L290 180 L294 462 L106 462 L110 180 L82 360 L44 350 L78 104 Z",
    details:
      "M176 62 L162 120 L200 200 L238 120 L224 62 M200 200 L200 462 M188 250 L188 251 M188 310 L188 311 M140 330 L176 330 M224 330 L260 330",
  },
  jeans: {
    body: "M128 60 L272 60 L290 452 L218 452 L200 178 L182 452 L110 452 Z",
    details:
      "M128 82 L272 82 M200 82 L200 150 M150 82 Q148 120 128 128 M250 82 Q252 120 272 128 M112 430 L180 430 M220 430 L288 430",
  },
  trousers: {
    body: "M124 60 L276 60 L304 456 L216 456 L200 190 L184 456 L96 456 Z",
    details: "M124 82 L276 82 M200 82 L200 150 M110 250 L160 250 L160 320 L104 320 M290 250 L240 250 L240 320 L296 320",
  },
  dress: {
    body: "M168 54 L180 54 L186 102 Q200 112 214 102 L220 54 L232 54 L242 160 L322 452 L78 452 L158 160 Z",
    details: "M158 160 Q200 176 242 160 M200 176 L188 452 M200 176 L236 452",
  },
  activewear: {
    body: "M148 60 L252 60 L268 456 L218 456 L200 176 L182 456 L132 456 Z",
    details: "M148 84 L252 84 M138 436 L180 436 M220 436 L264 436 M246 140 L258 300",
  },
};
