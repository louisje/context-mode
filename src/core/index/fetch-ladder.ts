import { safeFetch } from "../sandbox/fetch.ts";
import { htmlToReadable } from "./html-text.ts";

type Response = Awaited<ReturnType<typeof safeFetch>>;
const media = (r: Response) => r.contentType.split(";")[0].trim().toLowerCase();
const html = (s: string) => /<(?:!doctype\s+html|html|head|body)\b/i.test(s);
const pathKey = (s: string) => s.replace(/\/$/, "").replace(/\.md$/, "");
export function llmsTarget(body: string, page: URL, attempted: string[]): string | undefined {
  for (const line of body.split("\n")) {
    const open = line.indexOf("](");
    const close = line.indexOf(")", open + 2);
    if (open < 0 || close < 0) continue;
    try {
      const target = new URL(line.slice(open + 2, close).trim(), page.origin);
      target.hash = "";
      if (target.origin !== page.origin || target.username || target.password || target.search) continue;
      const key = pathKey(page.pathname);
      const candidate = pathKey(target.pathname);
      if (!(candidate === key || (key.length > 1 && candidate.endsWith(key))) || target.href === page.href || attempted.includes(target.href)) continue;
      return target.href;
    } catch { /* malformed link */ }
  }
}
export async function fetchArticle(url: string, signal: AbortSignal, fetcher = safeFetch): Promise<{ response: Response; fallback?: Response; attempted: string[] }> {
  const response = await fetcher(url, signal);
  const original = new URL(url);
  const attempted: string[] = [];
  if (media(response) !== "text/html") return { response, attempted };
  const readable = htmlToReadable(response.body.toString("utf8"), response.finalUrl);
  if (readable.words > 0 && !readable.sparse) return { response, attempted };
  const page = new URL(response.finalUrl);
  if (original.search || original.username || original.password || page.search || page.username || page.password || page.pathname.endsWith(".md")) return { response, attempted };
  page.hash = "";
  async function probe(target: string): Promise<Response | undefined> {
    attempted.push(target);
    try {
      const r = await fetcher(target, signal, page.origin);
      if (new URL(r.finalUrl).origin !== page.origin) return;
      const text = r.body.toString("utf8").trim();
      if (text && !html(text) && ["text/markdown", "text/plain", ""].includes(media(r))) return r;
    } catch (err) { if (signal.aborted) throw err; }
  }
  const sibling = new URL(page.href);
  sibling.pathname = pathKey(page.pathname) + ".md";
  let fallback = await probe(sibling.href);
  if (!fallback) {
    const index = await probe(new URL("/llms.txt", page).href);
    const target = index && llmsTarget(index.body.toString("utf8"), page, attempted);
    if (target) fallback = await probe(target);
  }
  return { response, attempted, ...(fallback ? { fallback: { ...fallback, contentType: "text/markdown" } } : {}) };
}
