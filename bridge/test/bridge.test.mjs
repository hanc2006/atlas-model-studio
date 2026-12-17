import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createBridge, validateConfig, parseProgress, sshArgs } from '../atlas-bridge.mjs';

const cfg = { sshHost:'gpu.example.com', sshUser:'root', sshPort:22, remoteBaseDir:'/workspace', comfyPort:8188 };
test('SSH target and installer paths reject shell injection, unsafe traversal and invalid ports',()=> {
  for(const patch of [{sshHost:'-oProxyCommand=bad'},{sshHost:'x;bad'},{sshUser:'root;bad'},{remoteBaseDir:'/tmp/../root'},{remoteBaseDir:'/tmp/$HOME'},{remoteBaseDir:'/tmp/with space'},{comfyArgs:'--port 8188;evil'},{sshPort:0},{comfyPort:65536},{pytorchCudaIndex:'https://evil.test/whl'},{customNodesList:['file:///tmp/x']},{hfModelsList:['x/y|../x|loras']}]) assert.throws(()=>validateConfig({...cfg,...patch}));
  const valid=validateConfig({...cfg,comfyArgs:'--lowvram',customNodesList:['https://github.com/Comfy-Org/ComfyUI-Manager']});
  assert.equal(sshArgs(valid).at(-2),'root@gpu.example.com'); assert.equal(sshArgs(valid).at(-1),'python3 -');
});
test('installer progress requires one of four stages and keeps labels separate',()=> {
  assert.deepEqual(parseProgress('@@PROGRESS:{"pct":32,"stage":2,"total":4,"label":"Attention","detail":"Building"}'),{pct:32,stageIndex:2,stageTotal:4,stageLabel:'Attention',stageDetail:'Building'});
  assert.equal(parseProgress('@@PROGRESS:{"pct":30,"stage":5}'),null); assert.equal(parseProgress('bad'),null);
});
const listen=server=>new Promise(r=>server.listen(0,'127.0.0.1',()=>r(server.address().port)));
const close=server=>new Promise(r=>{server.close(r);server.closeAllConnections();});
const localPython = async (_cfg, script) => new Promise((r,j)=> {
  const child=spawn('python3',['-'],{stdio:['pipe','pipe','pipe']});let out='',err='';
  child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);child.on('error',j);child.on('close',code=>code===0?r(out):j(Error(err)));child.stdin.end(script);
});
async function until(request, predicate) {
  const limit=Date.now()+10000;
  for(;;) { const result=await request(); if(predicate(result)) return result; if(Date.now()>limit) throw Error(JSON.stringify(result)); await new Promise(r=>setTimeout(r,100)); }
}
test('paired API uploads installer, persists jobs, reattaches after bridge restart, reports warnings, starts and health-checks',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-test-')),state=join(root,'state'),installer=join(root,'fixture.py');
  const health=createServer((req,res)=>{res.writeHead(200);res.end('{}');}); const hp=await listen(health);
  const source=`import json,pathlib,sys,time\nc=json.loads(pathlib.Path(sys.argv[2]).read_text());base=pathlib.Path(c['paths']['baseDir']);s=base/'comfyui.sh';s.write_text('#!/bin/sh\\nexit 0\\n');s.chmod(0o700)\nprint('@@PROGRESS:{"pct":32,"stage":2,"total":4,"label":"Attention","detail":"Building"}',flush=True)\nprint('[Warn] optional node skipped',flush=True)\ntime.sleep(1)\nprint('@@PROGRESS:{"pct":100,"stage":4,"total":4,"label":"HF Models","detail":"Finished"}',flush=True)\n`;
  await writeFile(installer,source);
  let bridge=await createBridge({stateDir:state,installerPath:installer,exec:localPython,origins:['http://localhost:8080']});let port=await listen(bridge.server);
  const token=bridge.token; const request=async(path,body,auth=true,origin='http://localhost:8080')=> {
    const res=await fetch(`http://127.0.0.1:${port}${path}`,{method:body===undefined?'GET':'POST',headers:{...(auth?{Authorization:`Bearer ${token}`}:{ }),Origin:origin,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {code:res.status,data:await res.json()};
  };
  try {
    assert.equal((await request('/api/health',undefined,false)).code,401);
    assert.equal((await request('/api/health',undefined,true,'https://other.example')).code,403);
    assert.equal((await request('/api/health')).data.name,'Atlas Bridge');
    const preflight=await fetch(`http://127.0.0.1:${port}/api/health`,{method:'OPTIONS',headers:{Origin:'http://localhost:8080','Access-Control-Request-Private-Network':'true'}});assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Private-Network'),'true');
    const config={...cfg,remoteBaseDir:join(root,'gpu'),comfyPort:hp};
    const started=await request('/api/comfyui/install',config);assert.equal(started.code,202);const id=started.data.id;
    await assert.rejects(()=>localPython(cfg,`raise RuntimeError('example')`));
    const beforeDuplicate=(await request(`/api/comfyui/jobs/${id}`)).data; assert.equal(beforeDuplicate.status,'running',JSON.stringify(beforeDuplicate));
    const duplicate=await request('/api/comfyui/install',config);assert.equal(duplicate.code,400,JSON.stringify(duplicate));assert.match(duplicate.data.error,/already running/);
    const running=(await request(`/api/comfyui/jobs/${id}`)).data;assert.equal(running.status,'running');
    await close(bridge.server);bridge=await createBridge({stateDir:state,installerPath:installer,exec:localPython,origins:['http://localhost:8080']});port=await listen(bridge.server);assert.equal(bridge.token,token);
    const recovered=(await request('/api/comfyui/jobs/active',config)).data;assert.equal(recovered.id,id);
    const completed=await until(async()=> (await request(`/api/comfyui/jobs/${id}`)).data,j=>j.status==='completed');
    assert.equal(completed.pct,100);assert.equal(completed.stageIndex,4);assert.match(completed.warnings.join(''),/optional node skipped/);
    await assert.rejects(()=>readFile(join(config.remoteBaseDir,'.atlas/install/config.json')),/ENOENT/);
    const service=await request('/api/comfyui/service',{...config,serviceAction:'status'});assert.equal(service.data.comfyRunning,true);
    const stream=await fetch(`http://127.0.0.1:${port}/api/comfyui/jobs/${id}/stream`,{headers:{Authorization:`Bearer ${token}`}});assert.match(await stream.text(),/"status":"completed"/);
  } finally { await close(bridge.server); await close(health); await rm(root,{recursive:true,force:true}); }
});
test('remote process group cancellation stops installer and records cancelled after reconnect',async()=>{
 const root=await mkdtemp(join(tmpdir(),'atlas-cancel-')),installer=join(root,'fixture.py');await writeFile(installer,"import time\nprint('Running',flush=True)\ntime.sleep(60)\n");
 const bridge=await createBridge({stateDir:join(root,'state'),installerPath:installer,exec:localPython});const port=await listen(bridge.server);
 const request=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${bridge.token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return r.json();};
 try {const config={...cfg,remoteBaseDir:join(root,'gpu')};const start=await request('/api/comfyui/install',config);await until(()=>request(`/api/comfyui/jobs/${start.id}`),j=>j.logs.includes('Running'));const cancel=await request(`/api/comfyui/jobs/${start.id}/cancel`,{});assert.equal(cancel.status,'cancelled');assert.equal((await request('/api/comfyui/jobs/active',config)).status,'cancelled');}
 finally {await close(bridge.server);await rm(root,{recursive:true,force:true});}
});
test('failed installer cannot report completed',async()=>{
 const root=await mkdtemp(join(tmpdir(),'atlas-fail-')),installer=join(root,'fixture.py');await writeFile(installer,'raise RuntimeError("Dependency failed")\n');
 const bridge=await createBridge({stateDir:join(root,'state'),installerPath:installer,exec:localPython});const port=await listen(bridge.server);
 const request=async(path,body)=>{const r=await fetch(`http://127.0.0.1:${port}${path}`,{method:body===undefined?'GET':'POST',headers:{Authorization:`Bearer ${bridge.token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return r.json();};
 try {const start=await request('/api/comfyui/install',{...cfg,remoteBaseDir:join(root,'gpu')});const failed=await until(()=>request(`/api/comfyui/jobs/${start.id}`),j=>j.status==='failed');assert.match(failed.error,/exited with code/);assert.match(failed.logs.join(''),/Dependency failed/);assert.notEqual(failed.pct,100);}
 finally {await close(bridge.server);await rm(root,{recursive:true,force:true});}
});
