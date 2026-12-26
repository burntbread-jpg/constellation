import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url), dir=new URL('data/releases/AL/',root);
const expected='b954747252b640d064bfcca4dfd1678df123f3b7ae73f2b436a8add5797b3ca7';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function manifest(){const m=JSON.parse(await readFile(new URL('manifest.json',dir),'utf8'));if(m.schema!=='constellation-runtime-AL/1'||m.serverSha256!==expected||m.localCommit!=='1911dc88fb43721bfbf54260e4c00d46e33168f1')throw Error('AL release manifest drift');return m;}
export async function loadALRuntimeSnapshot(){
 const m=await manifest(), out={};
 for(const [key,info] of Object.entries(m.registries)){
  const pieces=[];
  for(const c of info.chunks){if(!/^[a-z0-9_]+-[0-9]{3}\.part$/.test(c.file))throw Error('invalid release path');const b=await readFile(new URL(c.file,dir));if(b.length!==c.bytes||hash(b)!==c.sha256)throw Error('AL release registry fragment drift '+c.file);pieces.push(b);}
  const b=Buffer.concat(pieces);if(b.length!==info.bytes||hash(b)!==info.sha256)throw Error('AL release registry drift '+key);
  out[key]=JSON.parse(b.toString('utf8'));
 }
 if(out.PERSONAL_FACET_AL.edges.length!==289)throw Error('AL release count drift');
 return out;
}
export async function verifyALAssets(){
 const m=await manifest();const actual=await readFile(new URL('dist/server/index.js',root));
 if(hash(actual)!==expected)throw Error('AL release server drift');
 for(const [file,sha] of Object.entries(m.assets)){if(!file.startsWith('dist/')||file.includes('..'))throw Error('invalid release asset path');if(hash(await readFile(new URL(file,root)))!==sha)throw Error('AL release asset drift '+file);}
 console.log('AL runtime release: exact verified server and '+Object.keys(m.assets).length+' assets');
}
