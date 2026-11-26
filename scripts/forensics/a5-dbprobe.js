const {MongoClient}=require("mongodb");
(async()=>{
 const c=await MongoClient.connect("mongodb://127.0.0.1:7102/?directConnection=true",{serverSelectionTimeoutMS:4000});
 const out=[];
 for(const dbn of ["vls","vls2"]){
  const d=c.db(dbn);
  const names=(await d.listCollections().toArray()).map(x=>x.name);
  out.push(dbn+" COLLECTIONS="+names.join(","));
  const cols=names.filter(n=>/longso|mauso/i.test(n));
  for(const col of cols){
   const C=d.collection(col);
   const tot=await C.countDocuments();
   const noA3=await C.countDocuments({"template.A3":{$exists:false}});
   const noSeal=await C.countDocuments({"template.A3.seal":{$exists:false}});
   const sealNoOffset=await C.countDocuments({"template.A3.seal":{$exists:true},"template.A3.seal.offset":{$exists:false}});
   out.push(` ${col}: total=${tot} missing_A3=${noA3} missing_seal=${noSeal} seal_no_offset=${sealNoOffset}`);
   const doc=await C.findOne({"template.A3.seal.offset":{$exists:true}},{projection:{name:1,lang:1,kind:1,"template.A3.width":1,"template.A3.height":1,"template.A3.cellsPerColumn":1,"template.A3.seal":1,"template.A3.cells":{$slice:3}}});
   if(doc){const cells=(doc.template&&doc.template.A3&&doc.template.A3.cells)||[];out.push("  sample name="+doc.name+" lang="+doc.lang+" kind="+doc.kind+" w="+(doc.template.A3.width)+" h="+doc.template.A3.height+" cpc="+doc.template.A3.cellsPerColumn+" seal="+JSON.stringify(doc.template.A3.seal)+" cell3="+JSON.stringify(cells.map(x=>({t:x.cellType,fs:x.style&&x.style.fontSize,m:x.style&&x.style.margin}))));}
  }
 }
 await c.close(); console.log(out.join("\n"));
})().catch(e=>{console.log("ERR "+e.message)});
