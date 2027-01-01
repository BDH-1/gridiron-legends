#!/usr/bin/env python3
"""Update potw.json from real ESPN box scores for one finished NFL week.

Usage (from the repo root):
  python3 scripts/update-potw.py                 Latest fully completed week, writes potw.json
  python3 scripts/update-potw.py --dry-run       Show the picks without writing anything
  python3 scripts/update-potw.py --week 16       A specific regular-season week (latest season by default)
  python3 scripts/update-potw.py --season 2026 --week 16 --dry-run
  python3 scripts/update-potw.py --season 2026 --playoffs --week 1

Weekly routine, after Monday night football:
  cd /workspace/gl-web && git pull --ff-only origin main && python3 scripts/update-potw.py && git add potw.json && { git diff --cached --quiet -- potw.json || { git commit -m "Weekly POTW update" -- potw.json && git push origin main; }; }

No app rebuild or release is needed: the app fetches potw.json when opened.

Selection:
  * Current game roster players only (no Legends or removed players).
  * Same number of players and the same position counts as the original POTW lineup.
  * Three chase picks are the best performances among players who are not already chase cards
    in another pack. Every previously used POTW chase id stays in pastChase.
  * Offensive and defensive scoring matches scripts/update-market.py.
The script stops without changing potw.json if any game that week is unfinished, ESPN data is
incomplete, or there are not enough real performances to fill the lineup.
"""
import argparse
import concurrent.futures
import datetime
import importlib.util
import json
import math
import os
import re
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src" / "game.tsx"
OUT = ROOT / "potw.json"
BASE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl"

spec = importlib.util.spec_from_file_location("update_market", ROOT / "scripts" / "update-market.py")
market = importlib.util.module_from_spec(spec)
spec.loader.exec_module(market)

# Fixed reference lineup from version 2.81.00: 20 players.
def roster():
    t = GAME.read_text()
    teams = [row.split(",")[0] for row in re.search(r'const TEAMS: Team\[\] = "([^"]+)"', t).group(1).split(";")]
    start = t.index("const ROSTER:")
    block = t[start:t.index("};", start)]
    out = []
    for pack in ("rookie", "stars", "legends"):
        m = re.search(pack + r':\s*"([^"]*)"', block)
        if not m:
            raise RuntimeError(f"Could not read {pack} roster")
        for idx, row in enumerate(m.group(1).split(";")):
            name, pos, _num, _tier, ab, cur, idn = (row.split(",") + [""] * 7)[:7]
            home = ab or (teams[idx // 2] if idx < 64 else teams[idx - 64])
            out.append({"id": home + "-" + (idn or name), "name": name, "pos": pos,
                        "team": cur or home, "pack": pack})
    return out, t


def position_counts():
    # Same position spread as version 2.81.00: 20 players.
    return Counter({"QB": 8, "RB": 5, "WR": 2, "TE": 1, "LB": 2, "CB": 1, "DT": 1})


def blocked_chases(t, players):
    names = set()
    for const in ("CHASE_NAMES", "LEGACY_CHASE_NAMES", "RB_CHASE_NAMES", "LEGACY_RB_CHASE_NAMES"):
        m = re.search(r"const " + const + r"\b.*?=\s*(.*);\s*$", t, re.M)
        if not m:
            raise RuntimeError(f"Could not read {const}")
        for arr in re.findall(r"\[(.*?)\]", m.group(1)):
            names.update(json.loads("[" + arr + "]"))
    return {p["id"] for p in players if p["name"] in names}


_cache = {}
def scoreboard(season=None, season_type=None, week=None):
    key = (season, season_type, week)
    if key not in _cache:
        q = "" if season is None else f"?dates={season}&seasontype={season_type}&week={week}"
        d = market.get(BASE + "/scoreboard" + q)
        if season is not None:
            got_season = (d.get("season") or {}).get("year")
            got_week = (d.get("week") or {}).get("number")
            if got_season is not None and int(got_season) != season:
                raise RuntimeError(f"ESPN returned season {got_season} instead of {season}")
            if got_week is not None and d.get("events") and int(got_week) != week:
                raise RuntimeError(f"ESPN returned week {got_week} instead of week {week}")
        _cache[key] = d
    return _cache[key]


def events_of(d):
    # The Pro Bowl is an exhibition and does not count as an NFL playoff week.
    return [e for e in d.get("events", []) if {c.get("team", {}).get("abbreviation") for c in
            ((e.get("competitions") or [{}])[0].get("competitors") or [])} != {"AFC", "NFC"}]


def status(e):
    return ((e.get("status") or {}).get("type") or
            (((e.get("competitions") or [{}])[0].get("status") or {}).get("type") or {}))


def canceled(e):
    return status(e).get("name") in ("STATUS_CANCELED", "STATUS_CANCELLED")


def finished(events):
    return any(status(e).get("completed") for e in events) and all(
        status(e).get("completed") or canceled(e) for e in events)


def current_period():
    d = scoreboard()
    season = int(d["season"]["year"])
    typ = int(d["season"]["type"])
    week = int((d.get("week") or {}).get("number") or 1)
    if typ == 1:
        return season - 1, 3, 5
    if typ >= 4:
        return season, 3, 5
    if typ not in (2, 3):
        raise RuntimeError(f"Unexpected ESPN season type {typ}")
    return season, typ, week


def previous(period):
    season, typ, week = period
    if week > 1:
        return season, typ, week - 1
    if typ == 3:
        return season, 2, 18
    return season - 1, 3, 5


def latest_completed():
    period = current_period()
    for _ in range(30):
        ev = events_of(scoreboard(*period))
        if finished(ev):
            return period
        period = previous(period)
    raise RuntimeError("ESPN did not return a completed NFL week")


REQUIRED = {
    "passing": ["passingYards", "passingTouchdowns", "interceptions"],
    "rushing": ["rushingYards", "rushingTouchdowns"],
    "receiving": ["receptions", "receivingYards", "receivingTouchdowns"],
    "fumbles": ["fumblesLost", "fumblesRecovered"],
    "defensive": ["totalTackles", "sacks", "tacklesForLoss", "passesDefended", "defensiveTouchdowns"],
    "interceptions": ["interceptions", "interceptionTouchdowns"],
    "kickReturns": ["kickReturnTouchdowns"],
    "puntReturns": ["puntReturnTouchdowns"],
}


def collect(events):
    played = [e for e in events if not canceled(e)]

    def one(e):
        return e, market.get(BASE + "/summary?event=" + str(e["id"]))

    athletes = {}
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        for e, summary in ex.map(one, played):
            teams = (summary.get("boxscore") or {}).get("players") or []
            if len(teams) != 2 or any(not team.get("statistics") for team in teams):
                raise RuntimeError(f"ESPN box score is incomplete for {e.get('name', e['id'])}")
            for team in teams:
                abbr = (team.get("team") or {}).get("abbreviation", "")
                abbr = market.ESPN_TO_GAME.get(abbr, abbr)
                categories = {s.get("name") for s in team["statistics"]}
                if not {"passing", "rushing", "receiving", "defensive"}.issubset(categories):
                    raise RuntimeError(f"ESPN box score is missing stat categories for {e.get('name')} ({abbr})")
                for cat in team["statistics"]:
                    name = cat.get("name")
                    if name not in REQUIRED:
                        continue
                    keys = cat.get("keys") or []
                    for k in REQUIRED[name]:
                        if k not in keys:
                            raise RuntimeError(f"ESPN box score is missing {name}.{k} for {e.get('name')}")
                    for a in cat.get("athletes") or []:
                        ath = a.get("athlete") or {}
                        if not ath.get("id") or not ath.get("displayName"):
                            raise RuntimeError(f"ESPN box score has an unidentified player for {e.get('name')}")
                        aid = str(ath["id"])
                        rec = athletes.setdefault(aid, {"id": aid, "name": ath["displayName"], "team": abbr,
                                                        "stats": defaultdict(dict), "invalid": False})
                        vals = a.get("stats") or []
                        for k in REQUIRED[name]:
                            try:
                                v = float(str(vals[keys.index(k)]).replace(",", ""))
                                if not math.isfinite(v):
                                    raise ValueError()
                            except (ValueError, IndexError):
                                rec["invalid"] = True
                                continue
                            rec["stats"][name][k] = rec["stats"][name].get(k, 0) + v
    return athletes


def performance(p, rec):
    s = rec["stats"]
    def g(cat, key):
        return s.get(cat, {}).get(key, 0)
    group = market.group_of(p["pos"])
    pass_y, rush_y, rec_y = g("passing", "passingYards"), g("rushing", "rushingYards"), g("receiving", "receivingYards")
    pass_td, rush_td, rec_td = g("passing", "passingTouchdowns"), g("rushing", "rushingTouchdowns"), g("receiving", "receivingTouchdowns")
    tackles, sacks = g("defensive", "totalTackles"), g("defensive", "sacks")
    ints = g("interceptions", "interceptions")
    def_td = g("defensive", "defensiveTouchdowns") + g("interceptions", "interceptionTouchdowns")

    if group in ("QB", "RB", "WR", "TE"):
        row = {"passingYards": pass_y, "passingTouchdowns": pass_td, "rushingYards": rush_y,
               "rushingTouchdowns": rush_td, "receptions": g("receiving", "receptions"),
               "receivingYards": rec_y, "receivingTouchdowns": rec_td,
               "fumblesLost": g("fumbles", "fumblesLost"), "interceptions": g("passing", "interceptions")}
    else:
        row = {"totalTackles": tackles, "sacks": sacks, "stuffs": g("defensive", "tacklesForLoss"),
               "interceptions": ints, "interceptionTouchdowns": def_td,
               "passesDefended": g("defensive", "passesDefended"),
               "fumblesRecovered": g("fumbles", "fumblesRecovered")}
    score = market.points(group, row)

    fmt = lambda v: f"{int(v):,}" if float(v).is_integer() else f"{v:g}"
    def plural(v, word):
        return f"{fmt(v)} {word}" + ("" if v == 1 else "s")

    parts = []
    if group in ("QB", "RB", "WR", "TE"):
        td = pass_td + rush_td + rec_td
        if td:
            parts.append(f"{fmt(td)} TD")
        if group == "QB":
            if "passing" in s:
                parts.append(f"{fmt(pass_y)} pass yds")
            if rush_y:
                parts.append(f"{fmt(rush_y)} rush yds")
            if g("passing", "interceptions"):
                parts.append(f"{fmt(g('passing', 'interceptions'))} INT")
        else:
            if "rushing" in s and (rush_y or rush_td):
                parts.append(f"{fmt(rush_y)} rush yds")
            if "receiving" in s and (rec_y or rec_td or g("receiving", "receptions")):
                if group in ("WR", "TE"):
                    parts.append(plural(g("receiving", "receptions"), "rec"))
                parts.append(f"{fmt(rec_y)} rec yds")
    else:
        if def_td:
            parts.append(f"{fmt(def_td)} TD")
        if sacks:
            parts.append(plural(sacks, "sack"))
        if ints:
            parts.append(f"{fmt(ints)} INT")
        if "defensive" in s:
            parts.append(plural(tackles, "tackle"))
        if g("defensive", "passesDefended"):
            parts.append(f"{fmt(g('defensive', 'passesDefended'))} PD")
    return score, ", ".join(parts)


def select(players, blocked, athletes, ids):
    by_name = defaultdict(list)
    for a in athletes.values():
        by_name[market.norm(a["name"])].append(a)
    candidates = []
    for p in players:
        if p["pack"] == "legends" or p["pos"] == "OT":
            continue
        eid = ids.get(p["name"])
        if eid:
            rec = athletes.get(str(eid))
        else:
            hits = []
            for k in [market.norm(p["name"])] + market.ALIASES.get(market.norm(p["name"]), []):
                hits.extend(by_name.get(k, []))
            if len(hits) > 1:
                hits = [h for h in hits if h["team"] == p["team"]]
            rec = hits[0] if len(hits) == 1 else None
        if not rec:
            continue
        if rec["invalid"]:
            print(f"Skipping {p['name']}: ESPN stats are incomplete", file=sys.stderr)
            continue
        score, reason = performance(p, rec)
        if score > 0 and reason:
            candidates.append({**p, "score": score, "reason": reason, "espn": rec["id"]})

    # Two roster entries must never use the same ESPN performance.
    unique = {}
    for c in candidates:
        if c["espn"] in unique:
            raise RuntimeError(f"Multiple roster players matched ESPN athlete {c['espn']}")
        unique[c["espn"]] = c
    candidates.sort(key=lambda c: (-c["score"], c["name"]))

    picked = []
    for pos, count in position_counts().items():
        pool = [c for c in candidates if c["pos"] == pos]
        if len(pool) < count:
            raise RuntimeError(f"Only {len(pool)} {pos} players have usable ESPN stats; need {count}")
        picked.extend(pool[:count])
    order = {pos: i for i, pos in enumerate(["QB", "RB", "WR", "TE", "LB", "CB", "DT"])}
    picked.sort(key=lambda c: (order[c["pos"]], -c["score"], c["name"]))

    eligible = [c for c in candidates if c["id"] not in blocked]
    if len(eligible) < 3:
        raise RuntimeError("Not enough eligible players for three POTW chase cards")
    return picked, eligible[:3]


def order_key(season, typ, week):
    return int(season), int(typ), int(week)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--week", type=int, help="finished NFL week; omit to use the latest completed week")
    ap.add_argument("--season", type=int, help="NFL season starting year, e.g. 2026 for 2026-27")
    ap.add_argument("--playoffs", action="store_true", help="treat --week as a postseason week")
    ap.add_argument("--dry-run", action="store_true", help="print the proposed potw.json without writing files")
    args = ap.parse_args()
    if args.week is None and (args.playoffs or args.season is not None):
        ap.error("--season and --playoffs require --week")

    if args.week is None:
        period = latest_completed()
    else:
        typ = 3 if args.playoffs else 2
        if not 1 <= args.week <= (5 if args.playoffs else 18):
            ap.error("invalid week")
        period = (args.season or current_period()[0], typ, args.week)
    season, typ, week = period
    events = events_of(scoreboard(*period))
    label = f"{season} " + (f"Playoff Week {week}" if typ == 3 else f"Week {week}")
    if not finished(events):
        pending = [e.get("name", e.get("id")) for e in events if not (status(e).get("completed") or canceled(e))]
        raise RuntimeError(f"{label} is not finished" + (f"; unfinished games: {', '.join(pending)}" if pending else "; no completed games found"))

    old = json.loads(OUT.read_text())
    players, t = roster()
    ids = json.loads((ROOT / "market.json").read_text()).get("ids", {})
    athletes = collect(events)
    picked, chase = select(players, blocked_chases(t, players), athletes, ids)

    by_id = {p["id"]: p for p in players}
    by_name = {p["name"]: p for p in players}
    def canonical(x):
        p = by_id.get(x) or by_name.get(x)
        return p["id"] if p else x

    past = []
    for x in list(old.get("pastChase", [])) + list(old.get("chase", [])) + [c["id"] for c in chase]:
        x = canonical(x)
        if x not in past:
            past.append(x)

    m = json.loads((ROOT / "market.json").read_text()).get("players", {})
    anchors = dict(old.get("chaseAnchors") or {})
    for c in chase:
        if c["id"] not in anchors:
            v = m.get(c["name"], [1])[0]
            anchors[c["id"]] = v if isinstance(v, (int, float)) and v > 0 else 1

    reasons = {c["id"]: c["reason"] for c in picked + chase}
    data = {
        "week": label,
        "season": season,
        "seasonType": typ,
        "nflWeek": week,
        "asOf": datetime.datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat(),
        "source": "ESPN game box scores",
        "players": [c["id"] for c in picked],
        "chase": [c["id"] for c in chase],
        "pastChase": past,
        "reasons": reasons,
        "chaseAnchors": anchors,
    }

    print(f"{label}: {len(picked)} Players of the Week from {len(events)} ESPN games", file=sys.stderr)
    for c in picked:
        print(f"  {c['pos']:2} {c['name']} ({c['team']}): {c['reason']} [{c['score']:.1f}]", file=sys.stderr)
    print("POTW chase:", file=sys.stderr)
    for c in chase:
        print(f"  {c['pos']:2} {c['name']} ({c['team']}): {c['reason']} [{c['score']:.1f}]", file=sys.stderr)

    newer = False
    if all(k in old for k in ("season", "seasonType", "nflWeek")):
        prev = order_key(old["season"], old["seasonType"], old["nflWeek"])
        newer = order_key(*period) < prev or (old.get("retainedLineup") and order_key(*period) <= prev)

    if args.dry_run:
        print(json.dumps(data, indent=2, ensure_ascii=False))
        if newer:
            print("Dry run: a real run would keep potw.json unchanged because this lineup must be retained or is newer.", file=sys.stderr)
        return
    if newer:
        print(f"Kept existing potw.json: {label} is not later than the lineup currently in use.", file=sys.stderr)
        return

    # Rerunning the same week on another day with identical results should not create a new commit.
    comparable = lambda d: {k: v for k, v in d.items() if k != "asOf"}
    if comparable(old) == comparable(data):
        print("potw.json is already up to date.", file=sys.stderr)
        return

    fd, tmp = tempfile.mkstemp(prefix=".potw-", suffix=".json", dir=str(ROOT))
    try:
        with os.fdopen(fd, "w") as f:
            f.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        os.chmod(tmp, 0o644)
        os.replace(tmp, OUT)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    print(f"Wrote {OUT.name}. Publish potw.json to main; no app rebuild is needed.", file=sys.stderr)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"POTW update failed: {exc}", file=sys.stderr)
        sys.exit(1)
