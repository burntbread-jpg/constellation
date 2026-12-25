import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]||'./dist');
const worker=(await import(pathToFileURL(resolve(root,'server/index.js')).href)).default;
const types={'.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const port=43386;
// Unkeyed public metadata lookup is represented as unavailable; no network or production backend calls.
// The actual worker's curated search catalog, all recommendation/guest handlers, histories and ranking run without mock results.
globalThis.fetch=async(input)=>Response.json({error:'external provider unavailable in isolated review'}, {status:503});
const server=createServer(async(req,res)=>{
 try {
  const origin=`http://127.0.0.1:${port}`,url=new URL(req.url||'/',origin);
  if(url.pathname.startsWith('/api/')){
   const chunks=[];for await(const c of req)chunks.push(c);const method=req.method||'GET';const headers=new Headers();
   for(const [key,value] of Object.entries(req.headers)){if(value&&['content-type','accept','origin','referer','sec-fetch-site','cookie','user-agent'].includes(key))headers.set(key,Array.isArray(value)?value.join(','):value)}
   headers.set('x-taste-check','1');headers.set('cf-connecting-ip','isolated-newcomer-01');
   const result=await worker.fetch(new Request(url,{headers,method,...(['GET','HEAD'].includes(method)?{}:{body:Buffer.concat(chunks)})}),{});
   const body=Buffer.from(await result.arrayBuffer()),responseHeaders=Object.fromEntries(result.headers);delete responseHeaders['content-encoding'];delete responseHeaders['content-length'];responseHeaders['cache-control']='no-store';res.writeHead(result.status,responseHeaders);res.end(body);
   console.log(method,url.pathname,result.status);
   return;
  }
  const pathname=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname),file=resolve(root,'.'+pathname);if(!file.startsWith(root+sep)||!(await stat(file)).isFile())throw Error('file unavailable');const bytes=await readFile(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes);
 }catch(error){res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});res.end('Not found');console.error(error.name)}
});
server.listen(port,'127.0.0.1',()=>console.log('Review gateway listening at 127.0.0.1:'+port));
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>server.close(()=>process.exit(0)));
