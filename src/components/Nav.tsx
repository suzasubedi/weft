import { SITE } from "../site";

const LINKS = [
  { href: "#check", label: "Check" },
  { href: "#model", label: "Model" },
  { href: "#lookbook", label: "Lookbook" },
  { href: "#fibres", label: "Fibres" },
  { href: "#brands", label: "Brands" },
  { href: "#investigation", label: "Investigation" },
  { href: "#method", label: "Method" },
];

export function Nav() {
  return (
    <header className="nav">
      <div className="wrap nav-inner">
        <a className="nav-mark" href="#top">
          {SITE.name}
        </a>
        <nav aria-label="Sections">
          <ul className="nav-links">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <span className="nav-issue">{SITE.issue}</span>
      </div>
    </header>
  );
}
