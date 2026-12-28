import test from 'node:test';
import assert from 'node:assert/strict';
import {writeToDir,canPickDir} from '../lib/exportDir.js';

test('writeToDir writes a file and returns the folder name', async()=>{
  const chunks=[];
  const dir={name:'לקוח',getFileHandle:async(n)=>({createWritable:async()=>({write:async b=>chunks.push([n,b]),close:async()=>{}})})};
  assert.equal(await writeToDir(dir,'x','a/b.docx'),'לקוח');
  assert.equal(chunks[0][0],'a-b.docx');
});
test('writeToDir falls back (null) without a folder or on failure', async()=>{
  assert.equal(await writeToDir(null,'x','a.docx'),null);
  assert.equal(await writeToDir({getFileHandle:async()=>{throw new Error('no');}},'x','a.docx'),null);
  assert.equal(canPickDir(),false);
});
