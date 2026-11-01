import { useId, useState, type ChangeEvent, type DragEvent } from "react";
import { extractComposition } from "../lib/extractComposition";
import { isPreview } from "./ProductLinkReader";

interface Props {
  onRead: (composition: string) => void;
}

type Status =
  | { kind: "idle" }
  | { kind: "reading"; progress: number }
  | { kind: "error"; message: string }
  | { kind: "done" };

export function PhotoReader({ onRead }: Props) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const statusId = useId();

  async function read(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus({ kind: "error", message: "That file isn't a photo. Choose a JPG, PNG or HEIC image." });
      return;
    }
    if (isPreview()) {
      setStatus({ kind: "error", message: "Photo reading loads its text reader from the deployed site. It doesn't run in this preview." });
      return;
    }

    setStatus({ kind: "reading", progress: 0 });
    try {
      const { readLabelPhoto } = await import("../lib/ocr");
      const text = await readLabelPhoto(file, (progress) => setStatus({ kind: "reading", progress }));
      const composition = extractComposition(text);
      if (!composition) {
        setStatus({
          kind: "error",
          message: "Couldn't find fibre percentages in that photo. Try a closer, flatter, well-lit shot, or type them in.",
        });
        return;
      }
      onRead(composition);
      setStatus({ kind: "done" });
    } catch {
      setStatus({ kind: "error", message: "Couldn't load the text reader. Check your connection and try again." });
    }
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    read(file);
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    read(e.dataTransfer.files?.[0]);
  }

  const reading = status.kind === "reading";

  return (
    <div className="photo-reader">
      <input
        id={inputId}
        className="visually-hidden"
        type="file"
        accept="image/*"
        capture="environment"
        disabled={reading}
        aria-describedby={statusId}
        onChange={onChange}
      />
      <label
        htmlFor={inputId}
        className={`drop${dragging ? " is-dragging" : ""}${reading ? " is-busy" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span className="drop-title">
          {reading ? `Reading the label… ${Math.round(status.progress * 100)}%` : "Take a photo of the care label"}
        </span>
        <span className="drop-sub">{reading ? "Hold tight" : "Or drop an image here"}</span>
        {reading && (
          <span className="drop-progress" aria-hidden="true">
            <span style={{ width: `${Math.round(status.progress * 100)}%` }} />
          </span>
        )}
      </label>
      <p id={statusId} className={`hint${status.kind === "error" ? " is-error" : ""}`} aria-live="polite">
        {status.kind === "error"
          ? status.message
          : status.kind === "done"
            ? "Done. Check what was read below and fix any mistakes."
            : "Read on your device. The photo isn't uploaded."}
      </p>
    </div>
  );
}
