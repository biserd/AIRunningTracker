import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const locales=readFileSync(new URL('Shared/RunCopy.swift',root),'utf8').match(/languages = (\[.*\])/)[1];
function read(dir,file,lang){
  const result=new Map();
  for(const line of readFileSync(new URL(dir+'/'+lang+'.lproj/'+file+'.strings',root),'utf8').trim().split(/\r?\n/)){
    const match=line.match(/^("(?:[^"\\]|\\.)*") = (".*");$/u);
    assert(match,lang+': malformed entry');
    const key=JSON.parse(match[1]), value=JSON.parse(match[2]);
    assert(!result.has(key)&&value.trim(),lang+': '+key);
    result.set(key,value);
  }
  return result;
}
const tokens=s=>(s.match(/\{\d+\}/g)??[]).sort();
for(const [dir,name] of [['Shared','Localizable'],['Resources','InfoPlist']]){
  const base=read(dir,name,'en');
  for(const lang of JSON.parse(locales)){
    const data=read(dir,name,lang);
    assert.equal(base.size,data.size);
    for(const [k,v] of base) {
      assert(data.has(k),lang+': '+k);
      assert.deepEqual(tokens(v),tokens(data.get(k)),lang+': '+k);
    }
  }
  console.log(name,base.size,'entries checked across',JSON.parse(locales).length,'locales');
  if(name==='Localizable')for(const folder of ['Sources','RunWidget']){
    for(const file of readdirSync(new URL(folder+'/',root)).filter(f=>f.endsWith('.swift'))){
      const source=readFileSync(new URL(folder+'/'+file,root),'utf8');
      for(const [,s] of source.matchAll(/RunCopy\.t\(("(?:[^"\\]|\\.)*")/gu)){
        assert(base.has(JSON.parse(s)),file+': '+s);
      }
    }
  }
}
