/** Atlas's LOCAL Node.js bridge. Never imported into the hosted web app. */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, chmod } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const stages = ['Core ComfyUI & Venv', 'Attention & Vision GGUF', 'Custom Nodes', 'HF Models'];
export function validateConfig(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid server configuration.');
  const text = (key, fallback = '') => String(data[key] ?? fallback).trim();
  const host = text('sshHost'); const user = text('sshUser', 'root');
  if (!host || !/^[a-zA-Z0-9][a-zA-Z0-9.:-]*$/.test(host) || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(user)) throw Error('Invalid SSH host or user.');
  const port = Number(data.sshPort ?? 22), comfyPort = Number(data.comfyPort ?? 8188);
  if (![port, comfyPort].every(p => Number.isInteger(p) && p >= 1 && p <= 65535)) throw Error('Ports must be between 1 and 65535.');
  const base = text('remoteBaseDir', '/workspace').replace(/\/+$/, '');
  // Installer creates shell control scripts: deliberately disallow metacharacters in paths and arguments.
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(base) || base.split('/').includes('..')) throw Error('Use an absolute base directory without spaces or shell characters.');
  const python = text('pythonBin', 'python3.12'), args = text('comfyArgs');
  if (!/^[a-zA-Z0-9_./-]+$/.test(python) || !/^[a-zA-Z0-9_.,:/= +\-]*$/.test(args)) throw Error('Invalid Python command or ComfyUI arguments.');
  const cuda = text('pytorchCudaIndex', 'https://download.pytorch.org/whl/cu132');
  if (!/^https:\/\/download\.pytorch\.org\/whl\/(cu\d+|cpu)$/.test(cuda)) throw Error('Use an official PyTorch CUDA index.');
  const nodes = data.customNodesList ?? [];
  if (!Array.isArray(nodes) || nodes.length > 100 || nodes.some(n => typeof n !== 'string' || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?$/.test(n))) throw Error('Custom nodes must be GitHub repository URLs.');
  const models = data.hfModelsList ?? [];
  if (!Array.isArray(models) || models.length > 100 || models.some(m => typeof m !== 'string' || !/^[\w.-]+\/[\w.-]+\|[\w./-]+\|[\w/-]+$/.test(m) || m.split(/[|/]/).includes('..'))) throw Error('Model entries must be repo|file|folder with safe paths.');
  return { sshHost: host, sshUser: user, sshPort: port, sshKeyPath: text('sshKeyPath'), remoteBaseDir: base, comfyPort,
    pythonBin: python, comfyArgs: args, pytorchCudaIndex: cuda, action: data.action === 'update' ? 'update' : 'install',
    components: Object.fromEntries(['sageAttention','xformers','flashAttn','allowAttentionSourceBuild','jamepengLlamaCpp','customNodes','bootstrapModels'].map(k => [k, data[k] === true])),
    customNodes: nodes, hfModels: models };
}
export function sshArgs(cfg) {
  const args = ['-o','BatchMode=yes','-o','ConnectTimeout=10','-o','StrictHostKeyChecking=accept-new','-p',String(cfg.sshPort)];
  if (cfg.sshKeyPath) args.push('-i', cfg.sshKeyPath.startsWith('~/') ? join(homedir(), cfg.sshKeyPath.slice(2)) : cfg.sshKeyPath);
  return [...args, `${cfg.sshUser}@${cfg.sshHost}`, 'python3 -'];
}
export function parseProgress(line) {
  if (!line.startsWith('@@PROGRESS:')) return null;
  try { const p = JSON.parse(line.slice(11));
    if (!Number.isFinite(p.pct) || !Number.isInteger(p.stage) || p.stage < 1 || p.stage > 4) return null;
    return { pct: Math.max(0, Math.min(100, p.pct)), stageIndex: p.stage, stageTotal: 4, stageLabel: String(p.label ?? '').slice(0,200), stageDetail: String(p.detail ?? '').slice(0,1000) };
  } catch { return null; }
}
export function runSsh(cfg, script) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('ssh', sshArgs(cfg), { shell: false, stdio: ['pipe','pipe','pipe'] });
    let out = '', err = '', settled = false;
    const finish = (error, result) => { if (settled) return; settled = true; clearTimeout(timer); error ? reject(error) : resolvePromise(result); };
    const timer = setTimeout(() => { child.kill('SIGTERM'); finish(Error('SSH timed out. Check the direct TCP address and key.')); }, 90_000);
    child.stdout.on('data', d => { out += d; if (out.length > 4_000_000) { child.kill(); finish(Error('SSH response exceeded the size limit.')); } });
    child.stderr.on('data', d => { err = (err + d).slice(-12000); });
    child.stdin.on('error', () => {});
    child.on('error', e => finish(e));
    child.on('close', code => finish(code === 0 ? null : Error(err.trim() || `SSH exited with code ${code}.`), out));
    child.stdin.end(script);
  });
}
const payloadScript = (code, payload) => `import json, base64\np=json.loads(base64.b64decode('${Buffer.from(JSON.stringify(payload)).toString('base64')}'))\n${code}\n`;
const probeCode = String.raw`
import os, platform, subprocess, shutil, pathlib, urllib.request

def cmd(args):
    try: return subprocess.check_output(args, stderr=subprocess.DEVNULL, timeout=20).decode().strip()
    except Exception: return ''
base=pathlib.Path(p['remoteBaseDir'])
comfy=base/'ComfyUI'
for candidate in [comfy, base/'comfyui', pathlib.Path('/workspace/ComfyUI'), pathlib.Path('/opt/ComfyUI')]:
    if (candidate/'main.py').is_file(): comfy=candidate; break
mem={}
try:
    for line in pathlib.Path('/proc/meminfo').read_text().splitlines():
        k,v=line.split(':',1); mem[k]=v.strip()
except OSError: pass
cpu=cmd(['lscpu'])
processor=next((line.split(':',1)[1].strip() for line in cpu.splitlines() if line.startswith('Model name:')),platform.processor())
gpu=cmd(['nvidia-smi','--query-gpu=name,memory.total,driver_version','--format=csv,noheader']).splitlines()
g=gpu[0].split(',') if gpu else []
osname=cmd(['bash','-c','. /etc/os-release; echo "$PRETTY_NAME"']) or platform.system()
disk=shutil.disk_usage(base if base.exists() else '/')
py=next((str(c) for c in [comfy/'.venv/bin/python',comfy/'venv/bin/python',pathlib.Path(shutil.which('python3') or '/usr/bin/python3')] if c.is_file()),'python3')
port=p['comfyPort']; running=False
try:
    with urllib.request.urlopen('http://127.0.0.1:%d/system_stats'%port,timeout=3) as r: running=r.status==200
except Exception: pass
print(json.dumps(dict(ok=True,host=platform.node(),os=osname,pythonVersion=cmd([py,'--version']),gpuName=g[0].strip() if g else 'No NVIDIA GPU',gpuVram=g[1].strip() if len(g)>1 else '',cudaDriver=g[2].strip() if len(g)>2 else '',cudaVersion=cmd(['nvidia-smi']),cpuCount=os.cpu_count() or 0,processor=processor,memoryGb=round(int(mem.get('MemTotal','0 kB').split()[0])/1024/1024),diskFreeGb=round(disk.free/1024**3),diskUsedGb=round(disk.used/1024**3),diskTotalGb=round(disk.total/1024**3),comfyInstalled=(comfy/'main.py').is_file(),comfyRunning=running,comfyPort=port,comfyPath=str(comfy),comfyVersion=cmd(['git','-C',str(comfy),'rev-parse','--short','HEAD']),customNodesCount=len(list((comfy/'custom_nodes').glob('*/'))),remoteModelsCount=sum(1 for _ in (comfy/'models/checkpoints').glob('*.safetensors')))))
`;
// The remote worker, not the SSH session, owns the installer process group and durable status.
const worker = String.raw`
import json, os, pathlib, subprocess, sys, signal, time
root=pathlib.Path(sys.argv[1]); status=root/'status.json'; config=root/'config.json'
def put(value):
    tmp=root/'status.tmp'; tmp.write_text(json.dumps(value)); tmp.replace(status)
def cancelled(sig,frame):
    put(dict(status='cancelled',error='Cancelled by user.'))
    try: config.unlink(missing_ok=True)
    finally: sys.exit(143)
signal.signal(signal.SIGTERM,cancelled)
put(dict(status='running'))
try:
    with (root/'install.log').open('ab',buffering=0) as log:
        code=subprocess.call([sys.executable,'-u',str(root/'setup_comfyui.py'),'--config',str(config)],stdout=log,stderr=log)
        if code: put(dict(status='failed',error='Installer exited with code %d.'%code)); sys.exit(code)
        log.write(b'Checking ComfyUI startup and health...\n')
        cfg=json.loads(config.read_text()); port=cfg['paths']['comfyPort']; base=cfg['paths']['baseDir']
        env=dict(os.environ,COMFY_PORT=str(port))
        rc=subprocess.call([str(pathlib.Path(base)/'comfyui.sh'),'start'],stdout=log,stderr=log,env=env)
        import urllib.request
        ready=False
        if rc==0:
            for attempt in range(60):
                try:
                    with urllib.request.urlopen('http://127.0.0.1:%d/system_stats'%port,timeout=2) as r:
                        ready=r.status==200
                    if ready: break
                except Exception: pass
                time.sleep(2)
        if not ready: put(dict(status='failed',error='Installed, but ComfyUI did not pass its health check. Inspect comfyui.log.'))
        else: put(dict(status='completed',error='',pct=100))
except Exception as e: put(dict(status='failed',error=str(e)))
finally: config.unlink(missing_ok=True)
`;
const startCode = String.raw`
import pathlib, os, subprocess, sys, fcntl
base=pathlib.Path(p['base']); root=base/'.atlas'/'install'; root.mkdir(parents=True,exist_ok=True); os.chmod(root,0o700)
lock=(root/'install.lock').open('a')
try: fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
except BlockingIOError: raise RuntimeError('An installation is being started on this server.')
status=json.loads((root/'status.json').read_text()) if (root/'status.json').exists() else {}
pid=int((root/'pid').read_text()) if (root/'pid').exists() else 0
alive=False
if pid:
    try: os.kill(pid,0); alive=True
    except OSError: pass
if alive and status.get('status') not in ['completed','failed','cancelled']: raise RuntimeError('An install is already running on this server.')
for name in ['setup_comfyui.py','worker.py']:
    (root/name).write_bytes(base64.b64decode(p[name])); os.chmod(root/name,0o700)
(root/'config.json').write_text(json.dumps(p['config'])); os.chmod(root/'config.json',0o600)
(root/'install.log').write_text('')
(root/'status.json').write_text(json.dumps(dict(status='queued')))
child=subprocess.Popen([sys.executable,'-u',str(root/'worker.py'),str(root)],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
(root/'pid').write_text(str(child.pid))
print(json.dumps(dict(status='running')))
`;
const statusCode = String.raw`
import pathlib, os, collections, signal
root=pathlib.Path(p['base'])/'.atlas'/'install'
if not (root/'status.json').exists(): print(json.dumps(dict(status='missing',logs=[]))); sys_exit=False
else:
    status=json.loads((root/'status.json').read_text()); pid=int((root/'pid').read_text()) if (root/'pid').exists() else 0
    if p.get('cancel') and status.get('status') in ['queued','running'] and pid:
        try: os.killpg(pid,signal.SIGTERM)
        except ProcessLookupError: pass
        status=dict(status='cancelled',error='Cancelled by user.'); (root/'status.json').write_text(json.dumps(status)); (root/'config.json').unlink(missing_ok=True)
    if status.get('status') in ['queued','running'] and pid:
        try: os.kill(pid,0)
        except ProcessLookupError: status=dict(status='failed',error='Remote installer stopped unexpectedly.')
    with (root/'install.log').open(errors='replace') as log: lines=list(collections.deque(log,maxlen=2000))
    status['logs']=[line.strip()[:1200] for line in lines if line.strip()]; print(json.dumps(status))
`;
const serviceCode = String.raw`
import pathlib, subprocess, os, urllib.request
script=pathlib.Path(p['base'])/'comfyui.sh'
if not script.is_file(): raise RuntimeError('Install ComfyUI first; its control script is missing.')
r=subprocess.run([str(script),p['action']],env=dict(os.environ,COMFY_PORT=str(p['port'])),capture_output=True,text=True,timeout=50)
running=False
try:
    with urllib.request.urlopen('http://127.0.0.1:%d/system_stats'%p['port'],timeout=3) as response: running=response.status==200
except Exception: pass
if r.returncode and p['action']!='status': raise RuntimeError(r.stderr or r.stdout)
print(json.dumps(dict(ok=True,comfyRunning=running,output=(r.stdout+r.stderr)[-4000:])))
`;
export async function createBridge({ token, stateDir = join(homedir(), '.atlas-bridge'), origins, exec = runSsh, installerPath = join(here,'setup_comfyui.py'), hfToken = process.env.HF_TOKEN || '' } = {}) {
  await mkdir(stateDir,{recursive:true,mode:0o700}); await chmod(stateDir,0o700);
  const tokenPath=join(stateDir,'token');
  if (!token) { try { token=(await readFile(tokenPath,'utf8')).trim(); } catch { token=randomBytes(32).toString('hex'); await writeFile(tokenPath,token,{mode:0o600}); } }
  const allowed = new Set(origins || ['http://localhost:8080','http://127.0.0.1:8080','https://id-preview--f0681c32-b1c4-4af6-9ce6-a33ba83bede1.lovable.app']);
  const jobs = new Map();
  const registry=join(stateDir,'jobs.json');
  try { for (const j of JSON.parse(await readFile(registry,'utf8'))) jobs.set(j.id,j); } catch { /* first start */ }
  let saveQueue=Promise.resolve();
  const save=()=> { const text=JSON.stringify([...jobs.values()].slice(-100)); saveQueue=saveQueue.then(()=>writeFile(registry,text,{mode:0o600})); return saveQueue; };
  const scrub = text => hfToken ? String(text).split(hfToken).join('[REDACTED]') : String(text);
  const publicJob = j => ({ id:j.id,status:j.status,pct:j.pct,stageIndex:j.stageIndex,stageTotal:4,stageLabel:j.stageLabel,stageDetail:j.stageDetail,logs:j.logs || [],error:j.error || '',warnings:(j.logs || []).filter(l=>/\[warn\]|warning|\[skip\].*failed/i.test(l)).slice(-30) });
  const refresh = async j => {
    const remote=JSON.parse(await exec(j.cfg,payloadScript(statusCode,{base:j.cfg.remoteBaseDir})));
    j.status=remote.status==='missing'?'failed':remote.status;
    j.error=scrub(remote.error || (remote.status==='missing'?'Remote installation files are missing.':''));
    const logs=(remote.logs || []).map(scrub); j.logs=logs.filter(l=>!l.startsWith('@@PROGRESS:'));
    for (const line of logs) { const p=parseProgress(line); if(p) Object.assign(j,p); }
    if(j.status==='completed') j.pct=100;
    await save(); return publicJob(j);
  };
  const json=(res,code,data)=> { res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); };
  const readBody=async req=> { let body=''; for await(const chunk of req){body+=chunk; if(body.length>128_000) throw Error('Request is too large.');} return JSON.parse(body || '{}'); };
  const server=createServer(async(req,res)=> {
    try {
      const origin=req.headers.origin;
      if(origin && !allowed.has(origin)) return json(res,403,{error:'This page is not an allowed Atlas address.'});
      if(origin) { res.setHeader('Access-Control-Allow-Origin',origin); res.setHeader('Vary','Origin'); }
      if(req.method==='OPTIONS') { res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS'); res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type'); res.setHeader('Access-Control-Allow-Private-Network','true'); res.writeHead(204); return res.end(); }
      const provided=Buffer.from(String(req.headers.authorization || '').replace(/^Bearer /,'')); const expected=Buffer.from(token);
      if(provided.length!==expected.length || !timingSafeEqual(provided,expected)) return json(res,401,{error:'Enter the bridge pairing code.'});
      const url=new URL(req.url,'http://127.0.0.1'); const path=url.pathname;
      if(req.method==='GET' && path==='/api/health') return json(res,200,{ok:true,name:'Atlas Bridge',version:1});
      if(req.method==='POST' && path==='/api/comfyui/probe') { const cfg=validateConfig(await readBody(req)); const result=JSON.parse(await exec(cfg,payloadScript(probeCode,cfg))); return json(res,200,result); }
      if(req.method==='POST' && path==='/api/comfyui/service') { const input=await readBody(req),cfg=validateConfig(input); if(!['start','stop','restart','status'].includes(input.serviceAction)) throw Error('Invalid service action.'); return json(res,200,JSON.parse(await exec(cfg,payloadScript(serviceCode,{base:cfg.remoteBaseDir,port:cfg.comfyPort,action:input.serviceAction})))); }
      if(req.method==='POST' && path==='/api/comfyui/jobs/active') { const cfg=validateConfig(await readBody(req)); const j=[...jobs.values()].reverse().find(j=>j.cfg.sshHost===cfg.sshHost && j.cfg.sshUser===cfg.sshUser && j.cfg.sshPort===cfg.sshPort && j.cfg.remoteBaseDir===cfg.remoteBaseDir); return json(res,200,j ? await refresh(j) : null); }
      if(req.method==='POST' && path==='/api/comfyui/install') {
        const cfg=validateConfig(await readBody(req));
        const id=createHash('sha256').update(`${cfg.sshUser}@${cfg.sshHost}:${cfg.sshPort}:${cfg.remoteBaseDir}`).digest('hex').slice(0,32);
        const script=await readFile(installerPath);
        const setup={action:cfg.action,paths:{baseDir:cfg.remoteBaseDir,comfyPort:cfg.comfyPort,comfyArgs:cfg.comfyArgs,pythonBin:cfg.pythonBin,pytorchCudaIndex:cfg.pytorchCudaIndex},tokens:{hfToken},components:cfg.components,...(cfg.customNodes.length?{customNodes:cfg.customNodes}:{}),hfModels:cfg.hfModels};
        await exec(cfg,payloadScript(startCode,{base:cfg.remoteBaseDir,config:setup,'setup_comfyui.py':script.toString('base64'),'worker.py':Buffer.from(worker).toString('base64')}));
        const job={id,cfg,status:'running',pct:0,stageIndex:1,stageLabel:stages[0],stageDetail:'Installer running remotely.',logs:[]};
        jobs.set(id,job); await save(); return json(res,202,publicJob(job));
      }
      const match=path.match(/^\/api\/comfyui\/jobs\/([a-f0-9]{32})(?:\/(stream|cancel))?$/);
      if(match) {
        const job=jobs.get(match[1]); if(!job) return json(res,404,{error:'Install job not found.'});
        if(req.method==='POST' && match[2]==='cancel') { await exec(job.cfg,payloadScript(statusCode,{base:job.cfg.remoteBaseDir,cancel:true})); return json(res,200,await refresh(job)); }
        if(req.method==='GET' && match[2]==='stream') {
          res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'});
          let closed=false; res.on('close',()=>{closed=true;});
          try { while(!closed) { const snapshot=await refresh(job); if(closed) break; res.write(`event: status\ndata: ${JSON.stringify(snapshot)}\n\n`); if(!['running','queued'].includes(snapshot.status)) break; await new Promise(r=>setTimeout(r,2000)); } }
          catch(e) { if(!closed) res.write(`event: connection-error\ndata: ${JSON.stringify({error:scrub(e.message)})}\n\n`); }
          return res.end();
        }
        if(req.method==='GET' && !match[2]) return json(res,200,await refresh(job));
      }
      return json(res,404,{error:'Endpoint not found.'});
    } catch(e) { if(!res.headersSent) json(res,400,{error:scrub(e.message)}); else res.end(); }
  });
  return {server,token};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.ATLAS_BRIDGE_PORT || 8787);
  const bridge=await createBridge({token:process.env.ATLAS_BRIDGE_TOKEN, origins:process.env.ATLAS_ALLOWED_ORIGINS?.split(',').map(s=>s.trim())});
  bridge.server.listen(port,'127.0.0.1',()=>console.log(`Atlas Bridge: http://127.0.0.1:${port}\nPairing code: ${bridge.token}\nSSH keys stay on this computer. Add your exact Atlas URL to ATLAS_ALLOWED_ORIGINS when needed.`));
}
