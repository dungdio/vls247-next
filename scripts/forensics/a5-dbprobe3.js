const {MongoClient}=require("mongodb");
(async()=>{
 const c=await MongoClient.connect("mongodb://127.0.0.1:7102/?directConnection=true",{serverSelectionTimeoutMS:4000});
 const d=c.db("vls2");
 for(const col of ["templates","templateSets","soOverrides"]){
   const C=d.collection(col);
   const doc=await C.findOne();
   console.log("## "+col+" count="+await C.countDocuments());
   if(doc) console.log("   keys="+Object.keys(doc).join(","));
   if(doc) console.log("   sample="+JSON.stringify(doc).slice(0,700));
 }
 await c.close();
})().catch(e=>{console.log("ERR "+e.message)});
