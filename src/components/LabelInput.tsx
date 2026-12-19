import { useId, useState, type KeyboardEvent } from "react";
import { BRANDS } from "../data/brands";
import { CATEGORIES, type Category, type Fit } from "../data/alternatives";
import type { ProductInfo } from "../lib/productPage";
import { ProductLinkReader } from "./ProductLinkReader";
import { PhotoReader } from "./PhotoReader";

const EXAMPLES: { label: string; value: string; category: Category; brand: string }[] = [
  { label: "The white tee", value: "100% cotton", category: "tee", brand: "uniqlo" },
  { label: "Stretch jeans", value: "Cotton 98% Elastane 2%", category: "jeans", brand: "levis" },
  { label: "Fleece", value: "100% polyester", category: "hoodie", brand: "shein" },
  { label: "Chunky knit", value: "50% acrylic, 30% nylon, 20% wool", category: "sweater", brand: "hm" },
  { label: "Summer shirt", value: "55% linen, 45% viscose", category: "shirt", brand: "mango" },
  { label: "Lined coat", value: "Shell: 100% polyester. Lining: 100% viscose", category: "jacket", brand: "zara" },
];

type Mode = "link" | "photo" | "type";
const MODES: { id: Mode; label: string }[] = [
  { id: "link", label: "Paste a link" },
  { id: "photo", label: "Snap the label" },
  { id: "type", label: "Type it" },
];

interface Props {
  brandId: string;
  onBrandChange: (id: string) => void;
  category: Category | "";
  onCategoryChange: (category: Category | "") => void;
  fit: Fit | "";
  onFitChange: (fit: Fit | "") => void;
  composition: string;
  onCompositionChange: (value: string) => void;
  onProductRead: (info: ProductInfo) => void;
  /** A link or photo couldn't be read: clear the previous piece, keeping what the link says if anything. */
  onReadFailed: (fromLink?: ProductInfo | null) => void;
}

export function LabelInput(props: Props) {
  const { brandId, onBrandChange, category, onCategoryChange, fit, onFitChange, composition, onCompositionChange, onProductRead, onReadFailed } =
    props;
  const [mode, setMode] = useState<Mode>("type");
  const base = useId();
  const brandField = `${base}-brand`;
  const categoryField = `${base}-category`;
  const fitField = `${base}-fit`;
  const labelField = `${base}-label`;

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (index + (e.key === "ArrowRight" ? 1 : MODES.length - 1)) % MODES.length;
    setMode(MODES[next].id);
    document.getElementById(`${base}-tab-${MODES[next].id}`)?.focus();
  }

  return (
    <div className="fitting">
      <div className="mode-tabs" role="tablist" aria-label="How to add your item">
        {MODES.map((m, i) => (
          <button
            key={m.id}
            id={`${base}-tab-${m.id}`}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            aria-controls={`${base}-panel`}
            tabIndex={mode === m.id ? 0 : -1}
            className="mode-tab"
            onClick={() => setMode(m.id)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div id={`${base}-panel`} role="tabpanel" aria-labelledby={`${base}-tab-${mode}`} className="mode-panel">
        {mode === "link" && <ProductLinkReader onRead={onProductRead} onFail={onReadFailed} />}
        {mode === "photo" && <PhotoReader onRead={onCompositionChange} onFail={() => onReadFailed(null)} />}
        {mode === "type" && (
          <div className="examples">
            <p className="examples-title">Start from a familiar piece</p>
            <ul>
              {EXAMPLES.map((ex) => (
                <li key={ex.label}>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={composition === ex.value}
                    onClick={() => {
                      onCompositionChange(ex.value);
                      onCategoryChange(ex.category);
                      onBrandChange(ex.brand);
                    }}
                  >
                    {ex.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor={labelField}>The label says</label>
        <textarea
          id={labelField}
          rows={3}
          value={composition}
          spellCheck={false}
          placeholder="e.g. 60% cotton, 40% polyester"
          onChange={(e) => onCompositionChange(e.target.value)}
        />
      </div>

      <div className="field-pair">
        <div className="field">
          <label htmlFor={brandField}>Brand (optional)</label>
          <select id={brandField} value={brandId} onChange={(e) => onBrandChange(e.target.value)}>
            <option value="">Any brand / not listed</option>
            {BRANDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={categoryField}>The piece</label>
          <select id={categoryField} value={category} onChange={(e) => onCategoryChange(e.target.value as Category | "")}>
            <option value="">Not sure</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={fitField}>Cut for</label>
          <select id={fitField} value={fit} onChange={(e) => onFitChange(e.target.value as Fit | "")}>
            <option value="">Anyone</option>
            <option value="women">Women</option>
            <option value="men">Men</option>
          </select>
        </div>
      </div>
    </div>
  );
}
