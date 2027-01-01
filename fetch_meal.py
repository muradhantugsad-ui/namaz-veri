#!/usr/bin/env python3
"""QuranEnc.com'dan altı dilin mealini indirir: meal/<dil>.json. Metne dokunmaz, geldiği gibi yazar.
Site şartları: içerik değişmez; kaynak, yayıncı ve sürüm yazılır; son sürüm kullanılır; yakışıksız reklam yanında gösterilmez.
Sürüm değişmediyse yeniden indirmez. 114 sure ve 6236 ayet tam değilse hiçbir şey yazmaz."""
import json, os, sys, time, urllib.error, urllib.request
SITE = "https://quranenc.com/api/v1"
DILLER = {"en": "english_saheeh", "id": "indonesian_affairs", "ur": "urdu_junagarhi",
          "bn": "bengali_rwwad", "fa": "persian_ih", "ha": "hausa_gummi"}
AYET = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6]
OUT = os.environ.get("OUT_DIR", "meal")
BEKLE = float(os.environ.get("DELAY", "1"))
SEC = [x.strip() for x in os.environ.get("DIL", "").split(",") if x.strip()] or list(DILLER)

def al(yol):
    """Site ret verirse (403, 429) hemen durur; geçici hatada üç kez dener."""
    for d in range(3):
        try:
            r = urllib.request.Request(SITE + yol, headers={"User-Agent": "MuslimPlus-meal-robot/1.0", "Accept": "application/json"})
            with urllib.request.urlopen(r, timeout=40) as f:
                return json.loads(f.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429, 451):
                sys.exit(f"DURDU: site reddetti ({e.code}) {yol}")
            son = e
        except Exception as e:
            son = e
        time.sleep(8 * (d + 1))
    sys.exit(f"DURDU: {yol}: {son}")

def main():
    assert len(AYET) == 114 and sum(AYET) == 6236
    liste = al("/translations/list/?localization=en")
    liste = {t["key"]: t for t in liste["translations"]}
    os.makedirs(OUT, exist_ok=True)
    for dil in SEC:
        key = DILLER[dil]
        if key not in liste: sys.exit(f"DURDU: {key} sitede yok")
        b = liste[key]; yol = os.path.join(OUT, dil + ".json")
        if os.path.exists(yol):
            e = json.load(open(yol, encoding="utf-8"))
            if (e["key"], e["version"], e["last_update"]) == (key, b["version"], b["last_update"]):
                print(dil, key, b["version"], "güncel"); continue
        t, n, not_ = [], [], 0
        for s in range(1, 115):
            r = al(f"/translation/sura/{key}/{s}")["result"]
            if [int(x["aya"]) for x in r] != list(range(1, AYET[s-1] + 1)) or any(int(x["sura"]) != s for x in r):
                sys.exit(f"DURDU: {key} {s}. surede ayet sayısı ya da sırası tutmuyor")
            bos = [x["aya"] for x in r if not (x["translation"] or "").strip()]
            if bos: sys.exit(f"DURDU: {key} {s}. surede boş ayet: {bos}")
            t.append([x["translation"] for x in r])
            n.append({x["aya"]: x["footnotes"] for x in r if (x.get("footnotes") or "").strip()}); not_ += len(n[-1])
            time.sleep(BEKLE)
        o = {"key": key, "title": b["title"], "description": b["description"], "version": b["version"], "last_update": b["last_update"],
             "source": "QuranEnc.com", "url": "https://quranenc.com/en/browse/" + key, "t": t, "n": n}
        with open(yol + ".tmp", "w", encoding="utf-8") as f:
            json.dump(o, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(yol + ".tmp", yol)
        print(dil, key, b["version"], sum(map(len, t)), "ayet,", not_, "dipnot", os.path.getsize(yol), "bayt")
main()
