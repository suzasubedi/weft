/**
 * Fetches a product page on the user's behalf and extracts what Fabric Check needs.
 *
 * Fetching arbitrary URLs from a server is a classic SSRF risk, so this:
 *  - only allows http(s) on default ports, with no credentials in the URL,
 *  - resolves the hostname and refuses private, loopback, link-local and metadata addresses,
 *  - follows at most 4 redirects, re-checking every hop,
 *  - stops after 8 seconds and 3 MB, and only accepts HTML.
 *
 * Remaining gap, documented on purpose: the DNS check and the request resolve separately,
 * so a hostile DNS server could change the answer in between (DNS rebinding). Closing that
 * fully needs a custom agent that pins the checked IP; it's on the README's next-steps list.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseProductPage, type ProductInfo } from "../src/lib/productPage.js";

const TIMEOUT_MS = 8_000;
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const USER_AGENT =
  "Mozilla/5.0 (compatible; FabricCheck/1.0; reads one product page when a user pastes its link)";

export class ReadProductError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function readProduct(rawUrl: string): Promise<ProductInfo> {
  let url = await checkUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    for (let hop = 0; ; hop++) {
      const res = await fetch(url, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location || hop >= MAX_REDIRECTS) throw new ReadProductError(502, "That page redirects too many times.");
        url = await checkUrl(new URL(location, url).toString());
        continue;
      }

      if (res.status === 401 || res.status === 403 || res.status === 429) {
        throw new ReadProductError(
          502,
          "This store blocks automated requests, so the page can't be read. Copy the composition from the page instead.",
        );
      }
      if (!res.ok) throw new ReadProductError(502, `The store answered with error ${res.status}. Check the link and try again.`);

      const type = res.headers.get("content-type") ?? "";
      if (!type.includes("html")) throw new ReadProductError(422, "That link isn't a web page.");

      const html = await readCapped(res);
      return parseProductPage(html, url.toString());
    }
  } catch (err) {
    if (err instanceof ReadProductError) throw err;
    if ((err as Error).name === "AbortError") {
      throw new ReadProductError(504, "The store took too long to answer. Try again, or copy the composition instead.");
    }
    throw new ReadProductError(502, "Couldn't reach that page. Check the link and try again.");
  } finally {
    clearTimeout(timer);
  }
}

/** Shared by the Vercel function and the dev server, so both behave the same. */
export async function handleProductRequest(rawUrl: string | null): Promise<{ status: number; body: unknown }> {
  if (!rawUrl) return { status: 400, body: { error: "Add a product link." } };
  try {
    const info = await readProduct(rawUrl);
    if (!info.composition) {
      return {
        status: 422,
        body: { ...info, error: "Found the page, but not its fibre composition. Copy it from the page instead." },
      };
    }
    return { status: 200, body: info };
  } catch (err) {
    if (err instanceof ReadProductError) return { status: err.status, body: { error: err.message } };
    return { status: 500, body: { error: "Something went wrong reading that page." } };
  }
}

async function checkUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ReadProductError(400, "That doesn't look like a link. It should start with https://");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ReadProductError(400, "Only web links (https://) can be read.");
  }
  if (url.username || url.password || (url.port && url.port !== "80" && url.port !== "443")) {
    throw new ReadProductError(400, "That link can't be read.");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new ReadProductError(400, "Couldn't find that website. Check the link.");
  if (addresses.some(isPrivateAddress)) throw new ReadProductError(400, "That link can't be read.");
  return url;
}

export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase().replace(/^::ffff:/, "");
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224 // multicast and reserved
    );
  }
  return ip === "::" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80");
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break; // Product details are near the top; a truncated page is still worth parsing.
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
