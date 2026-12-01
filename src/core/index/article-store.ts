import type { DbHandle, ProjectContext } from "../contracts/types.ts";
import { withWrite } from "../store/db.ts";
import { replaceArticleChunks } from "../store/fts.ts";
import { splitBlocks, classifyBlocks, contentText } from "./article-blocks.ts";
import { chunkText } from "./chunk.ts";

const MAX_CLASSIFICATION_PAGES = 32;
const MAX_CLASSIFICATION_BYTES = 4 * 1024 * 1024;

// Only HTML-derived documents participate. Scope comparisons to the same session and worktree.
export function classifyArticle(db: DbHandle, project: ProjectContext, sessionId: string, sourceId: number, url: string, document: string): { chunks: number; budgetExceeded: boolean } {
  const page = new URL(url); page.hash = "";
  return withWrite(db, ({raw}) => {
    raw.prepare("INSERT INTO fetched_articles VALUES (?, ?, ?, ?)").run(sourceId,page.origin,page.href,document);
    const budget = raw.prepare(`SELECT count(*) AS n, coalesce(sum(bytes),0) AS bytes FROM (SELECT length(CAST(a.document AS BLOB)) AS bytes FROM fetched_articles a JOIN sources s ON s.id=a.source_id WHERE a.origin=? AND s.session_id=? AND s.worktree=? AND s.agent=? LIMIT 33)`).get(page.origin,sessionId,project.worktree,project.agent) as {n:number;bytes:number};
    if (budget.n > MAX_CLASSIFICATION_PAGES || budget.bytes > MAX_CLASSIFICATION_BYTES) {
      return { chunks: Number((raw.prepare("SELECT chunk_count FROM sources WHERE id=?").get(sourceId) as {chunk_count:number}).chunk_count), budgetExceeded: true };
    }
    const rows = raw.prepare(`SELECT a.source_id, a.url, a.document FROM fetched_articles a JOIN sources s ON s.id=a.source_id WHERE a.origin=? AND s.session_id=? AND s.worktree=? AND s.agent=?`).all(page.origin,sessionId,project.worktree,project.agent) as {source_id:number;url:string;document:string}[];
    const pages = rows.map(r => ({...r, blocks:splitBlocks(r.document)}));
    const hashes = new Map<string,Set<string>>();
    for (const p of pages) for (const b of p.blocks) {
      let urls=hashes.get(b.hash); if (!urls) hashes.set(b.hash,urls=new Set()); urls.add(p.url);
    }
    const urls = new Set(pages.map(p=>p.url));
    let count=0;
    for (const p of pages) {
      const result=classifyBlocks({blocks:p.blocks,hostPageCount:urls.size-1,otherPageCount:h=>(hashes.get(h)?.size ?? 1)-1});
      const chunks=chunkText(contentText(result.blocks),"md");
      replaceArticleChunks(raw,p.source_id,{sessionId,worktree:project.worktree,agent:project.agent,kind:"url",label:p.url,createdAt:Date.now()},chunks);
      if(p.source_id===sourceId) count=chunks.length;
    }
    return { chunks: count, budgetExceeded: false };
  });
}
