import { useId, type ReactNode } from "react";

interface Props {
  text: string;
  children: ReactNode;
  className?: string;
}

/** A round sticker with text running around the edge, like a magazine cover flash. */
export function RotatingBadge({ text, children, className }: Props) {
  const id = `ring${useId().replace(/:/g, "")}`;
  return (
    <div className={`badge ${className ?? ""}`}>
      <svg className="badge-ring" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <path id={id} d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        </defs>
        <text>
          <textPath href={`#${id}`} startOffset="0" textLength="488" lengthAdjust="spacing">
            {text}
          </textPath>
        </text>
      </svg>
      <div className="badge-centre">{children}</div>
    </div>
  );
}
