#!/usr/bin/env python3
"""Diyanet yurt dışı yerlerini GeoNames konumlarıyla eşleştirir, uygulamanın okuduğu yer listelerini yazar.
Bir yer ancak inen tablosu o konumla uyuşuyorsa Diyanet numarasını alır; ada tek başına güvenilmez.
Konum verisi: GeoNames (CC BY 4.0)."""
import os, re, sys, json, glob, datetime, zoneinfo, unicodedata, collections
import numpy as np, geonamescache
KOK=os.environ.get("OUT_DIR","veri"); R=np.pi/180
BURA=os.path.dirname(os.path.abspath(__file__))
KOD=json.load(open(os.path.join(BURA,"dunya_ulke.json"),encoding="utf-8")); ONLAR={"ID","PK","IN","BD","NG","EG","IR","DZ","SD"}
OZEL={"X1":["CY","TR"],"X2":["IL","PS"],"X3":["UA","RU"],"X0":[]}
GUN=[5,40,75,110,145,172,205,240,275,310,345,360]
def sade(s):
    s=s.replace("ı","i").replace("İ","I").replace("ø","o").replace("Ø","O").replace("ß","ss").replace("æ","ae").replace("ł","l").replace("Ł","L").replace("đ","d")
    s="".join(c for c in unicodedata.normalize("NFD",s) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+"," ",re.sub(r"\(.*?\)"," ",s.lower())).strip()
def baslik(s):
    s=re.sub(r"\s*\(.*?\)","",s).strip().lower()
    return re.sub(r"(^|[\s\-'’.])(\w)",lambda m:m[1]+({"i":"İ"}.get(m[2]) or m[2].upper()),s)
def gunes(yil,lat,lon):
    """Güneş, öğle, akşam (UTC dakika): (n, gün, 3)"""
    lat=np.asarray(lat,float)[:,None]; lon=np.asarray(lon,float)[:,None]; n0=(datetime.date(yil,1,1)-datetime.date(2000,1,1)).days-.5
    def s(t):
        n=n0+np.array(GUN)[None,:]+t/1440; g=(357.52911+.98560028*n)*R; L=280.46646+.98564736*n
        lam=(L+1.914602*np.sin(g)+.019993*np.sin(2*g)-.00569)*R; e=23.4373*R
        ra=np.arctan2(np.cos(e)*np.sin(lam),np.cos(lam))/R
        return np.arcsin(np.sin(e)*np.sin(lam)),((L-.0057-ra+180)%360-180)*4
    o=720-lon*4; no=o-s(o)[1]; out=[]
    for sg,t in((-1,no-360),(1,no+360)):
        for _ in range(3):
            d,q=s(t); c=(np.sin(-.833*R)-np.sin(lat*R)*np.sin(d))/(np.cos(lat*R)*np.cos(d)); t=o-q+sg*np.where(abs(c)<=.97,np.arccos(np.clip(c,-1,1))/R*4,np.nan)
        out.append(t)
    return np.stack([out[0]-7,no+5,out[1]+7],-1)
def dk(x): return int(x[:2])*60+int(x[3:])
def yaz(yol,o):
    os.makedirs(os.path.dirname(yol),exist_ok=True); m=json.dumps(o,ensure_ascii=False,separators=(",",":"))
    try: eski=open(yol,encoding="utf-8").read()
    except OSError: eski=None
    if eski!=m: open(yol,"w",encoding="utf-8").write(m)
def ofs(tz,yil,_b={}):
    if (tz,yil) not in _b: z=zoneinfo.ZoneInfo(tz); _b[tz,yil]=np.array([(datetime.datetime(yil,1,1,12)+datetime.timedelta(g)).replace(tzinfo=z).utcoffset().total_seconds()/60 for g in GUN])
    return _b[tz,yil]
class Ulke:
    def __init__(s,c): s.c=c; s.ad=collections.defaultdict(set); s.ham={}; [[s.ad[k].add(i) for a in [x["name"],*x["alternatenames"]] if a.isascii() or any(ch.isalpha() and ord(ch)<0x250 for ch in a) for k in [sade(a)] if k] for i,x in enumerate(c)]
    def hesap(s,yil):
        if yil not in s.ham: s.ham[yil]=gunes(yil,[x["latitude"] for x in s.c],[x["longitude"] for x in s.c])+np.stack([ofs(x["timezone"],yil) for x in s.c])[:,:,None]
        return s.ham[yil]
def esle(u,ad,t):
    """(şehir sırası, adla mı) ya da None"""
    yil=collections.Counter(k[:4] for k in t).most_common(1)[0][0]; y=int(yil); T=np.full((len(GUN),3),np.nan)
    for j,g in enumerate(GUN):
        v=t.get((datetime.date(y,1,1)+datetime.timedelta(g)).isoformat())
        if v: T[j]=[dk(v[1]),dk(v[2]),dk(v[4])]
    if np.isfinite(T[:,1]).sum()<4 or not u.c: return None
    H=u.hesap(y)
    def hata(ix):
        e=np.abs(H[ix]-T); m=np.nanmax(e[:,:,1],1); w=np.sort(np.where(np.isfinite(e),e,0).reshape(len(e),-1),1)[:,-4]   # en kötü üç değer sayılmaz
        return np.maximum(m,w),np.nanmean(e[:,:,1],1)+np.nanmean(np.where(np.isfinite(e),e,np.nan).reshape(len(e),-1),1)
    aday=sorted(u.ad.get(sade(ad),()))
    if aday:
        k,o=hata(aday); i=int(np.argmin(o))
        if k[i]<=3.5: return aday[i],True
    k,o=hata(slice(None)); i=int(np.argmin(o))
    return (i,False) if k[i]<=2.5 else None
def saat_uyar(t,tz):
    """Tablonun yaz saati günleri dilimle aynı mı (Kudüs'te Diyanet Filistin takvimini izler, İsrail dilimiyle iki gün bir saat kayar)"""
    z=zoneinfo.ZoneInfo(tz); g=sorted(t); once=None
    for k in g:
        d=datetime.date.fromisoformat(k); o=datetime.datetime(d.year,d.month,d.day,12,tzinfo=z).utcoffset().total_seconds()/60; f=dk(t[k][2])-o
        if once and (d-once[0]).days==1 and abs(f-once[1])>20: return False
        once=(d,f)
    return True
def main():
    pl=json.load(open(os.path.join(KOK,"places.json"),encoding="utf-8")); g=geonamescache.GeonamesCache(min_city_population=500)
    by=collections.defaultdict(list); hepsi=sorted(g.get_cities().values(),key=lambda c:-c["population"])
    for c in hepsi: by[c["countrycode"]].append(c)
    U={}; L=collections.defaultdict(list); no={}; say=collections.Counter(); kotu=[]
    for uid,uad,yer in pl["ulkeler"]:
        kod=KOD["kod"].get(str(uid)); 
        if not kod: say["ülkesi tanınmayan"]+=len(yer); continue
        var=[y for y in yer if os.path.exists(os.path.join(KOK,"times",f"{y[0]}.json"))]; say["tablo yok"]+=len(yer)-len(var)
        if not var: continue
        kk=tuple(OZEL.get(kod,[kod])); u=U.get(kk) or U.setdefault(kk,Ulke([c for k in kk for c in by[k]]))
        for pid,ad,_ in var:
            t=json.load(open(os.path.join(KOK,"times",f"{pid}.json")))["t"]; r=esle(u,ad,t)
            if not r: say["konumu bulunamayan"]+=1; kotu.append(f"{uad}/{ad}"); continue
            c=u.c[r[0]]
            if not saat_uyar(t,c["timezone"]): say["saati uymayan"]+=1; kotu.append(f"{uad}/{ad} saat"); continue
            say["adla" if r[1] else "konumla"]+=1; n=baslik(ad); alt=""
            if r[1]:
                if sade(c["name"])==sade(ad): n=c["name"]
                else: alt=c["name"]
                if c["geonameid"] in no: continue
                no[c["geonameid"]]=pid
            L[kod].append([n,round(c["latitude"],3),round(c["longitude"],3),c["timezone"],pid,c["population"] if r[1] else 0,alt])
    tablo=np.array([[y[1],y[2]] for k in L for y in L[k]]) if L else np.zeros((0,2)); tid=[(y[4],y[3]) for k in L for y in L[k]]
    for c in hepsi:
        k=c["countrycode"]
        if k=="TR" or c["geonameid"] in no or c["population"]<(5000 if k in ONLAR else 15000): continue
        pid=0
        if len(tablo):   # 20 km içindeki Diyanet yerinin tablosu aynı saat dilimindeyse kullanılır
            d=np.hypot(tablo[:,0]-c["latitude"],(tablo[:,1]-c["longitude"])*np.cos(c["latitude"]*R))*111.2; i=int(np.argmin(d))
            if d[i]<=20 and tid[i][1]==c["timezone"]: pid=tid[i][0]
        L[k].append([c["name"],round(c["latitude"],3),round(c["longitude"],3),c["timezone"],pid,c["population"],""])
    for k in by:   # küçük ülkeler listesiz kalmasın
        if k!="TR" and k not in L: L[k]=[[c["name"],round(c["latitude"],3),round(c["longitude"],3),c["timezone"],0,c["population"],""] for c in by[k][:5]]
    hucre=collections.defaultdict(list); ul=[]
    for k,ys in sorted(L.items()):
        ys.sort(key=lambda y:(-y[5],y[0])); tz=sorted({y[3] for y in ys}); sat=[[y[0],y[1],y[2],tz.index(y[3]),y[4],*([y[6]] if y[6] else [])] for y in ys]
        yaz(os.path.join(KOK,"yer",k+".json"),{"tz":tz,"y":sat}); ul.append([k,KOD["ad"].get(k,k),len(ys),sum(1 for y in ys if y[4])])
        for y in ys:
            for a in {int((y[1]+d)//5) for d in(-1,1)}:
                for b in {int(((y[2]+d/max(.2,np.cos(y[1]*R))+180)%360)//5) for d in(-1,1)}: hucre[a,b].append([y[0],y[1],y[2],y[3],y[4],k])
    ul.sort(key=lambda u:sade(u[1]))
    for (a,b),ys in hucre.items(): yaz(os.path.join(KOK,"yer","h",f"{a}_{b}.json"),ys)
    yaz(os.path.join(KOK,"yer","ulke.json"),ul)
    print(dict(say),"ülke",len(ul),"yer",sum(u[2] for u in ul),"tablolu",sum(u[3] for u in ul)); print("bulunamayan:",kotu[:40])
if __name__=="__main__": main()
