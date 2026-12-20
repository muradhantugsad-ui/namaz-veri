#!/usr/bin/env python3
"""Diyanet namaz vakitleri sitesinden il/ilçe vakitlerini okuyup statik JSON'a yazar."""
import os, re, sys, json, time, datetime, urllib.request, urllib.error
from html.parser import HTMLParser

HOST = os.environ.get("SITE_HOST", "https://namazvakitleri.diyanet.gov.tr").rstrip("/")
OUT = os.environ.get("OUT_DIR", "data")
DELAY = float(os.environ.get("DELAY", "1.0"))
TRIAL = int(os.environ.get("TRIAL", "5"))
MAX_CITIES = int(os.environ.get("MAX_CITIES", "2000"))
REFRESH_DAYS = int(os.environ.get("REFRESH_DAYS", "3"))
TZ = datetime.timezone(datetime.timedelta(hours=3))
UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"
MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"]

probe = []


def P(*a):
    s = " ".join(str(x) for x in a)
    probe.append(s)
    print(s, flush=True)


def today():
    return datetime.datetime.now(TZ).date()


def get(path, ref=None, tries=3):
    url = path if path.startswith("http") else HOST + path
    for i in range(tries):
        req = urllib.request.Request(url, headers={
            "User-Agent": UA, "Accept-Language": "tr-TR,tr;q=0.9",
            "Accept": "text/html,application/json,*/*", "X-Requested-With": "XMLHttpRequest" if "GetRegList" in url else "",
            **({"Referer": ref} if ref else {})})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read().decode("utf-8", "replace")
            time.sleep(DELAY)
            return body
        except urllib.error.HTTPError as e:
            P(f"HTTP {e.code} {url}")
            if e.code in (403, 404):
                return None
            time.sleep(5 * (i + 1))
        except Exception as e:
            P(f"HATA {type(e).__name__}: {e} {url}")
            time.sleep(5 * (i + 1))
    return None


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def save_probe():
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "probe.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(probe)[:60000])


def tr_title(s):
    low = s.strip().replace("I", "ı").replace("İ", "i").lower()
    out = []
    for w in re.split(r"(\s+|-)", low):
        if not w or w.isspace() or w == "-":
            out.append(w); continue
        out.append(w[0].replace("i", "İ").replace("ı", "I").upper() + w[1:])
    return "".join(out)


def find_items(obj):
    res = []
    def walk(o):
        if isinstance(o, list):
            if o and all(isinstance(x, dict) for x in o):
                items = []
                for x in o:
                    idk = next((k for k in x if re.search(r"(id)$", k, re.I) and str(x[k]).strip().isdigit()), None)
                    nk = next((k for k in x if re.search(r"adi$", k, re.I) and not k.lower().endswith("en")), None) or \
                         next((k for k in x if re.search(r"(adi|name)", k, re.I)), None)
                    uk = next((k for k in x if "url" in k.lower()), None)
                    if idk and nk:
                        items.append((int(str(x[idk]).strip()), str(x[nk]).strip(), str(x[uk]) if uk else ""))
                if items:
                    res.extend(items)
            for x in o:
                walk(x)
        elif isinstance(o, dict):
            for v in o.values():
                walk(v)
    walk(obj)
    return res


def parse_json(body):
    try:
        return json.loads(body)
    except Exception:
        return None


def load_places():
    path = os.path.join(OUT, "places.json")
    cur = read_json(path)
    if cur and (today() - datetime.date.fromisoformat(cur["updated"])).days < 30:
        return cur
    P("Yer listesi indiriliyor...")
    ref = HOST + "/"
    b = get("/tr-TR/home/GetRegList?ChangeType=country&CountryId=2&Culture=tr-TR", ref)
    P("GetRegList(country) ilk 600:", (b or "")[:600])
    j = parse_json(b or "")
    states = find_items(j) if j is not None else []
    if not states:
        return None
    states = sorted({(i, n) for i, n, _ in states}, key=lambda x: x[1])
    iller = []
    for sid, sname in states:
        b = get(f"/tr-TR/home/GetRegList?ChangeType=state&CountryId=2&StateId={sid}&Culture=tr-TR", ref)
        if sid == states[0][0]:
            P("GetRegList(state) ilk 600:", (b or "")[:600])
        j = parse_json(b or "")
        ils = sorted({(i, n, u) for i, n, u in find_items(j)} if j is not None else [], key=lambda x: x[1])
        if not ils:
            P(f"  {sname}: ilçe listesi boş")
            continue
        iller.append([sid, tr_title(sname), [[i, tr_title(n), u] for i, n, u in ils]])
    out = {"v": 1, "src": "site", "updated": today().isoformat(), "iller": iller}
    if iller:
        write_json(path, out)
        P(f"{len(iller)} il, {sum(len(i[2]) for i in iller)} ilçe kaydedildi.")
        return out
    return None


class Rows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.cur, self.cell, self.in_cell = [], None, "", False
    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.cur = []
        elif tag in ("td", "th") and self.cur is not None:
            self.in_cell, self.cell = True, ""
    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.in_cell:
            self.cur.append(re.sub(r"\s+", " ", self.cell).strip()); self.in_cell = False
        elif tag == "tr" and self.cur is not None:
            self.rows.append(self.cur); self.cur = None
    def handle_data(self, d):
        if self.in_cell:
            self.cell += d


def to_iso(text):
    m = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", text)
    if m:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    m = re.search(r"(\d{1,2})\s+([A-Za-zÇĞİÖŞÜçğıöşü]+)\s+(\d{4})", text)
    if m:
        low = m.group(2).replace("İ", "i").replace("I", "ı").lower()
        if low in MONTHS:
            return f"{m.group(3)}-{MONTHS.index(low)+1:02d}-{int(m.group(1)):02d}"
    return None


def parse_table(html):
    p = Rows()
    p.feed(html)
    days = {}
    for r in p.rows:
        iso = next((to_iso(c) for c in r if to_iso(c)), None)
        times = [t for c in r for t in re.findall(r"\b(\d{1,2}:\d{2})\b", c)]
        if iso and len(times) >= 6:
            t = [x.zfill(5) for x in times[-6:]]
            if all(0 <= int(x[:2]) < 24 and int(x[3:]) < 60 for x in t):
                days[iso] = t
    return days


def check_sanity(days):
    bad = 0
    for t in days.values():
        m = [int(x[:2]) * 60 + int(x[3:]) for x in t]
        if not (m[0] < m[1] < m[2] < m[3] < m[4]):
            bad += 1
    return bad == 0


def fetch_city(cid, url):
    paths = []
    if url and not url.startswith("http"):
        paths.append("/tr-TR/" + str(cid) + "/" + url.strip("/").split("/")[-1])
    paths += [f"/tr-TR/{cid}", ]
    for p in paths:
        html = get(p, HOST + "/")
        if not html:
            continue
        days = parse_table(html)
        if days:
            return days, html
    return {}, ""


def save_city(cid, days):
    t0 = today()
    path = os.path.join(OUT, "times", f"{cid}.json")
    old = read_json(path) or {}
    keep = {k: v for k, v in (old.get("t") or {}).items() if k >= (t0 - datetime.timedelta(days=1)).isoformat()}
    keep.update(days)
    write_json(path, {"id": cid, "fetched": t0.isoformat(), "t": dict(sorted(keep.items()))})


def stale(cid):
    st = read_json(os.path.join(OUT, "times", f"{cid}.json"))
    if not st or not st.get("t"):
        return 10**6
    age = (today() - datetime.date.fromisoformat(st.get("fetched", "2000-01-01"))).days
    # Veri 10 günden az kaldıysa yaşına bakmadan yenile
    kisa = max(st["t"]) < (today() + datetime.timedelta(days=10)).isoformat()
    if kisa:
        return max(age, 1)
    return age if age >= REFRESH_DAYS else -1


def main():
    P("Başladı:", datetime.datetime.now(TZ).isoformat(timespec="seconds"))
    places = load_places()
    if not places:
        P("DURDU: yer listesi okunamadı. Diyanet sitesi cevabı yukarıda.")
        save_probe(); sys.exit(1)
    cities = [(c[0], c[2] if len(c) > 2 else "") for il in places["iller"] for c in il[2]]
    todo = sorted([(stale(c), c, u) for c, u in cities if stale(c) >= 0], reverse=True)[:MAX_CITIES]
    P(f"Toplam {len(cities)} ilçe, güncellenecek {len(todo)}")
    ok = fail = 0
    for n, (_, cid, url) in enumerate(todo):
        days, html = fetch_city(cid, url)
        good = bool(days) and check_sanity(days) and max(days) >= (today() + datetime.timedelta(days=5)).isoformat()
        if n < 2:
            P(f"örnek ilçe {cid}: {len(days)} gün, ilk: {dict(list(sorted(days.items()))[:2])}")
            if not days:
                P("sayfa başı:", html[:800].replace("\n", " "))
        if good:
            save_city(cid, days); ok += 1
        else:
            fail += 1
            P(f"  {cid} okunamadı ({len(days)} gün)")
        if n + 1 == TRIAL and ok < TRIAL:
            P(f"DURDU: ilk {TRIAL} denemenin hepsi doğru okunmadı (başarılı: {ok}).")
            break
    have = sum(1 for c, _ in cities if os.path.exists(os.path.join(OUT, "times", f"{c}.json")))
    write_json(os.path.join(OUT, "meta.json"), {
        "updated": datetime.datetime.now(TZ).isoformat(timespec="seconds"), "src": "site",
        "ilce_toplam": len(cities), "dosyasi_olan": have, "bu_calismada_guncellenen": ok, "basarisiz": fail})
    P(f"Bitti: {ok} güncellendi, {fail} başarısız, {have}/{len(cities)} ilçede veri var.")
    save_probe()
    # Güncellenecek ilçe yoksa hata değil: veri zaten güncel
    if todo and ok == 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
