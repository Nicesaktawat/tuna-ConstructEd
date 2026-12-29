// Generate the deployable function from the same audited Node worker sources.
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const target=path.join(root,'supabase/functions/tuna/lib');
await mkdir(target,{recursive:true});
const modules=['adaptation','bot','context','engine','learner','pronunciation','providers','rate-limit','reminders','store','telegram','trip','visuals','vocabulary'];
for(const name of modules){
  const src=path.join(root,'src',name+'.js');
  if(name==='visuals'){
    const files=['rice.jpg','apple.png','building.jpg','banana.jpg'];
    const images=Object.fromEntries(await Promise.all(files.map(async f=>[f,(await readFile(path.join(root,'assets/photos',f))).toString('base64')])));
    await writeFile(path.join(target,'bundled-photos.js'),'export const images='+JSON.stringify(images)+';\n');
    let code=await readFile(src,'utf8');
    code=code.replace("import {readFile} from 'node:fs/promises';","import {images} from './bundled-photos.js';");
    code=code.replace("await readFile(new URL('../assets/photos/'+local.file,import.meta.url))","Buffer.from(images[local.file],'base64')");
    await writeFile(path.join(target,name+'.js'),code);
  }else await copyFile(src,path.join(target,name+'.js'));
}
console.log('Edge bundle generated from '+modules.length+' current modules.');
