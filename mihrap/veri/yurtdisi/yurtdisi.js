// ===== Yurt dışı vakitleri =====
// Sıra: dokuz ülkede yerel hesap (ayardan Diyanet seçilebilir), öbür yerlerde Diyanet tablosu, tablo yoksa Diyanet kurallarıyla hesap
var YD=null;
const YDRAW="https://raw.githubusercontent.com/muradhantugsad-ui/namaz-veri/dunya/";
// imsak°, yatsı°, akşam° (0: gün batımı), ikindi gölgesi, ek dakika: güneş, öğle, akşam, genel
const YDM={ID:["Endonezya Din İşleri Bakanlığı",20,18,0,1,-4,0,0,2],PK:["Karaçi İslami İlimler Üniversitesi",18,18,0,2,0,1,0,0],IN:["Karaçi İslami İlimler Üniversitesi",18,18,0,2,0,1,0,0],BD:["Karaçi İslami İlimler Üniversitesi",18,18,0,2,0,1,2,0],NG:["Mısır yöntemi",19.5,17.5,0,1,0,1,0,0],EG:["Mısır Haritacılık Kurumu",19.5,17.5,0,1,0,1,0,0],IR:["Tahran Üniversitesi Jeofizik Enstitüsü",17.7,14,4.5,1,0,1,0,0],DZ:["Cezayir Din İşleri Bakanlığı",18,17,0,1,0,1,3,0],SD:["Mısır yöntemi",19.5,17.5,0,1,0,1,0,0]};
const YDG=/*GOMULU*/; // büyük şehirler: internetsizken ve ilk açılışta
const YDI={US:16,CN:16,IT:16,KZ:16,HR:16,BA:16,RS:16,FR:16,RU:16,CA:16,MN:16}; // yatsı açısı 17 olmayan ülkeler (ilk yedisi Diyanet tablolarından ölçüldü, son dördü aynı kurala göre)
const YDZ={"Europe/Kyiv":"Europe/Kiev","America/Ciudad_Juarez":"America/Denver","America/Coyhaique":"America/Punta_Arenas"}; // eski telefonların bilmediği dilim adları
const ydPref=k=>jget("ydhesap",{})[k]==="d"?"d":"y",ydAsr=()=>store("ydikindi")==="1"?1:2;
const ydYerel=()=>!!(YD&&YDM[YD.k]&&ydPref(YD.k)==="y");
const ydF={},ydO={};
function ydOfs(d,tz){ // o yerin o günkü saat farkı (saat); dilim bilinmiyorsa telefonun saati
 const dev=()=>-new Date(d.getFullYear(),d.getMonth(),d.getDate(),12).getTimezoneOffset()/60;
 if(!tz)return dev();
 const c=tz+dyKey(d);if(c in ydO)return ydO[c];
 try{
  const f=ydF[tz]||(ydF[tz]=new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric"}));
  const u=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),12),of=t=>{const p={};f.formatToParts(new Date(t)).forEach(x=>{p[x.type]=+x.value});return(Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-t)/36e5};
  return ydO[c]=of(u-of(u)*36e5);
 }catch(e){return YDZ[tz]?ydO[c]=ydOfs(d,YDZ[tz]):dev()}
}
function ydSun(n){ // n: J2000'den gün. Güneşin eğimi (radyan) ve zaman denklemi (dk)
 const g=(357.52911+.98560028*n)*R,Lo=280.46646+.98564736*n,om=(125.04-.052954*n)*R;
 const l=(Lo+1.914602*Math.sin(g)+.019993*Math.sin(2*g)-.00569-.00478*Math.sin(om))*R,e=(23.439291-3.563e-7*n+.00256*Math.cos(om))*R;
 const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/R;let q=(Lo-.0057-ra)%360;q=((q+540)%360)-180;
 return[Math.asin(Math.sin(e)*Math.sin(l)),q*4];
}
function ydGun(dn,lat,lon){ // dn: 1970'ten gün. Dakikalar UTC
 const n0=dn-10957-.5,o=720-lon*4,la=lat*R,noon=o-ydSun(n0+o/1440)[1];
 const ev=(alt,s,t)=>{let ok=true,c=0;for(let i=0;i<4;i++){const[dc,q]=ydSun(n0+t/1440),a=typeof alt==="function"?alt(dc):alt*R;c=(Math.sin(a)-Math.sin(la)*Math.sin(dc))/(Math.cos(la)*Math.cos(dc));ok=Math.abs(c)<=1;t=o-q+s*Math.acos(Math.max(-1,Math.min(1,c)))/R*4}return{t,ok,c}};
 const golge=k=>ev(dc=>Math.atan(1/(k+Math.tan(Math.min(89.9*R,Math.abs(la-dc))))),1,noon+200).t;
 return{noon,ev,golge,la,dc:ydSun(n0+noon/1440)[0]};
}
function ydTemel(dn,lat,lon){ // Diyanet kuralı, kuzey düzeltmesi öncesi
 const G=ydGun(dn,lat,lon),hi=Math.abs(lat)>44,dh=G.noon+5,a=G.ev(-.833,-1,G.noon-360),b=G.ev(-.833,1,G.noon+360);
 let sr=(a.c>1?G.noon:a.t)-7,ss=(b.c>1?G.noon:b.t)+7;
 if(hi){sr=Math.min(dh-150,Math.max(dh-567,sr));ss=Math.max(dh+150,Math.min(dh+570,ss))}
 const f=G.ev(-18,-1,G.noon-400),i=G.ev(hi?-16:-(YDI[YD.k]||17),1,G.noon+400);
 const as=Math.abs(G.la-G.dc)>=89*R?dh:Math.max(dh,Math.min(ss,G.golge(1)+4));
 const N=1440-(ss-sr);
 return{f:f.t,sr,dh,as,ss,i:i.t,N,x:i.ok?(i.t-ss)/N:9,y:f.ok?(sr-f.t)/N:9};
}
// 44. enlemin ötesinde açı payı sınırı aşınca yatsı ve imsak gecenin enleme bağlı payına kademeli geçer (70 Diyanet tablosuna göre ayarlandı)
const YDE=[44,45,46,47,47.5,48,48.5,49,50,51,52,54,57,61,66],YDX=[.235,.227,.218,.206,.198,.191,.1665,.1735,.1755,.167,.1805,.1785,.1845,.177,.18],YDY=[.27,.2535,.2465,.233,.224,.217,.1895,.1965,.199,.189,.2045,.2005,.2095,.2,.2];
function ydPay(L,lat){const a=Math.min(66,Math.abs(lat));let i=1;while(a>YDE[i])i++;return L[i-1]+(L[i]-L[i-1])*(a-YDE[i-1])/(YDE[i]-YDE[i-1])}
function ydKademe(dn,lat,lon,key,hi,gun,v){
 if(v<=hi)return v;let u=gun;const lo=ydPay(key==="x"?YDX:YDY,lat);
 for(let j=1;j<gun&&u===gun;j++)if(ydTemel(dn-j,lat,lon)[key]<=hi||ydTemel(dn+j,lat,lon)[key]<=hi)u=j;
 return Math.min(v,hi+(lo-hi)*u/gun);
}
const ydDn=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5;
function ydDiy(d){
 const dn=ydDn(d),T=ydTemel(dn,YD.lat,YD.lon);
 if(Math.abs(YD.lat)>44){T.i=T.ss+ydKademe(dn,YD.lat,YD.lon,"x",.2,30,T.x)*T.N;T.f=T.sr-ydKademe(dn,YD.lat,YD.lon,"y",.224,27,T.y)*T.N}
 return[T.f,T.sr,T.dh,T.as,T.ss,T.i];
}
function ydYer(d){
 const[,fa,ia,ma,gk,eg,eo,ea,hep]=YDM[YD.k],G=ydGun(ydDn(d),YD.lat,YD.lon),n=G.noon;
 return[G.ev(-fa,-1,n-400).t,G.ev(-.833,-1,n-360).t+eg,n+eo,G.golge(YD.k==="IN"?ydAsr():gk),G.ev(ma?-ma:-.833,1,n+360).t+ea,G.ev(-ia,1,n+440).t].map(x=>x+hep);
}
let ydB={},ydS="",ydJ={id:0,j:null};
function ydTablo(){ // inmiş Diyanet tablosu
 if(!YD||!YD.id)return null;if(ydJ.id!==YD.id)ydJ={id:YD.id,j:jget("dw:"+YD.id,null)};return ydJ.j&&ydJ.j.t||null;
}
function ydKaynak(d){if(ydYerel())return"y";const t=ydTablo();return t&&t[dyKey(d||new Date())]?"d":"h"}
function ydCalc(d){
 const s=[YD.lat,YD.lon,YD.k,YD.id,YD.tz,ydYerel(),ydAsr(),ydJ.j?1:0].join();if(s!==ydS){ydS=s;ydB={}}
 const k=dyKey(d);if(ydB[k])return ydB[k];
 const src=ydKaynak(d);let a;
 if(src==="d")a=ydTablo()[k].map(x=>{const p=x.split(":");return(+p[0]*60+ +p[1])/60});
 else{ // gün çizgisi yakınında (Samoa, Tonga) yerel gün ile UTC günü kayar
  const o=ydOfs(d,YD.tz),g=Math.floor((12-YD.lon/15+o)/24);
  a=(src==="y"?ydYer(d):ydDiy(new Date(d.getFullYear(),d.getMonth(),d.getDate()-g))).map(m=>m/60+o-24*g)}
 if(a[5]<a[4])a[5]+=24; // yatsı gece yarısından sonra
 if(src==="h"){const k0=Object.keys(ydB);if(k0.length>800)ydB={}}
 return ydB[k]=dyObj(a);
}
async function ydGet(p){
 const c=new AbortController(),z=setTimeout(()=>c.abort(),12000);
 try{const r=await fetch(YDRAW+p,{signal:c.signal});return r.ok?await r.json():null}catch(e){return null}finally{clearTimeout(z)}
}
const ydKm=(a,b,c,d)=>Math.hypot(a-c,(((b-d+540)%360)-180)*Math.cos(a*R))*111.2;
const ydUy=z=>{const d=new Date();return ydOfs(d,z)===ydOfs(d,"")}; // dilim telefonun saatiyle aynı mı (sınırda doğru ülkeyi bulmak için)
function ydYakin(la,lo){ // gömülü listeden en yakın büyük şehir: [uzaklık, w]
 const a=[];for(const u of YDG.u)for(const q of u[2]){const m=ydKm(la,lo,q[1],q[2]);if(m<800)a.push([m,q,u[0]])}
 a.sort((x,y)=>x[0]-y[0]);const b=a.find(x=>ydUy(YDG.tz[x[1][3]]));if(!b)return[1e9,null];
 // ülke ancak şehir yakınsa ya da çevredeki bütün şehirler aynı ülkedeyse kesin sayılır
 const k=b[0]<=50||a.every(x=>x[0]>b[0]+150||x[2]===b[2])?b[2]:"";
 return[b[0],{n:b[0]<=25?b[1][0]:"",la:b[1][1],lo:b[1][2],z:YDG.tz[b[1][3]],id:0,k,e:1}];
}
let ydSira=0,ydSon={};
async function ydYenile(){ // en yakın yeri ve tabloyu arka planda getirir
 const no=++ydSira,s0=sel,y=YD;if(!y)return;
 const eski=s0.w||{},ara=s0.t==="g"?!s0.w||!eski.id||ydKm(s0.lat,s0.lon,eski.la,eski.lo)>10:!eski.id;
 const hk=Math.floor(y.lat/5)+"_"+Math.floor((((y.lon+180)%360)+360)%360/5);
 if(ara&&!(ydSon.k===hk&&ydSon.la===y.lat&&Date.now()-ydSon.t<36e5)){
  const h=await ydGet("yer/h/"+hk+".json");if(no!==ydSira||sel!==s0)return;
  if(h){
   let b=null,bd=1e9;const g=s0.t==="g",ara2=f=>{for(const q of h){const m=ydKm(y.lat,y.lon,q[1],q[2]);if(m<bd&&(!f||ydUy(q[3]))){bd=m;b=q}}};
   if(g){ara2(1);if(bd>150){b=null;bd=1e9;ara2(0)}}else ara2(0);
   ydSon={k:hk,la:y.lat,t:Date.now()};
   if(s0.t==="g"){if(b&&bd<=150)s0.w={n:bd<=40?b[0]:"",la:b[1],lo:b[2],z:b[3],id:bd<=25?b[4]:0,k:b[5]}}
   else if(b&&bd<2&&b[4])s0.w={...eski,id:b[4]};
   if(s0.w&&JSON.stringify(s0.w)!==JSON.stringify(eski)){applySel();ydCiz();return}
  }
 }
 if(YD&&YD.id&&!(ydTablo()&&Date.now()-(ydJ.j.at||0)<7*864e5)){const id=YD.id,j=await ydGet("times/"+id+".json");if(j&&j.t&&YD&&YD.id===id){const v=JSON.stringify({t:j.t,at:Date.now()}),eski=()=>Object.keys(localStorage).filter(k=>k.startsWith("dw:")&&k!=="dw:"+id).forEach(k=>localStorage.removeItem(k));
  try{try{localStorage.setItem("dw:"+id,v)}catch(e){eski();localStorage.setItem("dw:"+id,v)}eski()}catch(e){}ydJ={id,j:{t:j.t,at:Date.now()}};ydS="";ydCiz()}}
}
function ydCiz(){try{drawLoc();render()}catch(e){}}
function ydKur(){ // sel -> YD; yer adını verir
 const g=sel.t==="g";
 if(g){const m=sel.w?ydKm(sel.lat,sel.lon,sel.w.la,sel.w.lo):1e9;if(m>150||(m>40&&sel.w.id)){const[u,w]=ydYakin(sel.lat,sel.lon);sel.w=u<=600?w:null}}
 const w=sel.w||{};
 YD={lat:g?sel.lat:w.la,lon:g?sel.lon:w.lo,k:w.k||"",tz:w.z||"",id:w.id||0};
 return w.n||"Yurt dışı";
}
function ydNot(){
 const e=$("#abn");if(!YD){e.hidden=true}else{
  const s=ydKaynak(),kuz=Math.abs(YD.lat)>44;
  e.textContent=s==="y"?"Yerel hesap: "+YDM[YD.k][0]+". Ayarlar’dan Diyanet’e geçebilirsin.":s==="d"?"Diyanet takvimi.":"Hesap: bu yerin Diyanet tablosu henüz yok. Birkaç dakika fark olabilir"+(kuz?", yazın imsak ve yatsıda 12 dakikaya çıkabilir.":".");
  e.hidden=false}
 const a=$("#ydayar");if(!a)return;const m=YD&&YDM[YD.k];a.hidden=!m;if(!m)return;
 $("#ydhs").value=ydPref(YD.k);$("#ydik").hidden=!(YD.k==="IN"&&ydYerel());$("#ydas").value=String(ydAsr());
}
// Yurt dışı şehir seçme
let ydL=null,ydU=null,ydK="",ydCev=0; // ydCev: liste gömülüden geldi
async function ydAc(){
 const p=$("#ydsec");p.hidden=false;
 if(!ydU||ydCev){$("#ydlist").textContent="Ülkeler geliyor…";ydCev=0;ydU=await ydGet("yer/ulke.json");if(!ydU){ydU=YDG.u;ydCev=1}
  $("#ydulke").innerHTML=`<option value="">Ülke seç</option>`+ydU.map(u=>`<option value="${u[0]}">${x2(u[1])}</option>`).join("")}
 if(ydK&&ydU.some(u=>u[0]===ydK)){$("#ydulke").value=ydK;if(!ydL||ydL.e)return ydUlke(ydK);return ydSehir()}
 if(YD&&YD.k&&ydU.some(u=>u[0]===YD.k)){$("#ydulke").value=YD.k;return ydUlke(YD.k)}
 ydSehir();
}
async function ydUlke(k){
 ydK=k;ydL=null;$("#ydara").value="";ydSehir();if(!k)return;
 const j=await ydGet("yer/"+k+".json");if(ydK!==k)return;const u=!j&&YDG.u.find(u=>u[0]===k);ydL=j||(u?{tz:YDG.tz,y:u[2].map(q=>[...q,0]),e:1}:false);ydSehir();
}
function ydSehir(){
 const e=$("#ydlist"),q=fold2($("#ydara").value);$("#ydarak").hidden=!ydL;
 if(!ydK){e.textContent="";return}if(ydL===null){e.textContent="Şehirler geliyor…";return}
 if(!ydL){e.textContent="Liste inmedi. İnterneti kontrol edip ülkeyi yeniden seç.";return}
 const sc=y=>{const a=fold2(y[0]),b=fold2(y[5]||"");return !q||a.startsWith(q)||b.startsWith(q)?0:a.includes(q)||b.includes(q)?1:2};
 const r=ydL.y.map((y,i)=>[sc(y),i]).filter(z=>z[0]<2).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,q?30:12);
 e.innerHTML=r.length?r.map(([,i])=>`<button class="sm" data-yd="${i}" style="margin:0 6px 6px 0">${x2(ydL.y[i][0])}</button>`).join(""):"Bulunamadı. Başka bir yazılış dene ya da konumunu kullan.";
 if(ydL.e)e.insertAdjacentHTML("beforeend","<div>Şu an yalnız büyük şehirler var. İnternet gelince hepsi açılır.</div>");
}
function ydSec(y){
 sel={t:"w",w:{n:y[0],la:y[1],lo:y[2],z:ydL.tz[y[3]],id:y[4],k:ydK}};yerTamam();applySel();lmsg("");drawLoc();render();$("#ydsec").hidden=true;if(yerD.classList.contains("on"))yerKapat();
}
function ydEve(){const p=$("#ydsec"),h=$("#ydyuva");if(p.parentNode!==h){h.appendChild(p);p.hidden=true}}
// Seçmeden vazgeç: liste kapanır, şehir kutusu eski yerine döner
function ydKapat(){$("#ydsec").hidden=true;drawLoc();if(yerD.classList.contains("on"))ydEve()}
addEventListener("online",()=>{if(!$("#ydsec").hidden&&(ydCev||!ydL||ydL.e))ydAc()});
