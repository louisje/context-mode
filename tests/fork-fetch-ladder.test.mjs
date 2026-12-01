import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchArticle } from '../src/core/index/fetch-ladder.ts';
const page = 'https://example.com/docs/view';
const shell = '<html><head><title>View</title></head><body><div id="root"></div></body></html>';
const res = (url, text, contentType='text/html') => ({finalUrl:url,body:Buffer.from(text),contentType});
const signal = new AbortController().signal;
for (const mode of ['markdown','sibling','llms','missing']) test(mode, async () => {
 const calls=[];
 const result=await fetchArticle(page,signal,async url=>{
 calls.push(url);
 if(url===page) return mode==='markdown'?res(url,'# View','text/markdown'):res(url,shell);
 if(url===page+'.md') return mode==='sibling'?res(url,'# View','text/plain'):res(url,shell);
 if(url.endsWith('/llms.txt')) return res(url,'- [View](/mirror/docs/view.md)','text/plain');
 if(mode==='llms') return res(url,'# View','');
 throw Error('404');
 });
 assert.equal(calls.length,mode==='markdown'?1:mode==='sibling'?2:4);
 assert.equal(Boolean(result.fallback),['sibling','llms'].includes(mode));
 assert.equal(result.response.finalUrl,page);
});

test('fallback origin guard rejects a foreign origin before network access', async () => {
 const {safeFetch}=await import('../src/core/sandbox/fetch.ts');
 await assert.rejects(safeFetch('https://example.invalid/private',signal,'https://example.com'), /CROSS_ORIGIN_FALLBACK/);
});
