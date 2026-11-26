,void 0,"Dịch vụ mở rộng"),$=r("label",{},void 0,"Số máy dùng chung"),ee=r("option",{value:"1"},void 0,"1 máy"),ne=r("label",{},void 0,"Hộ gia đình tạo thêm"),te=r("option",{value:"0"},void 0,"0"),oe=r("label",{},void 0,"Lòng sớ tạo thêm"),re=r("option",{value:"0"},void 0,"0"),ae=r("h3",{},void 0,"Nhập key kích hoạt"),ie=r("label",{},void 0,"Key"),se=r("h3",{},void 0,"DEVELOP MODE");
let le=function(e){function n(e){!function(e,n){if(!(e instanceof n))throw new TypeError("Cannot call a class as a function")}(this,n);
var o=function(e,n){if(!e)throw new ReferenceError("this hasn't been initialised - super() hasn't been called");
return!n||"object"!=typeof n&&"function"!=typeof n?e:n}(this,(n.__proto__||Object.getPrototypeOf(n)).call(this,e));
return o.handleClose=(()=>{if(o.state.isLicense)o.props.closeLicenseModal();
else{const{ipcRenderer:e}=t("electron");
e.send("app-exit-confirmed")}}),o.handleKeyDown=(e=>{if(e.ctrlKey&&"d"===e.key){let e=b?b.get("deviceId"):null;
navigator.clipboard.writeText(e),console.log("Đã copy: "+e)}}),o.state={activeTab:"tab1",GPGSign:null,UserInfo:null,KeyData:null,KeyDecode:null,LicenseInfo:null,VlsOrder:null,orderHistory:[],durations:[],caNhan:null,registrationForm:{firstName:"",lastName:"",phone:"",email:"",address:"",ref:"",country:"Việt Nam",province:"",district:"",ward:""},newLicenseForm:{duration:"",shared_machines:"1",extended_services:{setup:!0,support:!1,backup:!1}},renewForm:{duration2:""},upgradeForm:{shared_machines:"1",addPatition:"0",addFamily:"0",extended_services:{support:!1,backup:!1}},inputKey:"",locationsTree:null,provinces:[],districts:[],wards:[],notification:null,testKey:"",durationnewnow:{priceSupport:0,priceBackup:0,priceAddDevice:0,priceSetup:0},durationupnow:{priceSupport:0,priceBackup:0,priceAddDevice:0,priceSetup:0},loading:!1,failMessage:null},o.ipcLicenseHandler=o.ipcLicenseHandler.bind(o),o.ipcAlertHandler=o.ipcAlertHandler.bind(o),o.handleRegistrationSubmit=o.handleRegistrationSubmit.bind(o),o.handleNewLicenseSubmit=o.handleNewLicenseSubmit.bind(o),o.handleRenewSubmit=o.handleRenewSubmit.bind(o),o.handleUpgradeSubmit=o.handleUpgradeSubmit.bind(o),o.handleSubmitKey=o.handleSubmitKey.bind(o),o.handleTestLicense=o.handleTestLicense.bind(o),o.removeGPG=o.removeGPG.bind(o),o.removeUserInfo=o.removeUserInfo.bind(o),o.removeOrder=o.removeOrder.bind(o),o.removekeyDecode=o.removekeyDecode.bind(o),o.removeAll=o.removeAll.bind(o),o}return function(e,n){if("function"!=typeof n&&null!==n)throw new TypeError("Super expression must either be null or a function, not "+typeof n);
e.prototype=Object.create(n&&n.prototype,{constructor:{value:e,enumerable:!1,writable:!0,configurable:!0}}),n&&(Object.setPrototypeOf?Object.setPrototypeOf(e,n):e.__proto__=n)}(n,s.default.Component),i(n,[{key:"componentDidMount",value:function(){if(document.addEventListener("keydown",this.handleKeyDown),b){const e=b.get("isLicense",!1);
this.setState({isLicense:e}),console.log("[LicenseModal] mount");
const n=b.get("GPGSign"),t=b.get("UserInfo"),o=b.get("KeyData"),r=b.get("KeyDecode"),a=b.get("LicenseInfo"),i=b.get("VlsOrder");
console.log("UserInfo",t),t||this.setState({activeTab:"tab2"}),console.log("LicenseInfo",a),this.setState({GPGSign:n,UserInfo:t,KeyData:o,KeyDecode:r,LicenseInfo:a,VlsOrder:i},()=>{t&&t.tokenPrivate&&this.fetchOrderHistory(t.tokenPrivate),t&&this.setState({caNhan:t})})}else console.warn("[LicenseModal] electron-store not available");
if(this.fetchDurations(),g){g.on("license-status",this.ipcLicenseHandler),g.on("alert",this.ipcAlertHandler);
try{console.log("[LicenseModal] sending get-license-status"),g.send("get-license-status")}catch(e){console.warn("ipcRenderer.send failed",e&&e.message)}}else console.warn("[LicenseModal] ipcRenderer not available")}},
{key:"componentWillUnmount",value:function(){g&&(g.removeListener("license-status",this.ipcLicenseHandler),g.removeListener("alert",this.ipcAlertHandler))}},
{key:"ipcLicenseHandler",value:function(e,n){console.log("[LicenseModal] received license-status:",n),this.setState({LicenseInfo:b?b.get("LicenseInfo"):this.state.LicenseInfo})}},
{key:"ipcAlertHandler",value:function(e,n){console.log("[LicenseModal] alert from main:",n),n&&n.title&&this.showNotification(n.title,n.message,n.theme)}},
{key:"showNotification",value:function(e,n,t="info",o=8e3){try{if(window.createNotification)return void window.createNotification({showDuration:o,theme:t})({title:e,message:n})}catch(e){}this.setState({notification:{title:e,message:n,theme:t}}),setTimeout(()=>{this.setState({notification:null})},o)}},
{key:"fetchWithFallback",value:function(e,n){var t=["https://vlm.vietlacapi.com","https://vlm.vietlac.app"],o=0,r=function(){if(o>=t.length)return Promise.reject(new Error("All API hosts failed"));
var a=t[o]+e;
return o++,fetch(a,n).catch(function(e){return console.warn("fetch fallback error",a,e),r()})};
return r()}},
{key:"fetchOrderHistory",value:function(e){if(!e)return;
const n=new Headers;
n.append("X-Api-Key",e),this.fetchWithFallback("/api/v1/VlsOrder",{method:"GET",headers:n,redirect:"follow"}).then(function(e){return{ok:e.ok,data:e.json()}}).then(e=>e.data.then(n=>{e.ok?this.setState({orderHistory:n.list||[]}):this.showNotification("Lấy danh sách đơn hàng thất bại",JSON.stringify(n),"warning")})).catch(e=>{console.error("fetchOrderHistory error",e)})}},
{key:"fetchDurations",value:function(){const e=new Headers;
try{d.config&&d.config.X_Api_Key_PRODUCTION&&(e.append("X-No-Total","true"),e.append("X-Api-Key",d.config.X_Api_Key_PRODUCTION))}catch(e){}this.fetchWithFallback("/api/v1/VlsSoftware?where[0][type]=equals&where[0][attribute]=appType&where[0][value]=vietlacso247&where[1][type]=equals&where[1][attribute]=licenseType&where[1][value]=commerce&where[2][type]=equals&where[2][attribute]=status&where[2][value]=available",{method:"GET",headers:e}).then(e=>{if(!e.ok)throw new Error("HTTP "+e.status);
return e.json()}).then(e=>{const n=(e.list||[]).map(e=>a({},e,{value:e.id,label:e.shortName,price:y(e.price)}));
this.setState({durations:n}),this.setState({newLicenseForm:a({},this.state.newLicenseForm,{duration:String(n[0].value)}),durationnewnow:n[0]}),n.map(e=>{e.id==this.state.LicenseInfo.softwareID&&this.setState({durationupnow:e})})}).catch(e=>{console.warn("fetchDurations error",e)})}},
{key:"getRegisterInfo",value:function(e){const n=b?b.get("KeyDecode"):null;
if(!n||!n.apiSecret)return;
const t=new Headers;
t.append("X-API-Key",n.apiSecret),this.fetchWithFallback("/api/v1/Register/"+e,{method:"GET",headers:t}).then(e=>{if(!e.ok)throw new Error("HTTP "+e.status);
return e.json()}).then(e=>{console.log("getRegisterInfo",e),this.setState({caNhan:e})}).catch(e=>{console.warn("getRegisterInfo error",e)})}},
{key:"handleRegistrationSubmit",value:function(e){if(e.preventDefault(),console.log("đăng ký"),!b)return this.showNotification("Lỗi","electron-store không khả dụng","warning");
const n=b.get("GPGSign");
if(!n)return this.showNotification("Lỗi","Thiếu GPGSign","warning");
const t=this.state.registrationForm;
if(!(0,u.default)(t.phone))return this.showNotification("Lỗi","Số điện thoại không hợp lệ","warning");
this.setState({loading:!0});
const o=new Headers;
o.append("Content-Type","application/json");
try{d.config&&d.config.X_Api_Key_PRODUCTION&&o.append("X-Api-Key",d.config.X_Api_Key_PRODUCTION)}catch(e){}const r=JSON.stringify({customerID:n.id,firstName:t.firstName,lastName:t.lastName,phone:t.phone,email:t.email,province:t.province,district:t.district,ward:t.ward,address:t.address,referral:t.referral});
var a,i;
console.log("data",r),this.fetchWithFallback("/api/v1/Register",{method:"POST",headers:o,body:r}).then((i=function*(e){let n=!0;
return e.ok||(n=!1),{status:n,data:e.json()}},a=function(){var e=i.apply(this,arguments);
return new Promise(function(n,t){return function o(r,a){try{var i=e[r](a),s=i.value}catch(e){return void t(e)}if(!i.done)return Promise.resolve(s).then(function(e){o("next",e)},function(e){o("throw",e)});
n(s)}("next")})},function(e){return a.apply(this,arguments)})).then(e=>{e.data.then(n=>{if(console.log("json",n),e.status){b.set("UserInfo",n),this.setState({UserInfo:n});
const e=document.getElementById("btn-order");
e&&(e.disabled=!1),this.showNotification("Đăng ký thành công","","success"),this.handleTestLicense()}else this.setState({failMessage:`not ok ${JSON.stringify(n)}`}),this.showNotification("Đăng ký thất bại",JSON.stringify(n),"warning");
this.setState({loading:!1})})}).catch(e=>{this.setState({loading:!1,failMessage:`cacth ${e}}`}),console.error("register error",e),this.showNotification("Đăng ký thất bại",e.toString(),"warning")})}},
{key:"handleTestLicense",value:function(){if(!b)return this.showNotification("Lỗi","electron-store không khả dụng","warning");
const e=b.get("UserInfo");
if(!e)return this.showNotification("Vui lòng đăng ký thông tin trước","","warning");
b&&b.get("deviceId");
const n={type:"trial",vlsSoftwareId:"e673f223-f14f-463f-aaea-3472ee2ffd37"};
console.log("data",n);
const t=new Headers;
t.append("Content-Type","application/json"),t.append("X-API-Key",e.tokenPrivate),this.fetchWithFallback("/api/v1/VlsOrder",{method:"POST",headers:t,body:JSON.stringify(n)}).then(e=>({ok:e.ok,data:e.json()})).then(e=>e.data.then(n=>{e.ok?(console.log("json",n),this.setState({testKey:n.name}),this.showNotification("Đăng ký dùng thử thành công mã đơn: ","","success"),this.fetchOrderHistory(this.state.UserInfo.tokenPrivate)):this.showNotification("Đăng ký thất bại",JSON.stringify(n),"warning")})).catch(e=>console.error("new license error",e))}},
{key:"handleNewLicenseSubmit",value:function(e){if(e.preventDefault(),!b)return this.showNotification("Lỗi","electron-store không khả dụng","warning");
const n=b.get("UserInfo");
if(!n)return this.showNotification("Vui lòng đăng ký thông tin trước","","warning");
const t=this.state.newLicenseForm,o=t.extended_services||{},r={type:"new",maxDevices:t.shared_machines,vlsSoftwareId:t.duration,backup:o.backup?"yes":"no",support:o.support?"yes":"no"},a=new Headers;
a.append("Content-Type","application/json"),a.append("X-API-Key",n.tokenPrivate),this.fetchWithFallback("/api/v1/VlsOrder",{method:"POST",headers:a,body:JSON.stringify(r)}).then(e=>({ok:e.ok,data:e.json()})).then(e=>e.data.then(n=>{e.ok?(b.set("VlsOrder",n),this.setState(e=>({VlsOrder:n,orderHistory:e.orderHistory.concat([n])})),this.showNotification("Đăng ký thành công","Vui lòng thanh toán để kích hoạt","success")):this.showNotification("Đăng ký thất bại",JSON.stringify(n),"warning")})).catch(e=>console.error("new license error",e))}},
{key:"handleRenewSubmit",value:function(e){e.preventDefault();
const n=b?b.get("KeyDecode"):null;
if(!n)return this.showNotification("Vui lòng nhập key kích hoạt trước","","warning");
const t=this.state.renewForm.duration2,o=new Headers;
o.append("Content-Type","application/json"),o.append("X-API-Key",n.apiSecret);
const r=JSON.stringify({type:"renew",vlsLicenseId:n.keyID,vlsSoftwareId:t});
this.fetchWithFallback("/api/v1/VlsOrder",{method:"POST",headers:o,body:r}).then(e=>({ok:e.ok,data:e.json()})).then(e=>e.data.then(n=>{e.ok?(this.setState(e=>({orderHistory:e.orderHistory.concat([n])})),this.showNotification("Gia hạn thành công","Vui lòng thanh toán để kích hoạt","success")):this.showNotification("Gia hạn thất bại",JSON.stringify(n),"warning")})).catch(e=>console.error("renew error",e))}},
{key:"handleUpgradeSubmit",value:function(e){e.preventDefault();
const n=b?b.get("KeyDecode"):null;
if(!n)return this.showNotification("Vui lòng nhập key kích hoạt trước","","warning");
const t=b?b.get("LicenseInfo"):null;
if(!t)return this.showNotification("Máy chưa có bản quyền","","warning");
const o=this.state.upgradeForm.extended_services||{},r={type:"upgrade",vlsLicenseId:n.keyID,backup:o.backup?"yes":"no",support:o.support?"yes":"no",maxDevices:this.state.upgradeForm.shared_machines,vlsSoftwareId:t.softwareID};
"0"!==this.state.upgradeForm.addPatition&&(r.addPatition=this.state.upgradeForm.addPatition),"0"!==this.state.upgradeForm.addFamily&&(r.addFamily=this.state.upgradeForm.addFamily);
const a=new Headers;
a.append("Content-Type","application/json"),a.append("X-API-Key",n.apiSecret),this.fetchWithFallback("/api/v1/VlsOrder",{method:"POST",headers:a,body:JSON.stringify(r)}).then(e=>({ok:e.ok,data:e.json()})).then(e=>e.data.then(n=>{e.ok?(this.setState(e=>({orderHistory:e.orderHistory.concat([n])})),this.showNotification("Nâng cấp thành công","Vui lòng thanh toán để kích hoạt","success")):this.showNotification("Nâng cấp thất bại",JSON.stringify(n),"warning")})).catch(e=>console.error("upgrade error",e))}},
{key:"handleSubmitKey",value:function(e){e.preventDefault();
const n=this.state.inputKey,t=b?b.get("deviceId"):null;
if(l.decodeKey)try{const o=(0,l.decodeKey)(n,t);
if(console.log("[LicenseModal] decodeKey result:",o),o&&o.status){const e=o.data.split(":"),t={keyID:e[0],statisticsID:e[1],apiSecret:e[2],userId:e[3]};
b&&(b.set("KeyDecode",t),b.set("KeyData",n)),this.setState({KeyDecode:t,KeyData:t});
const r=new Headers;
r.append("X-API-Key",t.apiSecret),this.fetchWithFallback("/api/v1/VlsLicense/"+t.keyID,{method:"GET",headers:r}).then(e=>{if(!e.ok)throw new Error("HTTP "+e.status);
return e.json()}).then(e=>{console.log("json",e),b.set("LicenseInfo",e);
const t=new Date,o=new Date(e.dateExpired);
t.setHours(0,0,0,0),o.setHours(0,0,0,0);
let r=t<=o;
console.log("check",t,o,r),"activate"==e.status&&r?(this.showNotification("Kích hoạt key thành công","","success"),this.props.onSubmit(n)):this.showNotification("Key đã hết hạn","","warning")}).catch(e=>{console.warn("getRegisterInfo error",e)})}else this.showNotification("Có lỗi khi thực hiện","Vui lòng kiểm tra lại","warning")}catch(e){console.error("decodeKey threw:",e),this.showNotification("Lỗi khi giải mã key",e.toString(),"warning")}else this.showNotification("Lỗi internal","Hàm decodeKey không tìm thấy","warning")}},
{key:"removeGPG",value:function(){b&&(b.delete("GPGSign"),this.showNotification("Removed","GPGSign","info"))}},
{key:"removeUserInfo",value:function(){b&&(b.delete("UserInfo"),this.showNotification("Removed","UserInfo","info"))}},
{key:"removeOrder",value:function(){b&&(b.delete("VlsOrder"),this.showNotification("Removed","VlsOrder","info"))}},
{key:"removekeyDecode",value:function(){b&&(b.delete("KeyDecode"),b.delete("KeyData"),this.showNotification("Removed","KeyDecode/KeyData","info"))}},
{key:"removeAll",value:function(){b&&(b.clear(),this.showNotification("Removed","All store keys","info"))}},
{key:"renderOrderCard",value:function(e,n){return r("div",{style:ue.card},n,r("div",{style:{display:"flex",justifyContent:"space-between",marginBottom:8}},void 0,r("strong",{},void 0,"Mã đơn: ",e.name),r("span",{},void 0,"Trạng thái: ",e.status)),r("div",{style:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}},void 0,r("div",{},void 0,v," ",e.createdAt),r("div",{},void 0,j," ",e.total," vnđ"),r("div",{},void 0,_," ",e.vlsSoftwareName),r("div",{},void 0,w," ",e.type),r("div",{},void 0,T," ",e.vlsInvoiceName),r("div",{},void 0,A," ",e.maxFamily),r("div",{},void 0,x," ",e.maxPatition),r("div",{},void 0,P," ",e.maxDevices)))}},
{key:"render",value:function(){const e=this.state,n=!!e.UserInfo,t=!!e.VlsOrder;
return console.log("durationnewnow",this.state.GPGSign),r("div",{style:ue.overlay},void 0,r("div",{style:ue.modal},void 0,r("aside",{style:ue.sidebar},void 0,r("h2",{style:ue.title},void 0,"Việt Lạc Sớ 24.7"),r("nav",{style:ue.nav},void 0,r("button",{style:de("tab1"===e.activeTab),onClick:()=>this.setState({activeTab:"tab1"})},void 0,"Cá nhân"),!e.UserInfo&&r("button",{style:de("tab2"===e.activeTab),onClick:()=>this.setState({activeTab:"tab2"})},void 0,"Đăng ký thông tin"),e.UserInfo&&r("button",{style:de("tab3"===e.activeTab),onClick:()=>this.setState({activeTab:"tab3"})},void 0,"Mua bản quyền"),r("button",{style:de("tab4"===e.activeTab),onClick:()=>this.setState({activeTab:"tab4"})},void 0,"Gia hạn"),r("button",{style:de("tab5"===e.activeTab),onClick:()=>this.setState({activeTab:"tab5"})},void 0,"Nâng cấp"),r("button",{style:de("tab6"===e.activeTab),onClick:()=>this.setState({activeTab:"tab6"})},void 0,"Nhập key"),r("button",{style:de("tabd"===e.activeTab),onClick:()=>this.setState({activeTab:"tabd"})},void 0,"DEVELOP MODE")),r("div",{style:{marginTop:"auto"}},void 0,r("button",{style:ue.closeBtn,onClick:this.handleClose},void 0,"Đóng"))),r("section",{style:ue.content},void 0,"tab1"===e.activeTab&&r("div",{},void 0,r("div",{style:{display:"flex",gap:12,marginBottom:12}},void 0,r("div",{style:ue.box},void 0,C,e.UserInfo?r("div",{},void 0,r("p",{},void 0,S," ",e.UserInfo.name||"Không có"),r("p",{},void 0,O," ",e.UserInfo.phone||"Không có"),r("p",{},void 0,I," ",e.UserInfo.email||"Không có"),r("p",{},void 0,k," ",e.UserInfo.tokenPrivate&&e.UserInfo.tokenPrivate.split("_").slice(0,-1).join("_")||"Không có"),r("p",{},void 0,M," ",e.GPGSign.id||"Không có")):r("p",{},void 0,E," ",e.GPGSign&&e.GPGSign.id||"Không có"," ",r("button",{onClick:()=>{e.GPGSign&&e.GPGSign.id?navigator.clipboard.writeText(e.GPGSign.id).then(()=>{alert("Đã copy mã đăng ký!")}).catch