e,t,r){"use strict";
Object.defineProperty(t,"__esModule",{value:!0}),
t.updateStatusBackup247=t.uploadBackup247=t.initBackup247=t.createBackupRecord247=t.uploadFileBackup247=t.generateBackupName247=t.setBackupToRecord=t.createBackupRecord=t.generateBackupName=t.uploadFileBackup=void 0;
t.uploadFileBackup=(n=b(function*(e,t,r){let n={method:"post",maxBodyLength:1/0,url:"https://vlm.vietlacapi.com/api/v1/Attachment",headers:{"Content-Type":"application/json","Espo-Authorization":e},maxContentLength:1/0,maxBodyLength:1/0,data:JSON.stringify({name:t,type:"application/gzip",role:"Attachment",relatedType:"Backup",field:"fileBackup",file:`data:application/gzip;
base64,${r}`})};
try{return(yield g.request(n)).data}catch(e){console.log("error",e.message)}}),
function(e,t,r){return n.apply(this,arguments)});
var n;
t.generateBackupName=(o=b(function*(){const e=new Date;
return`backup-${String(e.getFullYear()).slice(-2)}${String(e.getMonth()+1).padStart(2,"0")}${String(e.getDate()).padStart(2,"0")}-${String(e.getHours()).padStart(2,"0")}${String(e.getMinutes()).padStart(2,"0")}${String(e.getSeconds()).padStart(2,"0")}`}),
function(){return o.apply(this,arguments)});
var o;
t.createBackupRecord=(i=b(function*(e,t,r,n,o){let i={method:"post",maxBodyLength:1/0,url:"https://vlm.vietlacapi.com/api/v1/Backup",headers:{"Content-Type":"application/json","Espo-Authorization":e},data:JSON.stringify({clientId:t,deviceId:r,platform:"JS",licenseId:n,fileBackupId:o})};
try{return(yield g.request(i)).data}catch(e){console.log("error",e.message)}}),
function(e,t,r,n,o){return i.apply(this,arguments)});
var i;
t.setBackupToRecord=(s=b(function*(e,t,r){let n={method:"put",maxBodyLength:1/0,url:`https://vlm.vietlacapi.com/api/v1/Backup/${r}`,headers:{"Content-Type":"application/json","Espo-Authorization":e},data:JSON.stringify({fileBackupId:t})};
try{return(yield g.request(n)).data}catch(e){console.log("error",e.message)}}),
function(e,t,r){return s.apply(this,arguments)});
var s;
t.generateBackupName247=(a=b(function*(){const e=new Date,t=f.get("LicenseInfo"),
r=String(e.getFullYear()).slice(-2),
n=String(e.getMonth()+1).padStart(2,"0"),
o=String(e.getDate()).padStart(2,"0");
return`${t.name}-backup-${r}${n}${o}-sequence`}),
function(){return a.apply(this,arguments)});
var a;
t.uploadFileBackup247=(u=b(function*(e,t,r){let n={method:"post",maxBodyLength:1/0,maxContentLength:1/0,url:"https://vlm.vietlacapi.com/api/v1/Attachment",headers:{"Content-Type":"application/json","X-Api-Key":e},data:JSON.stringify({name:t,type:"application/gzip",role:"Attachment",relatedType:"VlsBackup",field:"backupFile",file:`data:application/gzip;
base64,${r}`})};
try{return(yield g.request(n)).data}catch(e){console.log("error",e.message),
y.default.error("uploadFileBackup247 error",e.message)}}),
function(e,t,r){return u.apply(this,arguments)});
var u;
t.createBackupRecord247=(p=b(function*(e,t,r){let n={method:"post",maxBodyLength:1/0,url:"https://vlm.vietlacapi.com/api/v1/VlsBackup",headers:{"Content-Type":"application/json","X-Api-Key":r},data:JSON.stringify({backupFileId:t,byLicense:e})};
try{return(yield g.request(n)).data}catch(e){console.log("error",e.message),
y.default.error("uploadFileBackup247 error",e)}}),
function(e,t,r){return p.apply(this,arguments)});
var p;
t.initBackup247=(c=b(function*(e,t){const r=f.get("LicenseInfo")||{},n=t||r.name;
let o={method:"post",maxBodyLength:1/0,url:"https://vlm.vietlacapi.com/api/v1/R2Backup",headers:{"Content-Type":"application/json","X-API-Key":e},data:JSON.stringify({keyName:n})};
try{return(yield g.request(o)).data}catch(e){return console.log("initBackup247 error",e.message),
y.default.error("initBackup247 error",e.message),
null}}),
function(e,t){return c.apply(this,arguments)});
var c;
t.uploadBackup247=(l=b(function*(e,t){try{const r=Buffer.from(t,"base64"),
n=yield g.put(e,r,{headers:{"Content-Type":"application/octet-stream",Accept:"*/*"},maxContentLength:1/0,maxBodyLength:1/0,validateStatus:function(){return!0}});
return{status:n.status,success:200===n.status||204===n.status}}catch(e){return console.log("uploadBackup247 error",e.message),
y.default.error("uploadBackup247 error",e.message),
{status:0,success:!1}}}),
function(e,t){return l.apply(this,arguments)});
var l;
t.updateStatusBackup247=(m=b(function*(e,t,r="uploaded"){let n={method:"put",maxBodyLength:1/0,url:`https://vlm.vietlacapi.com/api/v1/R2Backup/${e}`,headers:{"Content-Type":"application/json","X-API-Key":t},data:JSON.stringify({status:r})};
try{return(yield g.request(n)).data}catch(e){return console.log("updateStatusBackup247 error",e.message),
y.default.error("updateStatusBackup247 error",e.message),
null}}),
function(e,t){return m.apply(this,arguments)});
var m,d=h(r("electron-store")),
y=h(r("./app/server/utils/Logger.js"));
function h(e){return e&&e.__esModule?e:{default:e}}function b(e){return function(){var t=e.apply(this,arguments);
return new Promise(function(e,r){return function n(o,i){try{var s=t[o](i),
a=s.value}catch(e){return void r(e)}if(!s.done)return Promise.resolve(a).then(function(e){n("next",e)},function(e){n("throw",e)});
e(a)}("next")})}}const g=r("./node_modules/axios/index.js");
var f=new d.default},