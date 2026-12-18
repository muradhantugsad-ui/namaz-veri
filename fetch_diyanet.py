#!/usr/bin/env python3
"""Diyanet Awqat Salah API -> statik JSON dosyaları. Her gece 00:05 çalışır."""
import os, sys, json, time, re, datetime, urllib.request, urllib.error

BASE = os.environ.get("DIYANET_BASE", "https://awqatsalah.diyanet.gov.tr").rstrip("/")
EMAIL = os.environ.get("DIYANET_EMAIL", "")
PASSWORD = os.environ.get("DIYANET_PASSWORD", "")
OUT = os.environ.get("OUT_DIR", "data")
BUDGET = int(os.environ.get("MAX_REQUESTS", "900"))
DELAY = float(os.environ.get("DELAY", "0.4"))
MIN_DAYS_AHEAD = int(os.environ.get("MIN_DAYS_AHEAD", "10"))
REFRESH_DAYS = int(os.environ.get("REFRESH_DAYS", "7"))
FORCE_ALL = os.environ.get("FORCE_ALL", "") == "1"
SLEEP_429 = float(os.environ.get("SLEEP_429", "60"))
TZ = datetime.timezone(datetime.timedelta(hours=3))

requests_made = 0
token = ""
token_time = 0.0


class RateLimited(Exception):
    pass


def log(*a):
    print(*a, flush=True)


def today():
    return datetime.datetime.now(TZ).date()


def http(method, path, body=None, auth=True, _retry=0):
    global requests_made, token
    if requests_made >= BUDGET:
        raise RateLimited("istek bütçesi doldu")
    if auth and time.time() - token_time > 20 * 60:
        login()
    requests_made += 1
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    req.add_header("Accept", "application/json")
    if auth and token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        if e.code == 401 and auth and _retry < 1:
            login()
            return http(method, path, body, auth, _retry + 1)
        if e.code == 429 or e.code >= 500:
            if _retry >= 4:
                raise RateLimited(f"HTTP {e.code} tekrar tekrar geldi: {path}")
            wait = float(e.headers.get("Retry-After") or SLEEP_429)
            log(f"  HTTP {e.code}, {wait:.0f} sn bekleniyor ({path})")
            time.sleep(wait)
            return http(method, path, body, auth, _retry + 1)
        raise RuntimeError(f"HTTP {e.code} {path}")
    time.sleep(DELAY)
    j = json.loads(raw)
    if isinstance(j, dict) and "success" in j and not j["success"]:
        raise RuntimeError(f"API hata: {j.get('message')} ({path})")
    return j.get("data") if isinstance(j, dict) and "data" in j else j


def login():
    global token, token_time
    if not EMAIL or not PASSWORD:
        log("DIYANET_EMAIL ve DIYANET_PASSWORD tanımlı değil.")
        sys.exit(2)
    req = urllib.request.Request(
        BASE + "/Auth/Login",
        data=json.dumps({"email": EMAIL, "password": PASSWORD}).encode(),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            j = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        log(f"Giriş başarısız (HTTP {e.code}). E-posta/şifreyi ve Diyanet iznini kontrol et.")
        sys.exit(2)
    d = j.get("data") or {}
    token = d.get("accessToken") or ""
    if not token:
        log("Giriş yanıtında accessToken yok:", j.get("message"))
        sys.exit(2)
    token_time = time.time()


def tr_title(s):
    low = s.strip().replace("I", "ı").replace("İ", "i").lower()
    out = []
    for w in re.split(r"(\s+|-)", low):
        if not w or w.isspace() or w == "-":
            out.append(w)
            continue
        out.append(w[0].replace("i", "İ").replace("ı", "I").upper() + w[1:])
    return "".join(out)


def fold(s):
    return s.upper().replace("İ", "I").replace("Ü", "U").replace("Ş", "S").replace("Ğ", "G").replace("Ö", "O").replace("Ç", "C")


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


def load_places():
    path = os.path.join(OUT, "places.json")
    cur = read_json(path)
    if cur and not FORCE_ALL:
        age = (today() - datetime.date.fromisoformat(cur["updated"])).days
        if age < 30:
            return cur
    log("Yer listesi indiriliyor...")
    countries = http("GET", "/api/Place/Countries") or []
    tr = [c for c in countries if "TURKIYE" in fold(c["name"]) or "TURKEY" in fold(c["name"])]
    if not tr:
        log("Türkiye bulunamadı. Gelen ülkeler:", [c["name"] for c in countries][:20])
        sys.exit(3)
    states = http("GET", f"/api/Place/States/{tr[0]['id']}") or []
    iller = []
    for st in sorted(states, key=lambda x: fold(x["name"])):
        cities = http("GET", f"/api/Place/Cities/{st['id']}") or []
        iller.append([st["id"], tr_title(st["name"]),
                      [[c["id"], tr_title(c["name"])] for c in sorted(cities, key=lambda x: fold(x["name"]))]])
    out = {"v": 1, "updated": today().isoformat(), "iller": iller}
    write_json(path, out)
    log(f"{len(iller)} il, {sum(len(i[2]) for i in iller)} ilçe kaydedildi.")
    return out


def hhmm(v):
    return (v or "")[:5]


def parse_rows(rows):
    days = {}
    for r in rows or []:
        iso = (r.get("gregorianDateShortIso8601") or "")[:10]
        if not re.match(r"\d{4}-\d{2}-\d{2}$", iso):
            m = re.match(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", r.get("gregorianDateShort") or "")
            if not m:
                continue
            iso = f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
        t = [hhmm(r.get(k)) for k in ("fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha")]
        if all(re.match(r"\d{2}:\d{2}$", x) for x in t):
            days[iso] = t
    return days


def update_city(cid):
    t0 = today()
    days = parse_rows(http("GET", f"/api/PrayerTime/Monthly/{cid}"))
    if not days or max(days) < (t0 + datetime.timedelta(days=MIN_DAYS_AHEAD)).isoformat():
        body = {"cityId": cid,
                "startDate": datetime.datetime.combine(t0, datetime.time(0, 0)).isoformat() + "Z",
                "endDate": datetime.datetime.combine(t0 + datetime.timedelta(days=35), datetime.time(0, 0)).isoformat() + "Z"}
        days.update(parse_rows(http("POST", "/api/PrayerTime/DateRange/", body)))
    if not days:
        raise RuntimeError("vakit verisi boş")
    path = os.path.join(OUT, "times", f"{cid}.json")
    old = read_json(path) or {}
    keep = {k: v for k, v in (old.get("t") or {}).items() if k >= (t0 - datetime.timedelta(days=1)).isoformat()}
    keep.update(days)
    write_json(path, {"id": cid, "fetched": t0.isoformat(), "t": dict(sorted(keep.items()))})


def needs_update(cid):
    st = read_json(os.path.join(OUT, "times", f"{cid}.json"))
    if FORCE_ALL or not st or not st.get("t"):
        return 10**6, True
    t0 = today()
    ahead = (datetime.date.fromisoformat(max(st["t"])) - t0).days
    try:
        age = (t0 - datetime.date.fromisoformat(st.get("fetched", "2000-01-01"))).days
    except ValueError:
        age = 999
    return age, (ahead < MIN_DAYS_AHEAD or age >= REFRESH_DAYS)


def main():
    login()
    places = load_places()
    ids = [c[0] for il in places["iller"] for c in il[2]]
    todo = []
    for cid in ids:
        pr, need = needs_update(cid)
        if need:
            todo.append((pr, cid))
    todo.sort(reverse=True)
    log(f"Toplam {len(ids)} ilçe, güncellenecek {len(todo)}, istek bütçesi {BUDGET - requests_made}.")
    ok = failed = 0
    stopped = False
    for _, cid in todo:
        try:
            update_city(cid)
            ok += 1
        except RateLimited as e:
            log("Duruldu:", e, "- kalanlar sonraki gece devam eder.")
            stopped = True
            break
        except Exception as e:
            failed += 1
            log(f"  {cid} atlandı: {e}")
    have = sum(1 for cid in ids if os.path.exists(os.path.join(OUT, "times", f"{cid}.json")))
    write_json(os.path.join(OUT, "meta.json"), {
        "updated": datetime.datetime.now(TZ).isoformat(timespec="seconds"),
        "ilce_toplam": len(ids), "dosyasi_olan": have,
        "bu_calismada_guncellenen": ok, "basarisiz": failed, "bütce_doldu": stopped,
    })
    log(f"Bitti: {ok} güncellendi, {failed} başarısız, {have}/{len(ids)} ilçenin verisi var, {requests_made} istek.")


if __name__ == "__main__":
    main()
