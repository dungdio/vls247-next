const {MongoClient}=require("mongodb");
(async()=>{
 const c=await MongoClient.connect("mongodb://127.0.0.1:7102/?directConnection=true",{serverSelectionTimeoutMS:4000});
 const out=[];
 for(const dbn of ["vls","vls2"]){
  const C=c.db(dbn).collection("longsos");
  out.push("## "+dbn);
  for(const p of ["width","height","cellsPerColumn","paddingTop"]){
    out.push(`  template.A3.${p} exists=${await C.countDocuments({["template.A3."+p]:{$exists:true}})}/744`);
  }
  const agg=await C.aggregate([{$match:{"template.A3.cells":{$exists:true}}},{$unwind:"$template.A3.cells"},{$group:{_id:null,n:{$sum:1},fsMin:{$min:"$template.A3.cells.style.fontSize"},fsMax:{$max:"$template.A3.cells.style.fontSize"},fsAvg:{$avg:"$template.A3.cells.style.fontSize"},mTopAvg:{$avg:"$template.A3.cells.style.margin.top"},mTopMin:{$min:"$template.A3.cells.style.margin.top"},zeroTop:{$sum:{$cond:[{$eq:["$template.A3.cells.style.margin.top",0]},1,0]}},nullMargin:{$sum:{$cond:[{$eq:[{$type:"$template.A3.cells.style.margin"},"missing"]},1,0]}}}}]).toArray();
  out.push("  cells agg="+JSON.stringify(agg));
  const fsDist=await C.aggregate([{$unwind:"$template.A3.cells"},{$group:{_id:"$template.A3.cells.style.fontSize",n:{$sum:1}}},{$sort:{n:-1}},{$limit:8}]).toArray();
  out.push("  fontSize dist="+JSON.stringify(fsDist));
  out.push("  templateSets/templates counts: templateSets="+await c.db(dbn).collection("templateSets").countDocuments().catch(()=>"-")+" templates="+await c.db(dbn).collection("templates").countDocuments().catch(()=>"-"));
 }
 await c.close(); console.log(out.join("\n"));
})().catch(e=>{console.log("ERR "+e.message)});
