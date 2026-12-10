import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from './server.js';
const lead={name:'Demo',phone:'+44 7700 900123',email:'demo@example.com',country:'GB',product:'Sofa',quantity:1,comment:''};
test('HTTP contract, persistence, concurrency and retry',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'crm-')); let server; let calls=0; let fail=false;
 const start=async()=>{server=createServer({apiKey:'secret',store:join(dir,'accepted.jsonl'),sendLead:async()=>{calls++;if(fail)throw Error('offline');await new Promise(r=>setTimeout(r,30));}});await new Promise(r=>server.listen(0,'127.0.0.1',r));};
 const stop=()=>new Promise(r=>server.close(r));
 const post=async(body=lead,key='secret')=>(await fetch(`http://127.0.0.1:${server.address().port}/leads`,{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':key},body:JSON.stringify(body)})).status;
 try{await start();assert.equal(await post(lead,'wrong'),401);assert.equal(await post({...lead,quantity:0}),400);assert.equal(await post({...lead,email:'x@gmail'}),400);assert.equal(await post(),201);assert.equal(await post({...lead,phone:'+447700900123'}),409);await stop();await start();assert.equal(await post(),409);fail=true;const other={...lead,comment:'retry'};assert.equal(await post(other),502);fail=false;assert.equal(await post(other),201);const concurrent={...lead,comment:'concurrent'};assert.deepEqual((await Promise.all([post(concurrent),post(concurrent)])).sort(),[201,409]);assert.equal(calls,4);}finally{if(server?.listening)await stop();rmSync(dir,{recursive:true,force:true});}
});
