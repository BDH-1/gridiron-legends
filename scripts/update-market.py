#!/usr/bin/env python3
"""Regenerate the Gridiron Legends card market from real NFL stats.

Run from the repo root:   python3 scripts/update-market.py
Then rebuild and ship:    npm run build && git add market.json market-history.json market-details.json headshots src/game.tsx app.js && git commit -m "Market update" && git push

Data (all public ESPN endpoints, nothing invented):
  * team rosters      site.api.espn.com/.../teams/{id}/roster        -> current team, practice-squad status
  * team schedules    site.api.espn.com/.../teams/{id}/schedule      -> which weeks each team played (byes)
  * league injuries   site.api.espn.com/.../nfl/injuries             -> Out / Doubtful / Injured Reserve
  * player game logs  site.web.api.espn.com/.../athletes/{id}/gamelog -> per-game 2026 regular-season stats

Each current (non-Legend) player gets a sell-price multiplier:
  points per game from position-appropriate stats (half-PPR style for offense, IDP style for defense),
  score = 0.4 * season points-per-game + 0.6 * average over the team's last 4 played weeks (missed games count 0),
  ratio = score / median season PPG of that position group in the card pool,
  multiplier = clamp(ratio ** 0.6, 0.5, 2.0), then status: practice squad x0.75, IR x0.85, Out x0.92, Doubtful x0.95.
  Players not on any NFL roster (unsigned or retired) are set to 0.70. Players with no game-log data
  (offensive linemen, players who have not played) start at 1.00 and only take the status adjustment.
Legends are not priced here; the app moves them with a seeded random walk.

Outputs:
  market.json            {"asOf", "week", "source", "players": {name: [multiplier, previousMultiplier]}}  (fetched by the app)
  market-details.json    the stats behind each multiplier, for review
  src/game.tsx           the bundled offline fallback between // MARKET-DATA-BEGIN and // MARKET-DATA-END
"""
import json, re, sys, time, unicodedata, urllib.request, concurrent.futures, datetime
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src" / "game.tsx"
OUT = ROOT / "market.json"
DETAILS = ROOT / "market-details.json"
HISTORY = ROOT / "market-history.json"
HEADSHOTS = ROOT / "headshots"
SEASON = 2026
UA = {"User-Agent": "Mozilla/5.0 (gridiron-legends market script)"}
ESPN_TO_GAME = {"WSH": "WAS"}
ALIASES = {"saucegardner": ["ahmadgardner"], "patricksurtain": ["patsurtain"], "chuckaddison": []}
LO, HI = 0.5, 2.0


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.loads(r.read())
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


def norm(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower().replace("\u2019", "'").replace(".", "")
    s = re.sub(r"\b(jr|sr|ii|iii|iv|v)\b", "", s)
    return re.sub(r"[^a-z0-9]+", "", s)


def game_players():
    t = GAME.read_text()
    teams = [row.split(",")[0] for row in re.search(r'const TEAMS: Team\[\] = "([^"]+)"', t).group(1).split(";")]
    start = t.find("const ROSTER:")
    block = t[start:t.find("};", start)]
    out = []
    for pack in ("rookie", "stars", "legends"):
        i = block.find(pack + ":")
        q = block.find('"', i)
        s = block[q + 1:block.find('"', q + 1)]
        for idx, row in enumerate(s.split(";")):
            parts = (row.split(",") + [""] * 7)[:7]
            name, pos, _num, _tier, ab, cur, _idn = parts
            home = ab or (teams[idx // 2] if idx < 64 else teams[idx - 64])
            out.append({"name": name, "pos": pos, "pack": pack, "team": cur or home, "tier": int(_tier) if _tier.isdigit() else 3})
    return out


def group_of(pos):
    p = pos.upper()
    if p == "QB": return "QB"
    if p in ("RB", "FB"): return "RB"
    if p == "WR": return "WR"
    if p == "TE": return "TE"
    if p in ("DE", "DT", "DL", "EDGE", "NT"): return "DL"
    if p in ("LB", "OLB", "ILB", "MLB"): return "LB"
    if p in ("CB", "S", "FS", "SS", "DB"): return "DB"
    return "OL"  # OT, G, C, K, P: no box-score stats in game logs


def fnum(v):
    try:
        return float(str(v).replace(",", ""))
    except ValueError:
        return 0.0


def points(group, row):
    g = lambda k: fnum(row.get(k, 0))
    if group in ("QB", "RB", "WR", "TE"):
        p = 0.04 * g("passingYards") + 4 * g("passingTouchdowns") + 0.1 * g("rushingYards") + 6 * g("rushingTouchdowns")
        p += 0.5 * g("receptions") + 0.1 * g("receivingYards") + 6 * g("receivingTouchdowns") - 2 * g("fumblesLost")
        if group == "QB":
            p -= 2 * g("interceptions")
        return p
    if group in ("DL", "LB", "DB"):
        return (g("totalTackles") + 3 * g("sacks") + 1 * g("stuffs") + 4 * g("interceptions") + 6 * g("interceptionTouchdowns")
                + 1.5 * g("passesDefended") + 2.5 * g("fumblesForced") + 2 * g("fumblesRecovered"))
    return 0.0


def main():
    players = [p for p in game_players() if p["pack"] != "legends"]
    print(f"card pool: {len(players)} current players")

    teams = get("https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams?limit=50")["sports"][0]["leagues"][0]["teams"]
    tids = [(t["team"]["id"], t["team"]["abbreviation"]) for t in teams]

    def roster(x):
        return x[1], get(f"https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/{x[0]}/roster")

    def schedule(x):
        return x[1], get(f"https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/{x[0]}/schedule?season={SEASON}&seasontype=2")

    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        rosters = dict(ex.map(roster, tids))
        schedules = dict(ex.map(schedule, tids))

    # Weeks each team has completed games in.
    played_weeks, latest = {}, 0
    for ab, d in schedules.items():
        team = ESPN_TO_GAME.get(ab, ab)
        wk = set()
        for ev in d.get("events", []):
            comp = (ev.get("competitions") or [{}])[0]
            done = ((comp.get("status") or {}).get("type") or {}).get("completed")
            w = (ev.get("week") or {}).get("number")
            if done and w:
                wk.add(int(w))
        played_weeks[team] = sorted(wk)
        latest = max([latest] + list(wk))
    print(f"latest completed week: {latest}")

    index = {}
    for ab, d in rosters.items():
        team = ESPN_TO_GAME.get(ab, ab)
        for grp in d.get("athletes", []):
            for it in grp.get("items", []):
                rec = {"id": it["id"], "name": it["displayName"], "team": team,
                       "status": (it.get("status") or {}).get("name") or "Active",
                       "pos": (it.get("position") or {}).get("abbreviation") or ""}
                for k in {norm(it["displayName"]), norm(it.get("fullName") or it["displayName"])}:
                    index.setdefault(k, []).append(rec)

    injuries = {}
    inj = get("https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries")
    for t in inj.get("injuries", []):
        for i in t.get("injuries", []):
            ath = i.get("athlete") or {}
            href = next((l.get("href", "") for l in ath.get("links", []) if "/id/" in l.get("href", "")), "")
            m = re.search(r"/id/(\d+)", href)
            if m:
                injuries[m.group(1)] = i.get("status") or ""

    def match(p):
        keys = [norm(p["name"])] + ALIASES.get(norm(p["name"]), [])
        hits = []
        for k in keys:
            hits += index.get(k, [])
        if not hits:
            return None
        if len(hits) == 1:
            return hits[0]
        same = [h for h in hits if h["team"] == p["team"]]
        if len(same) == 1:
            return same[0]
        grp = group_of(p["pos"])
        pos = [h for h in hits if group_of(h["pos"]) == grp or h["pos"] == p["pos"]]
        return (same or pos or hits)[0]

    for p in players:
        p["espn"] = match(p)

    def gamelog(p):
        e = p["espn"]
        if not e:
            return p["name"], []
        d = get(f"https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/{e['id']}/gamelog?season={SEASON}")
        names = d.get("names") or []
        evmeta = d.get("events") or {}
        games = []
        for st in (d.get("seasonTypes") or []):
            if "Regular" not in (st.get("displayName") or "") or str(SEASON) not in (st.get("displayName") or ""):
                continue
            for cat in st.get("categories", []):
                for ev in cat.get("events", []):
                    meta = evmeta.get(ev.get("eventId")) or {}
                    w = meta.get("week")
                    if not w:
                        continue
                    row = dict(zip(names, ev.get("stats") or []))
                    games.append({"week": int(w), "row": row})
        return p["name"], games

    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        logs = dict(ex.map(gamelog, players))

    # Per-player points.
    for p in players:
        grp = group_of(p["pos"])
        p["group"] = grp
        games = logs.get(p["name"], [])
        p["games"] = [{"week": g["week"], "pts": round(points(grp, g["row"]), 2), "row": g["row"]} for g in games]
        p["gp"] = len(p["games"])
        p["ppg"] = round(sum(g["pts"] for g in p["games"]) / p["gp"], 2) if p["gp"] else None

    med = {}
    for grp in ("QB", "RB", "WR", "TE", "DL", "LB", "DB"):
        vals = [p["ppg"] for p in players if p["group"] == grp and p["ppg"] is not None and p["ppg"] > 0]
        med[grp] = round(median(vals), 2) if vals else None
    print("group medians (season PPG):", med)

    prev = {}
    if OUT.exists():
        try:
            old = json.loads(OUT.read_text())
            # Arrows compare against the previous NFL week's prices; re-running within the same week keeps that baseline.
            col = 1 if int(old.get("week") or 0) == latest else 0
            prev = {k: v[col] for k, v in old.get("players", {}).items()}
        except Exception:
            prev = {}

    market, details = {}, {}
    for p in players:
        e = p["espn"]
        status = e["status"] if e else "Not on an NFL roster"
        inj_status = injuries.get(e["id"], "") if e else ""
        team = e["team"] if e else p["team"]
        weeks = played_weeks.get(team, [])
        last4 = weeks[-4:]
        by_week = {g["week"]: g["pts"] for g in p["games"]}
        recent = round(sum(by_week.get(w, 0.0) for w in last4) / len(last4), 2) if last4 else None
        note = ""
        if not e:
            mult = 0.70
            note = "unsigned or retired: set to 0.70"
            score = None
        elif p["ppg"] is None or p["group"] == "OL" or not med.get(p["group"]):
            mult = 1.0
            score = None
            note = "no game-log stats: 1.00 base"
        else:
            score = round(0.4 * p["ppg"] + 0.6 * (recent or 0.0), 2)
            ratio = score / med[p["group"]] if med[p["group"]] else 1.0
            mult = max(LO, min(HI, ratio ** 0.6 if ratio > 0 else LO))
        if e:
            if status == "Practice Squad":
                mult *= 0.75; note += "; practice squad x0.75"
            low = inj_status.lower()
            if "reserve" in low or low == "ir":
                mult *= 0.85; note += "; injured reserve x0.85"
            elif low == "out":
                mult *= 0.92; note += "; out x0.92"
            elif low == "doubtful":
                mult *= 0.95; note += "; doubtful x0.95"
        mult = round(max(LO, min(HI, mult)), 2)
        before = round(prev.get(p["name"], 1.0), 2)
        market[p["name"]] = [mult, before]
        totals = {}
        for g in p["games"]:
            for k, v in g["row"].items():
                if k in ("passingYards", "passingTouchdowns", "interceptions", "rushingYards", "rushingTouchdowns", "receptions",
                         "receivingYards", "receivingTouchdowns", "totalTackles", "sacks", "passesDefended", "fumblesForced"):
                    totals[k] = round(totals.get(k, 0) + fnum(v), 1)
        details[p["name"]] = {
            "team": team, "pos": p["pos"], "group": p["group"], "espnId": e["id"] if e else None,
            "rosterStatus": status, "injury": inj_status or None, "gp": p["gp"], "ppg": p["ppg"],
            "last4Weeks": last4, "last4Avg": recent, "score": score, "groupMedianPPG": med.get(p["group"]),
            "multiplier": mult, "previous": before, "note": note.strip("; "), "seasonTotals": totals,
        }

    # Download real ESPN headshots locally for the top risers and biggest drops.
    HEADSHOTS.mkdir(exist_ok=True)
    tier_of = {p["name"]: p.get("tier", 3) for p in players}
    espn_of = {p["name"]: p["espn"]["id"] for p in players if p.get("espn")}
    ranked = [(n, v[0], v[1], round((v[0] / v[1] - 1) * 100) if v[1] > 0 else 0) for n, v in market.items()]
    top_up = sorted([x for x in ranked if x[3] > 0], key=lambda x: (-x[3], -x[1], -tier_of.get(x[0], 3), x[0]))[:15]
    top_dn = sorted([x for x in ranked if x[3] < 0], key=lambda x: (x[3], x[1], -tier_of.get(x[0], 3), x[0]))[:15]
    want_names = {x[0] for x in top_up + top_dn}

    def fetch_headshot(name):
        eid = espn_of.get(name)
        if not eid:
            return name, None
        dest = HEADSHOTS / f"{eid}.png"
        if dest.exists() and dest.stat().st_size > 500:
            return name, eid
        url = f"https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/{eid}.png&w=160&h=116"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
                raw = r.read()
            if raw.startswith(b"\x89PNG") and len(raw) > 500:
                dest.write_bytes(raw)
                return name, eid
        except Exception:
            pass
        return name, None

    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        got = dict(ex.map(fetch_headshot, sorted(want_names)))
    ids = {n: eid for n, eid in espn_of.items() if (HEADSHOTS / f"{eid}.png").exists()}
    print(f"headshots ready: {len(ids)} local PNGs ({sum(1 for v in got.values() if v)}/{len(want_names)} movers)")

    as_of = datetime.date.today().isoformat()
    source = f"ESPN 2026 regular-season game logs, rosters, schedules and injury report through week {latest}"
    payload = {"asOf": as_of, "week": latest, "source": source, "players": market, "ids": ids}
    OUT.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False) + "\n")

    # 2.56.00: keep a dated history of every weekly snapshot for the card price-trend chart.
    # Real recorded multipliers only; re-running on the same day replaces that day's snapshot.
    snaps = []
    if HISTORY.exists():
        try:
            snaps = [s for s in json.loads(HISTORY.read_text()).get("snapshots", []) if isinstance(s, dict) and isinstance(s.get("asOf"), str)]
        except Exception:
            snaps = []
    snaps = [s for s in snaps if s["asOf"] != as_of]
    snaps.append({"asOf": as_of, "week": latest, "players": {n: v[0] for n, v in market.items()}})
    snaps.sort(key=lambda s: s["asOf"])
    HISTORY.write_text(json.dumps({"snapshots": snaps}, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"market history: {len(snaps)} snapshots ({snaps[0]['asOf']} to {snaps[-1]['asOf']})")
    DETAILS.write_text(json.dumps({"asOf": as_of, "week": latest, "source": source, "groupMedians": med, "players": details}, indent=1, ensure_ascii=False) + "\n")

    t = GAME.read_text()
    begin, end = "// MARKET-DATA-BEGIN", "// MARKET-DATA-END"
    if begin in t and end in t:
        bundled = ("const MARKET_BUNDLED: MarketData = " + json.dumps(payload,
                   separators=(",", ":"), ensure_ascii=False) + ";")
        t = t[:t.find(begin) + len(begin)] + "\n" + bundled + "\n" + t[t.find(end):]
        hb, he = "// MARKET-HISTORY-BEGIN", "// MARKET-HISTORY-END"
        if hb in t and he in t:
            t = t[:t.find(hb) + len(hb)] + "\nconst HISTORY_BUNDLED: MarketHistory = " + json.dumps({"snapshots": snaps}, separators=(",", ":"), ensure_ascii=False) + ";\n" + t[t.find(he):]
        GAME.write_text(t)
        print("updated bundled fallback in src/game.tsx")
    else:
        print("WARNING: market markers not found in src/game.tsx; bundled fallback not updated", file=sys.stderr)

    unmatched = [p["name"] for p in players if not p["espn"]]
    print(f"matched {len(players) - len(unmatched)}/{len(players)}; not on a roster: {unmatched}")
    ms = sorted(market.items(), key=lambda kv: kv[1][0])
    print("lowest:", ms[:8])
    print("highest:", ms[-8:])
    print(f"wrote {OUT.name} and {DETAILS.name} (as of {as_of}, week {latest})")


if __name__ == "__main__":
    main()
