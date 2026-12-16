const fs=require('fs');const lines=fs.readFileSync(process.argv[2],'utf8').split('\n').filter(l=>l.trim()&&!l.startsWith('#'));
const out=lines.map((l,i)=>{const [name,team,role,o,wk,bat,bowl]=l.split('|');return {id:'p'+(i+1),name,lastTeam:team,role,overseas:o==='1',wk:wk==='1',bat:+bat,bowl:+bowl};});
const names=new Set();for(const p of out){if(names.has(p.name))throw new Error('dup '+p.name);names.add(p.name);if(!['BAT','BOWL','AR','WK'].includes(p.role))throw new Error('role '+p.name)}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
const c={};out.forEach(p=>c[p.lastTeam]=(c[p.lastTeam]||0)+1);console.log(out.length,c,'overseas',out.filter(p=>p.overseas).length);
