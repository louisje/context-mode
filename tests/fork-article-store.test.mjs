import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {applyMigrations} from '../src/core/store/schema.ts';
import {storeText} from '../src/core/index/text.ts';
import {classifyArticle} from '../src/core/index/article-store.ts';
test('article classification preserves source IDs, original document and session isolation',()=>{
 const raw=new DatabaseSync(':memory:');
 try {
 applyMigrations(raw,0);
 const db={raw,projectKey:'test',path:':memory:'};
 const project={projectKey:'test',worktree:'/test',agent:'pi'};
 const add=(session,path,body)=>{
 const url='https://example.com/'+path;
 const {sourceId}=storeText(db,project,session,'url',url,body,'md');
 classifyArticle(db,project,session,sourceId,url,body);
 return sourceId;
 };
 const a='Shared navigation\n\nUnique alpha\n';
 const b='Shared navigation\n\nUnique beta\n';
 const id=add('one','a',a);
 const other=add('two','b',b);
 const body=id=>raw.prepare('SELECT body FROM chunks WHERE source_id=?').all(id).map(r=>r.body).join('\n');
 assert.match(body(id),/Shared navigation/);
 const second=add('one','b',b);
 assert.doesNotMatch(body(id),/Shared navigation/);
 assert.doesNotMatch(body(second),/Shared navigation/);
 assert.match(body(other),/Shared navigation/);
 assert.match(body(id),/Unique alpha/);
 assert.equal(raw.prepare('SELECT document FROM fetched_articles WHERE source_id=?').get(id).document,a);
 raw.prepare('DELETE FROM sources WHERE id=?').run(id);
 assert.equal(raw.prepare('SELECT document FROM fetched_articles WHERE source_id=?').get(id),undefined);
 }finally{raw.close();}
});
test('v7 to v8 preserves source rows and rolls back article replacement on failure',()=>{
 const raw=new DatabaseSync(':memory:');
 try {
 applyMigrations(raw,0);
 raw.exec('DROP TRIGGER fetched_articles_delete; DROP TABLE fetched_articles; PRAGMA user_version=7');
 const db={raw,projectKey:'test',path:':memory:'};
 const project={projectKey:'test',worktree:'/test',agent:'pi'};
 const url='https://example.com/a';
 const {sourceId}=storeText(db,project,'s','url',url,'Original text','md');
 applyMigrations(raw,7);
 assert.equal(raw.prepare('PRAGMA user_version').get().user_version,8);
 raw.exec("CREATE TRIGGER reject_update BEFORE UPDATE OF chunk_count ON sources BEGIN SELECT RAISE(ABORT,'injected failure'); END");
 assert.throws(()=>classifyArticle(db,project,'s',sourceId,url,'Changed text'),/injected failure/);
 assert.equal(raw.prepare('SELECT document FROM fetched_articles WHERE source_id=?').get(sourceId),undefined);
 assert.equal(raw.prepare('SELECT body FROM chunks WHERE source_id=?').get(sourceId).body,'Original text');
 }finally{raw.close();}
});
test('article classification budget preserves new full text and reports skipped reclassification',()=>{
 const raw=new DatabaseSync(':memory:');
 try {
 applyMigrations(raw,0);
 const db={raw,projectKey:'test',path:':memory:'};
 const project={projectKey:'test',worktree:'/test',agent:'pi'};
 for(let i=0;i<33;i++){
 const url='https://example.com/'+i;
 const body='Shared navigation\n\nUnique article '+i;
 const {sourceId}=storeText(db,project,'s','url',url,body,'md');
 const result=classifyArticle(db,project,'s',sourceId,url,body);
 assert.equal(result.budgetExceeded,i===32);
 if(i===32) assert.match(raw.prepare('SELECT body FROM chunks WHERE source_id=?').get(sourceId).body,/Shared navigation/);
 }
 }finally{raw.close();}
});

test('article byte budget skips reclassification above 4 MiB',()=>{
 const raw=new DatabaseSync(':memory:');
 try {
 applyMigrations(raw,0);
 const db={raw,projectKey:'test',path:':memory:'};
 const project={projectKey:'test',worktree:'/test',agent:'pi'};
 const url='https://example.com/large';
 const {sourceId}=storeText(db,project,'s','url',url,'Original searchable text','md');
 const document='界'.repeat(Math.floor(4*1024*1024/3)+1);
 assert.equal(classifyArticle(db,project,'s',sourceId,url,document).budgetExceeded,true);
 assert.equal(raw.prepare('SELECT body FROM chunks WHERE source_id=?').get(sourceId).body,'Original searchable text');
 assert.equal(raw.prepare('SELECT length(CAST(document AS BLOB)) AS n FROM fetched_articles WHERE source_id=?').get(sourceId).n,Buffer.byteLength(document));
 }finally{raw.close();}
});
