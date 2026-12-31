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
  2.60.00 recurring-trend model: form = 0.6 * season PPG + 0.4 * average over the team's last 4 played weeks
  (missed games count 0), relative to the position-group median; raw = clamp(form ** 0.6, 0.5, 2.0).
  The price walks week by week from 1.00, moving halfway toward raw each week, capped by the streak of
  consecutive games above/below the player's own season average: 1 game 3%, 2 games 7%, 3 games 12%, 4+ games 18%.
  Status after the walk: practice squad x0.75, IR x0.85, Out x0.92, Doubtful x0.95.
  Players not on any NFL roster (unsigned or retired) are set to 0.70.
  Offensive linemen (and K/P) use real ESPN team box scores per game: 0.5*points + 0.04*rush yds + 0.015*total yds - 0.75*sacks allowed.
  previous = the price actually published in the previous week's update (model fallback for new players).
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

    # Team game info (dates, scores) and, for offensive linemen, real team box-score offense per game.
    team_games = {}  # team -> {week: {"date", "pts", "oppPts", "event"}}
    for ab, d in schedules.items():
        team = ESPN_TO_GAME.get(ab, ab)
        tg = {}
        for ev in d.get("events", []):
            comp = (ev.get("competitions") or [{}])[0]
            done = ((comp.get("status") or {}).get("type") or {}).get("completed")
            w = (ev.get("week") or {}).get("number")
            if not (done and w):
                continue
            me = next((c for c in comp.get("competitors", []) if str(c.get("id")) == str(next((t[0] for t in tids if t[1] == ab), ""))), None)
            opp = next((c for c in comp.get("competitors", []) if c is not me), None)
            def sc(c):
                v = (c or {}).get("score")
                if isinstance(v, dict):
                    v = v.get("value", v.get("displayValue"))
                return fnum(v) if v is not None else None
            tg[int(w)] = {"date": (ev.get("date") or "")[:10], "pts": sc(me), "oppPts": sc(opp), "event": ev.get("id")}
        team_games[team] = tg

    ol_teams = sorted({(p["espn"]["team"] if p["espn"] else p["team"]) for p in players if p["group"] == "OL"})
    ev_ids = sorted({g["event"] for t in ol_teams for g in team_games.get(t, {}).values() if g.get("event")})

    def summary(eid):
        try:
            return eid, get(f"https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event={eid}")
        except Exception:
            return eid, None

    with concurrent.futures.ThreadPoolExecutor(10) as ex:
        summaries = dict(ex.map(summary, ev_ids))
    team_box = {}  # team -> {week: {stat: value}}
    for t in ol_teams:
        for w, g in team_games.get(t, {}).items():
            d = summaries.get(g.get("event"))
            if not d:
                continue
            for tb in (d.get("boxscore") or {}).get("teams", []):
                ab = (tb.get("team") or {}).get("abbreviation")
                if ESPN_TO_GAME.get(ab, ab) != t:
                    continue
                st = {x.get("name"): x.get("displayValue") for x in tb.get("statistics", [])}
                sacks = fnum(str(st.get("sacksYardsLost", "0")).split("-")[0])
                team_box.setdefault(t, {})[w] = {"rush": fnum(st.get("rushingYards", 0)), "sacks": sacks,
                                                 "yards": fnum(st.get("totalYards", 0)), "pts": g["pts"]}
    print(f"team box scores for OL: {len(ev_ids)} games, {sum(len(v) for v in team_box.values())} team-games")

    def ol_points(team, w):
        b = team_box.get(team, {}).get(w)
        if not b or b["pts"] is None:
            return None
        # Team offense line score: points scored, rushing yards, total yards, minus sacks allowed.
        return 0.5 * b["pts"] + 0.04 * b["rush"] + 0.015 * b["yards"] - 0.75 * b["sacks"]

    # ---- 2.60.00 recurring-trend pricing model ----
    # For an as-of week W, each player's multiplier is built from real games up to week W only:
    #   season  = average points over the team's played weeks <= W (missed games count 0), relative to the group median
    #   recent  = average over the team's last 4 played weeks <= W, relative to the group median
    #   form    = 0.6 * season + 0.4 * recent
    #   raw     = clamp(form ** 0.6, 0.5, 2.0)
    # The price then walks week by week from 1.00: each week it moves a fraction (0.5) of the way toward raw,
    # with the weekly move capped by the current streak of consecutive games above/below the player's own
    # season baseline: 1 game -> 3%, 2 -> 7%, 3 -> 12%, 4+ -> 18%. One odd game can only nudge the price.
    GROUPS = ("QB", "RB", "WR", "TE", "DL", "LB", "DB", "OL")

    def perf_series(p):
        team = p["espn"]["team"] if p["espn"] else p["team"]
        weeks = played_weeks.get(team, [])
        if p["group"] == "OL":
            by_week = {w: ol_points(team, w) for w in weeks}
            by_week = {w: v for w, v in by_week.items() if v is not None}
            return team, weeks, by_week, True
        return team, weeks, {g["week"]: g["pts"] for g in p["games"]}, False

    series = {p["name"]: perf_series(p) for p in players}

    def stats_through(p, W):
        team, weeks, by_week, team_based = series[p["name"]]
        ws = [w for w in weeks if w <= W]
        if team_based:
            vals = [by_week[w] for w in ws if w in by_week]
            if not vals:
                return None
            season = sum(vals) / len(vals)
            last = [by_week[w] for w in ws[-4:] if w in by_week]
            recent = sum(last) / len(last) if last else season
            games = [(w, by_week[w]) for w in ws if w in by_week]
        else:
            if not p["games"] or not ws:
                return None
            vals = [by_week.get(w, 0.0) for w in ws]
            season = sum(vals) / len(vals)
            last = ws[-4:]
            recent = sum(by_week.get(w, 0.0) for w in last) / len(last)
            games = [(w, by_week.get(w, 0.0)) for w in ws]
        return {"season": season, "recent": recent, "games": games, "weeks": ws}

    def medians_through(W):
        out = {}
        for grp in GROUPS:
            vals = []
            for p in players:
                if p["group"] != grp or not p["espn"]:
                    continue
                st = stats_through(p, W)
                if st and st["season"] > 0:
                    vals.append(st["season"])
            out[grp] = median(vals) if vals else None
        return out

    CAPS = {1: 0.03, 2: 0.07, 3: 0.12}
    def cap_for(streak):
        return CAPS.get(streak, 0.18 if streak >= 4 else 0.03)

    def streak_of(games, season):
        # consecutive most-recent games on the same side of the player's own season average (within 5% counts as neutral and stops the streak)
        if len(games) < 1 or season <= 0:
            return 0, "flat"
        base = season
        def side(v):
            if v > base * 1.05: return "up"
            if v < base * 0.95: return "down"
            return "flat"
        last = side(games[-1][1])
        if last == "flat":
            return 0, "flat"
        n = 0
        for _, v in reversed(games):
            if side(v) == last:
                n += 1
            else:
                break
        return n, last

    med_cache = {}
    def price_through(p, W, trail=None):
        if not p["espn"]:
            return 0.70
        m = 1.0
        first = 1
        for w in range(first, W + 1):
            st = stats_through(p, w)
            if w not in med_cache:
                med_cache[w] = medians_through(w)
            md = med_cache[w].get(p["group"])
            if not st or not md:
                if trail is not None:
                    trail.append({"week": w, "price": round(m, 4), "note": "no games yet"})
                continue
            form = 0.6 * st["season"] / md + 0.4 * st["recent"] / md
            raw = max(LO, min(HI, form ** 0.6 if form > 0 else LO))
            streak, direction = streak_of(st["games"], st["season"])
            want = 0.5 * (raw - m)
            cap = cap_for(streak)
            # A move against the current streak (e.g. price drifting while form is mixed) is limited to the one-game cap.
            step = max(-cap * m, min(cap * m, want))  # caps are percentages of the current price
            m = max(LO, min(HI, m + step))
            if trail is not None:
                trail.append({"week": w, "price": round(m, 4), "season": round(st["season"], 2), "recent": round(st["recent"], 2),
                              "groupMedian": round(md, 2), "raw": round(raw, 3), "streak": streak, "streakDir": direction, "cap": cap})
        return m

    def status_factor(p):
        e = p["espn"]
        if not e:
            return 1.0, ""
        f, note = 1.0, ""
        if e["status"] == "Practice Squad":
            f *= 0.75; note += "; practice squad x0.75"
        low = injuries.get(e["id"], "").lower()
        if "reserve" in low or low == "ir":
            f *= 0.85; note += "; injured reserve x0.85"
        elif low == "out":
            f *= 0.92; note += "; out x0.92"
        elif low == "doubtful":
            f *= 0.95; note += "; doubtful x0.95"
        return f, note

    med = {g: (round(v, 2) if v else None) for g, v in medians_through(latest).items()}
    print("group medians (season PPG through week", latest, "):", med)

    # Preserve the prices players actually saw in earlier weekly updates.
    last_market = {}
    if OUT.exists():
        last_market = json.loads(OUT.read_text())
    last_week = int(last_market.get("week") or 0)
    last_players = last_market.get("players") or {}
    if last_week > latest:
        raise RuntimeError(f"Latest completed week {latest} is older than saved market week {last_week}")
    recorded = {}
    if HISTORY.exists():
        for snap in json.loads(HISTORY.read_text()).get("snapshots", []):
            if isinstance(snap, dict) and snap.get("week") is not None and isinstance(snap.get("players"), dict):
                recorded[int(snap["week"])] = snap

    market, details = {}, {}
    weekly = {}  # week -> {name: multiplier}
    for p in players:
        e = p["espn"]
        status = e["status"] if e else "Not on an NFL roster"
        inj_status = injuries.get(e["id"], "") if e else ""
        team = e["team"] if e else p["team"]
        trail = []
        cur_raw = price_through(p, latest, trail)
        prev_raw = price_through(p, latest - 1) if latest >= 1 else 1.0
        f, snote = status_factor(p)
        mult = round(max(LO, min(HI, cur_raw * f)), 2)
        before = round(max(LO, min(HI, prev_raw * f)), 2)
        saved = last_players.get(p["name"])
        if isinstance(saved, list) and len(saved) == 2:
            if last_week == latest - 1:
                before = saved[0]
            elif last_week == latest:
                before = saved[1]
        else:
            prior = recorded.get(latest - 1, {}).get("players", {})
            if p["name"] in prior:
                before = prior[p["name"]]
        for w in range(max(1, latest - 7), latest + 1):
            historical = recorded.get(w, {}).get("players", {}) if w < latest else {}
            if w < latest and w == last_week and isinstance(saved, list) and len(saved) == 2:
                weekly.setdefault(w, {})[p["name"]] = saved[0]
            elif p["name"] in historical:
                weekly.setdefault(w, {})[p["name"]] = historical[p["name"]]
            elif w == latest:
                weekly.setdefault(w, {})[p["name"]] = mult
            else:
                weekly.setdefault(w, {})[p["name"]] = round(max(LO, min(HI, price_through(p, w) * f)), 2)
        note = ("unsigned or retired: set to 0.70" if not e else "") + snote
        market[p["name"]] = [mult, before]
        st = stats_through(p, latest) if e else None
        details[p["name"]] = {
            "team": team, "pos": p["pos"], "group": p["group"], "espnId": e["id"] if e else None,
            "rosterStatus": status, "injury": inj_status or None, "gp": p["gp"], "ppg": p["ppg"],
            "season": round(st["season"], 2) if st else None, "recent4": round(st["recent"], 2) if st else None,
            "groupMedian": med.get(p["group"]), "multiplier": mult, "previous": before,
            "changePct": round((mult / before - 1) * 100, 1) if before > 0 else 0,
            "trail": trail, "note": note.strip("; "),
            "games": [{"week": w, "pts": round(v, 2)} for w, v in (st["games"] if st else [])],
        }

    # 2.60.00b: download real ESPN headshots locally for ALL matched current players in the game.
    # A player only gets an id in market.json's ids map when a valid PNG (>500 bytes) exists, so missing photos fall back to initials.
    HEADSHOTS.mkdir(exist_ok=True)
    espn_of = {p["name"]: p["espn"]["id"] for p in players if p.get("espn")}

    def fetch_headshot(name):
        eid = espn_of.get(name)
        if not eid:
            return name, None
        dest = HEADSHOTS / f"{eid}.png"
        if dest.exists() and dest.stat().st_size > 500 and dest.read_bytes()[:4] == b"\x89PNG":
            return name, eid
        url = f"https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/{eid}.png&w=160&h=116"
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
                    raw = r.read()
                if raw.startswith(b"\x89PNG") and len(raw) > 500:
                    dest.write_bytes(raw)
                    return name, eid
                return name, None
            except Exception:
                time.sleep(1 + attempt)
        return name, None

    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        got = dict(ex.map(fetch_headshot, sorted(espn_of)))
    ids = {n: eid for n, eid in got.items() if eid and (HEADSHOTS / f"{eid}.png").exists() and (HEADSHOTS / f"{eid}.png").stat().st_size > 500}
    missing = sorted(n for n in espn_of if n not in ids)
    print(f"headshots ready: {len(ids)}/{len(players)} current players have real ESPN photos; no valid ESPN photo: {missing}")

    as_of = datetime.date.today().isoformat()
    source = f"ESPN 2026 regular-season game logs, rosters, schedules and injury report through week {latest}"
    payload = {"asOf": as_of, "week": latest, "source": source, "players": market, "ids": ids}
    OUT.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False) + "\n")

    # Price history for the card trend chart and the Market tab.
    # Keep previously recorded prices for the last 8 completed weeks; backfill only missing player/week values.
    def week_end_date(w):
        ds = [g["date"] for tg in team_games.values() for ww, g in tg.items() if ww == w and g.get("date")]
        return max(ds) if ds else as_of
    snaps = []
    if HISTORY.exists():
        try:
            snaps = [s for s in json.loads(HISTORY.read_text()).get("snapshots", []) if isinstance(s, dict) and isinstance(s.get("asOf"), str)]
        except Exception:
            snaps = []
    weekly_snaps = []
    for w in sorted(weekly):
        old_snap = recorded.get(w) if w < latest else None
        if old_snap and old_snap.get("model") == "2.60.00":
            d = old_snap["asOf"]
            if w == last_week:
                d = last_market.get("asOf") or d
            players_snapshot = dict(old_snap["players"])
            players_snapshot.update(weekly[w])
        else:
            d = as_of if w == latest else week_end_date(w)
            if old_snap is None and w == last_week and w < latest:
                d = last_market.get("asOf") or d
            players_snapshot = weekly[w]
        weekly_snaps.append({"asOf": d, "week": w, "model": "2.60.00", "players": players_snapshot})
    first_weekly = weekly_snaps[0]["asOf"] if weekly_snaps else as_of
    kept = [s for s in snaps if s.get("model") != "2.60.00" and s["asOf"] < first_weekly and s.get("week") not in weekly]
    snaps = sorted(kept + weekly_snaps, key=lambda s: (s["asOf"], s.get("week") or 0))
    HISTORY.write_text(json.dumps({"snapshots": snaps}, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"market history: {len(snaps)} snapshots ({snaps[0]['asOf']} to {snaps[-1]['asOf']}); weekly model weeks {sorted(weekly)}")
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
