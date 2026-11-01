import { useId } from "react";
import type { SwatchColour, Weave } from "../lib/swatch";

interface Props {
  weave: Weave;
  colour: SwatchColour;
  className?: string;
  label?: string;
}

/**
 * A drawn fabric swatch: one SVG pattern per weave, tinted with the swatch colour.
 * Used wherever a product photo is missing, so every card still has a picture.
 */
export function Swatch({ weave, colour, className, label }: Props) {
  const id = useId().replace(/:/g, "");
  const pid = `w${id}`;
  const gid = `g${id}`;
  const { bg, fg } = colour;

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
        {weavePattern(weave, pid, fg)}
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill={bg} />
      <rect width="400" height="500" fill={`url(#${pid})`} />
      {/* soft fold of light across the fabric */}
      <rect width="400" height="500" fill={`url(#${gid})`} />
    </svg>
  );
}

export function weavePattern(weave: Weave, id: string, fg: string) {
  const o = { fill: "none", stroke: fg, strokeLinecap: "round" as const };
  switch (weave) {
    case "twill":
      return (
        <pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <line x1="0" y1="3" x2="12" y2="3" {...o} strokeWidth="3" strokeOpacity="0.35" />
          <line x1="0" y1="9" x2="12" y2="9" {...o} strokeWidth="1" strokeOpacity="0.2" />
        </pattern>
      );
    case "plain":
      return (
        <pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse">
          <line x1="0" y1="2.5" x2="10" y2="2.5" {...o} strokeWidth="2.2" strokeOpacity="0.22" />
          <line x1="2.5" y1="0" x2="2.5" y2="10" {...o} strokeWidth="1.6" strokeOpacity="0.18" />
          <line x1="0" y1="7.5" x2="5" y2="7.5" {...o} strokeWidth="2.6" strokeOpacity="0.12" />
        </pattern>
      );
    case "knit":
      return (
        <pattern id={id} width="22" height="20" patternUnits="userSpaceOnUse">
          <path d="M1 2 L11 16 L21 2" {...o} strokeWidth="5" strokeOpacity="0.28" />
          <path d="M1 2 L11 16 L21 2" {...o} strokeWidth="1.2" strokeOpacity="0.35" />
        </pattern>
      );
    case "satin":
      return (
        <pattern id={id} width="400" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <path d="M0 20 C100 6 200 34 400 20" {...o} strokeWidth="14" strokeOpacity="0.12" />
          <path d="M0 20 C100 6 200 34 400 20" {...o} strokeWidth="1" strokeOpacity="0.25" />
        </pattern>
      );
    case "drape":
      return (
        <pattern id={id} width="90" height="500" patternUnits="userSpaceOnUse">
          <path d="M20 0 C40 120 0 260 30 500" {...o} strokeWidth="26" strokeOpacity="0.1" />
          <path d="M65 0 C80 160 45 300 70 500" {...o} strokeWidth="2" strokeOpacity="0.22" />
        </pattern>
      );
    case "fleece":
      return (
        <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="4" r="2.2" fill={fg} fillOpacity="0.18" />
          <circle cx="10" cy="10" r="2.8" fill={fg} fillOpacity="0.14" />
          <circle cx="11" cy="2" r="1.2" fill={fg} fillOpacity="0.2" />
        </pattern>
      );
    case "jersey":
    default:
      return (
        <pattern id={id} width="8" height="9" patternUnits="userSpaceOnUse">
          <path d="M0.5 1 L4 7.5 L7.5 1" {...o} strokeWidth="1.4" strokeOpacity="0.3" />
        </pattern>
      );
  }
}
