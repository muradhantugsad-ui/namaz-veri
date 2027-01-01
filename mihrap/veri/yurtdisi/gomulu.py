"""Uygulamaya gömülecek küçük şehir listesi (internetsiz ve ilk açılış için). Kaynak: yer/ ve GeoNames nüfusları (CC BY 4.0)"""
import json,sys,os,geonamescache
K=sys.argv[1]; g=geonamescache.GeonamesCache(min_city_population=500).get_cities().values()
pop={}
for c in g:
    k=(round(c["latitude"],3),round(c["longitude"],3)); pop[k]=max(pop.get(k,0),c["population"])
tz=[];out=[];n=0
for kod,ad,_,_ in json.load(open(K+"/yer/ulke.json")):
    j=json.load(open(f"{K}/yer/{kod}.json")); r=[]
    for i,y in enumerate(j["y"]):
        if i<3 or pop.get((y[1],y[2]),0)>=120000:
            z=j["tz"][y[3]]
            if z not in tz: tz.append(z)
            r.append([y[0],round(y[1],3),round(y[2],3),tz.index(z)]); n+=1
    out.append([kod,ad,r])
s=json.dumps({"tz":tz,"u":out},ensure_ascii=False,separators=(",",":"))
open("gomulu.json","w").write(s); print(n,len(s.encode()))
