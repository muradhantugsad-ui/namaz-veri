#!/usr/bin/env python3
"""Diyanet sitesindeki yurt dışı yerlerin yıllık vakitleri. fetch_site.py ile aynı klasörde durur.
Her çalışmada en çok GECELIK yer alır, kaldığı yerden devam eder. ULKELER doluysa yalnız onlara bakar.
Site art arda cevap vermezse zorlamaz, durur."""
import os, sys, time, datetime
from html.parser import HTMLParser
import fetch_site as S
OUT=S.OUT; GECELIK=int(os.environ.get("GECELIK") or "2000"); DAKIKA=int(os.environ.get("DAKIKA") or "170"); T0=time.time(); EN_AZ_GUN=int(os.environ.get("EN_AZ_GUN","45"))
YALNIZ=[x.strip() for x in os.environ.get("ULKELER","").split(",") if x.strip()]
KUZEY=["ALMANYA","FRANSA","HOLLANDA","BELCIKA","AVUSTURYA","ISVICRE","INGILTERE","ISVEC","DANIMARKA","NORVEC","FINLANDIYA","IRLANDA","ITALYA","KANADA","RUSYA","UKRAYNA","POLONYA","ROMANYA","KAZAKISTAN"]
ONCE=["ENDONEZYA","PAKISTAN","HINDISTAN","BANGLADES","NIJERYA","MISIR","IRAN","CEZAYIR","SUDAN"]
REG="/tr-TR/home/GetRegList?ChangeType=%s&CountryId=%s&Culture=tr-TR"
class Sec(HTMLParser):
    """Sayfadaki ülke seçme kutusunu okur: içinde TÜRKİYE (2) olan kutu."""
    def __init__(s): super().__init__(); s.kutular=[]; s.o=None
    def handle_starttag(s,t,a):
        if t=="select": s.kutular.append([])
        elif t=="option" and s.kutular: s.o=[dict(a).get("value") or "",""]
    def handle_data(s,d):
        if s.o: s.o[1]+=d
    def handle_endtag(s,t):
        if t in("option","select") and s.o:
            if s.o[0].strip().isdigit(): s.kutular[-1].append((int(s.o[0]),s.o[1].strip()))
            s.o=None
def sade(x): return x.upper().translate(str.maketrans("İÜÖŞĞÇÂ","IUOSGCA"))
def ulkeler(html):
    p=Sec(); p.feed(html)
    for k in p.kutular:
        if any(i==2 and sade(n).startswith("TURKIYE") for i,n in k): return [x for x in k if x[0]!=2]
    return []
def yerler():
    yol=os.path.join(OUT,"places.json"); eski=S.read_json(yol)
    if eski and eski.get("tam"): return eski
    html=S.get("/tr-TR") or ""; U=ulkeler(html)
    if not U: S.P("DURDU: ülke listesi okunamadı"); S.save_probe(); sys.exit(1)
    S.P(len(U),"ülke:",", ".join(f"{i} {n}" for i,n in U))
    if YALNIZ: U=[u for u in U if sade(u[1]) in YALNIZ]
    var={u[0]:u for u in (eski or {}).get("ulkeler",[])}; eksik=[]; bos=0
    for uid,ad in sorted(U,key=lambda u:(ONCE.index(sade(u[1])) if sade(u[1]) in ONCE else 99,u[1])):
        if uid in var: continue
        if bos>=5: eksik.append(ad); continue
        j=S.parse_json(S.get(REG%("country",uid)) or ""); st=(j or {}).get("StateList") if isinstance(j,dict) else None
        sehir={}
        if st:
            for sid,_,_ in S.find_items(st):
                k=S.parse_json(S.get(REG%("state",uid)+f"&StateId={sid}") or "")
                for i,n,u in S.find_items((k or {}).get("StateRegionList") or []): sehir[i]=[i,n,u]
        if not sehir and isinstance(j,dict):
            for i,n,u in S.find_items(j.get("StateRegionList") or []): sehir[i]=[i,n,u]
        if sehir: bos=0; var[uid]=[uid,ad,sorted(sehir.values(),key=lambda x:x[1])]
        else: bos+=1; eksik.append(ad); S.P("yer listesi boş:",ad,str(j)[:200])
    out={"v":1,"src":"site","updated":S.today().isoformat(),"tam":not eksik and not YALNIZ,"eksik":eksik,"ulkeler":list(var.values())}
    S.write_json(yol,out); return out
def duzgun(days):
    """Kuzeyde yatsı gece yarısını geçebilir; yalnız imsak-akşam sırası aranır."""
    return all(a<=b for t in days.values() for a,b in zip(t[:4],t[1:5]))
def kalan(cid):
    d=S.read_json(os.path.join(OUT,"times",f"{cid}.json"))
    return (datetime.date.fromisoformat(max(d["t"]))-S.today()).days if d and d.get("t") else -1
def main():
    pl=yerler(); hepsi=[(c[0],c[2]) for u in pl["ulkeler"] if not YALNIZ or sade(u[1]) in YALNIZ for c in u[2]]
    # her ülkeden iki örnek önce iner: hesabın o ülkede Diyanet'e uyduğu bunlarla denetlenir
    ornek=[x for u in pl["ulkeler"] if u[2] and (not YALNIZ or sade(u[1]) in YALNIZ) for c in [u[2][0],u[2][len(u[2])//2]] for x in [(c[0],c[2])]]
    # kuzeyde hesap 10 dakikaya kadar şaşabildiği için tabloya en çok orada gerek var; ülkesiz deniz noktaları en sona
    sira={k:i for i,k in enumerate(KUZEY)}; grup={c[0]:(sira.get(sade(u[1]),50) if "OKYANUS" not in sade(u[1]) else 99) for u in pl["ulkeler"] for c in u[2]}
    hepsi.sort(key=lambda x:grup[x[0]]); ornek.sort(key=lambda x:grup[x[0]]==99)
    todo=[x for x in dict.fromkeys(ornek+hepsi) if kalan(x[0])<EN_AZ_GUN][:GECELIK]; ok=ust=0
    S.P(f"Toplam {len(hepsi)} yer, bu gece {len(todo)}")
    for cid,url in todo:
        if time.time()-T0>DAKIKA*60: S.P("Süre doldu, kalanı sonraki gece"); break
        days,_=S.fetch_city(cid,url)
        if days and duzgun(days):
            S.write_json(os.path.join(OUT,"times",f"{cid}.json"),{"id":cid,"fetched":S.today().isoformat(),"t":days}); ok+=1; ust=0
        else:
            ust+=1; S.P(cid,"okunamadı")
            if ust>=10: S.P("DURDU: art arda 10 yer okunamadı"); break
    S.write_json(os.path.join(OUT,"meta.json"),{"updated":S.today().isoformat(),"toplam":len(hepsi),"inen":sum(kalan(c)>=EN_AZ_GUN for c,_ in hepsi),"bu_gece":ok,"eksik_ulke":pl["eksik"]}); S.save_probe()
    if todo and not ok: sys.exit(1)
if __name__=="__main__": main()
