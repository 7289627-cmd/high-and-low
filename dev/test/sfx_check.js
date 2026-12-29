const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'_built_web.js'),'utf8');
const SITE=fs.existsSync(__dirname+'/../site')?__dirname+'/../site':__dirname+'/../..'; // working copy, or the repo root
const dir=path.join(SITE,'sfx');
const keys=new Set(['babble1','babble2','babble3']);
let m;const re=/\bsfx\(\s*(['"])([A-Za-z0-9_]+)\1\s*[,)]/g;
while((m=re.exec(src)))keys.add(m[2]);
const km=src.match(/KEYS:\[([^\]]*)\]/);
const listed=km?km[1].split(',').map(s=>s.trim().replace(/['"]/g,'')).filter(Boolean):[];
if(listed.length<40)keys.add('__SFX.KEYS_too_short_'+listed.length);
listed.forEach(k=>keys.add(k));
const later=src.match(/LATER:\[([^\]]*)\]/);
(later?later[1].match(/\w+/g):['__SFX.LATER_missing']).forEach(k=>keys.add(k)); // for the winter knockouts
const missing=[...keys].filter(k=>!fs.existsSync(path.join(dir,k+'.mp3')));
console.log(missing.length?'FAIL sfx files: '+missing.join(','):'PASS sfx files');
if(missing.length)process.exitCode=1;
