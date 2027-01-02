import { BackToTop, Button, Floating, Callout, Divider, Metrics, Page, Section, Select, Table, Text, Toggle, Input, useCallback, useEffect, useMemo, useRef, useState, useGrokTheme } from "grok/canvas";
import type { CSSProperties, ReactNode } from "grok/canvas";

type HomeId = "rookie" | "stars" | "legends";
type SeasonId = "superbowl" | "rookies" | "halloween" | "thanksgiving" | "christmas";
type PackId = HomeId | "standard" | "potw" | "boom" | "season" | "free" | "rb1" | "rb2" | "rb3";
type RarityId = "base" | "silver" | "kings" | "walls" | "phenom" | "gold" | "potw" | "auto" | "super" | "holo" | "mosaic" | "patch" | "black" | "downtown" | "rauto" | "techno";
type TechnoStyle = 0 | 1 | 2;
const validTechnoStyle = (v: unknown): v is TechnoStyle => v === 0 || v === 1 || v === 2;
type Stage = "idle" | "tearing" | "reveal" | "multi";
interface Rarity { id: RarityId; name: string; short: string; tenths: Record<PackId, number>; rank: number; frame: string; ink: string; glow: string; bg: string }
interface Team { abbr: string; name: string; primary: string; secondary: string }
interface Player { id: string; name: string; team: Team; pos: string; num: number; tier: number; packId: HomeId | "season"; season?: SeasonId; draft?: string }
interface Card { uid: string; playerId: string; rarity: RarityId; packId: PackId; seq: number; via?: PackId; dyn?: number; sn?: number; ts?: TechnoStyle; pc?: 0 | 1; pa?: number }
interface RCard extends Card { flipped: boolean }
interface Pack { id: PackId; name: string; hint: string; blurb: string; bg: string; trim: string; thumb: string; price: number }
// Legacy player shares from 2.60.00–2.61.00, read only to refund them in 2.62.00. Keyed by player name.
type Portfolio = Record<string, { shares: number; cost: number }>;
interface Meta { daily: string; dailyN: number; sets: string[]; ach: string[]; seasonDay: string; seasonN: number; dealDay: string; dealN: number }
interface BestPull { name: string; value: number; packId: PackId; date: string; rarity: RarityId; playerId: string }
interface Boosts { luckPacks: number; chasePacks: number; coinSells: number; freeSkips: number; seasonBonus: number; seasonBonusDay: string }
type ShopId = "luck" | "chase" | "coin" | "skip" | "season";
interface DailyState { day: string; packs: number; soldUp: number; sells: number; rares: number; trades: number; upgrades: number; claimed: string[] }
const defaultDailyState = (day = ""): DailyState => ({ day, packs: 0, soldUp: 0, sells: 0, rares: 0, trades: 0, upgrades: 0, claimed: [] });
interface LifeStats { shopBuys: number; shopSpent: number; shopBought: Record<ShopId, number>; boostUsed: Record<ShopId, number>; multi20: number; soldUp: number; trades: number; upgrades: number; dc: DailyState }
const SHOP_IDS: ShopId[] = ["luck", "chase", "coin", "skip", "season"];
const zeroShopN = (): Record<ShopId, number> => ({ luck: 0, chase: 0, coin: 0, skip: 0, season: 0 });
const defaultLifeStats = (): LifeStats => ({ shopBuys: 0, shopSpent: 0, shopBought: zeroShopN(), boostUsed: zeroShopN(), multi20: 0, soldUp: 0, trades: 0, upgrades: 0, dc: defaultDailyState() });
const usedBoostsOf = (s: LifeStats): number => SHOP_IDS.reduce((n, id) => n + (s.boostUsed[id] ?? 0), 0);
const dailyOf = (s: LifeStats, day = localDay()): DailyState => (s.dc && s.dc.day === day ? s.dc : defaultDailyState(day));
function bumpDaily(s: LifeStats, add: Partial<Record<"packs" | "soldUp" | "sells" | "rares" | "trades" | "upgrades", number>>, day = localDay()): LifeStats {
  const cur = dailyOf(s, day);
  const next: DailyState = {
    ...cur,
    packs: cur.packs + (add.packs ?? 0),
    soldUp: cur.soldUp + (add.soldUp ?? 0),
    sells: cur.sells + (add.sells ?? 0),
    rares: cur.rares + (add.rares ?? 0),
    trades: cur.trades + (add.trades ?? 0),
    upgrades: cur.upgrades + (add.upgrades ?? 0),
  };
  return { ...s, trades: s.trades + (add.trades ?? 0), upgrades: s.upgrades + (add.upgrades ?? 0), dc: next };
}
function addBoostUses(s: LifeStats, id: ShopId, n: number): LifeStats {
  if (n <= 0) return s;
  return { ...s, boostUsed: { ...s.boostUsed, [id]: (s.boostUsed[id] ?? 0) + n } };
}

interface Save { v: 2; collection: Card[]; openedCounts: Record<PackId, number>; soundOn: boolean; cardSeq: number; readyPack: { packId: PackId } | null; balance: number; pulls: Record<string, number>; supers: string[]; locked: boolean; meta: Meta; rebirth: number; bestPull: BestPull | null; bestCollection: number; boosts: Boosts; stats: LifeStats; portfolio?: Portfolio; stockRefund?: number }

const SET = "Gridiron Legends";
const VERSION = "2.88.00"; // visible version label
const YEAR = "2027";
const HOME: HomeId[] = ["rookie", "stars", "legends"];
const SEASON_IDS: SeasonId[] = ["superbowl", "rookies", "halloween", "thanksgiving", "christmas"];
const seasonOf = (d: Date = new Date()): SeasonId => {
  const m = d.getMonth();
  if (m >= 1 && m <= 7) return "superbowl";
  if (m === 8) return "rookies";
  if (m === 9) return "halloween";
  if (m === 10) return "thanksgiving";
  return "christmas";
};
const nextSeasonChange = (d: Date = new Date()): { id: SeasonId; at: Date } => {
  const y = d.getFullYear(), m = d.getMonth(), cur = seasonOf(d);
  if (cur === "superbowl") return { id: "rookies", at: new Date(y, 8, 1) };
  if (cur === "rookies") return { id: "halloween", at: new Date(y, 9, 1) };
  if (cur === "halloween") return { id: "thanksgiving", at: new Date(y, 10, 1) };
  if (cur === "thanksgiving") return { id: "christmas", at: new Date(y, 11, 1) };
  return { id: "superbowl", at: new Date(m === 0 ? y : y + 1, 1, 1) };
};
const formatLongDate = (d: Date): string => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
interface SeasonTheme { id: SeasonId; name: string; range: string; hint: string; blurb: string; bg: string; trim: string; skin: { a: string; b: string; ink: string; edge: string } }
const SEASON_THEME: Record<SeasonId, SeasonTheme> = {
  superbowl: { id: "superbowl", name: "Super Bowl", range: "February–August", hint: "Super Bowl", blurb: "Stars from recent Super Bowls, plus 3 exclusive chase 1/1s.", bg: "linear-gradient(165deg, #0b1a33 0%, #c9a227 42%, #f5e2a3 58%, #7a5b12 100%)", trim: "#fff3c0", skin: { a: "#d4b14a", b: "#14244a", ink: "#ffffff", edge: "#fff0b0" } },
  rookies: { id: "rookies", name: "Rookies", range: "September", hint: "Rookies", blurb: "Standout current and recent rookies, plus 3 exclusive September chase 1/1s.", bg: "linear-gradient(165deg, #05261a 0%, #1aa35a 45%, #0a4a2c 100%)", trim: "#c8ffd9", skin: { a: "#1dbf6a", b: "#06351f", ink: "#ffffff", edge: "#b9ffd4" } },
  halloween: { id: "halloween", name: "Halloween", range: "October", hint: "Halloween", blurb: "Scary Terry, pass-rush monsters, and 3 exclusive Halloween chase 1/1s.", bg: "linear-gradient(165deg, #14080e 0%, #ef7a16 42%, #5b1480 100%)", trim: "#ffc07a", skin: { a: "#ff7a18", b: "#1a0a16", ink: "#ffffff", edge: "#ffc07a" } },
  thanksgiving: { id: "thanksgiving", name: "Thanksgiving", range: "November", hint: "Thanksgiving", blurb: "Cowboys and Lions Thanksgiving stars, plus 3 exclusive chase 1/1s.", bg: "linear-gradient(165deg, #2a1408 0%, #c45c12 40%, #7a2e0a 100%)", trim: "#ffd7a0", skin: { a: "#e07020", b: "#3a1608", ink: "#ffffff", edge: "#ffd7a0" } },
  christmas: { id: "christmas", name: "Christmas", range: "December–January", hint: "Christmas", blurb: "Christmas Day and weekend stars, plus 3 exclusive holiday chase 1/1s.", bg: "linear-gradient(165deg, #0a2a18 0%, #1f8a4a 38%, #b81c2c 72%, #7a1218 100%)", trim: "#ffe08a", skin: { a: "#1e9a4e", b: "#7a1020", ink: "#ffffff", edge: "#ffe08a" } },
};
const SEASON_PRICE = 80;
const makeSeasonPack = (d: Date = new Date()): Pack => {
  const t = SEASON_THEME[seasonOf(d)];
  return { id: "season", name: "Season Pack", hint: t.hint, blurb: t.blurb, bg: t.bg, trim: t.trim, thumb: "S", price: SEASON_PRICE };
};

const SOURCE_PIDS: PackId[] = ["standard", "rookie", "stars", "legends", "season", "potw", "boom"];
const RB_PIDS: PackId[] = ["rb1", "rb2", "rb3"];
const PIDS: PackId[] = SOURCE_PIDS.concat(["free"], RB_PIDS);
const RAINBOW = "linear-gradient(120deg, #ff4d6d, #ffb000, #3dff8a, #3dc6ff, #c44dff, #ff4d6d)";

// Boom or Bust pack odds in tenths of a percent: Base is the bust, Auto and 1/1 are the booms, plus the usual 0.4 percent POTW. Nothing else drops.
const BOOM_TENTHS: Partial<Record<RarityId, number>> = {base: 705, auto: 110, potw: 4, phenom: 0.1, super: 66, holo: 58, mosaic: 36, patch: 12, black: 6.5, downtown: 2.4, rauto: 0};
// Free Pack odds in tenths of a percent: mostly Base and Silver, with small shots at inserts, Gold, POTW, Auto and 1/1. Rookie Phenoms are a 0.01% sliver here; they are mainly in Rising Stars.
const FREE_TENTHS: Record<RarityId, number> = {base: 621.2, silver: 225, kings: 10, walls: 10, phenom: 0.1, gold: 63, potw: 10, auto: 13, super: 0.6, holo: 30, mosaic: 14, patch: 2, black: 0.8, downtown: 0.3, rauto: 0, techno: 0 };
// Season pack: Base is 34%. Other tiers are the previous Stars-identical table scaled so everything still sums to 100. The 3 seasonal chase 1/1s stay a CHASE_SHARE of the 1/1 slot. Rookie Phenoms are 0.01%.
const SEASON_TENTHS: Record<RarityId, number> = {base: 269.7, silver: 284, kings: 14, walls: 14, phenom: 0.1, gold: 191, potw: 5, auto: 82, super: 31, holo: 56, mosaic: 34, patch: 11, black: 6, downtown: 2.2, rauto: 0, techno: 0 };
// Exclusive Rebirth-tier packs (tenths of a percent, sum to 1000). Rookie Phenoms stay a 0.01% sliver.
const RB1_TENTHS: Record<RarityId, number> = {base: 449.5, silver: 260.9, kings: 15, walls: 15, phenom: 0.1, gold: 91, potw: 4, auto: 24, super: 20, holo: 60, mosaic: 38, patch: 13, black: 7, downtown: 2.6, rauto: 0, techno: 0 };
const RB2_TENTHS: Record<RarityId, number> = {base: 353.8, silver: 278.9, kings: 18, walls: 18, phenom: 0.1, gold: 104, potw: 4, auto: 48, super: 36, holo: 68, mosaic: 42, patch: 16, black: 9, downtown: 3.2, rauto: 0, techno: 0 };
const RB3_TENTHS: Record<RarityId, number> = {base: 213.4, silver: 210.9, kings: 30, walls: 30, phenom: 0.1, gold: 165, potw: 4, auto: 120, super: 80, holo: 72, mosaic: 46, patch: 19, black: 11, downtown: 3.6, rauto: 0, techno: 0 };
// Boom or Bust value floors: the cheapest Auto, 1/1 and POTW in this pack.
const BOOM_FLOOR = { potw: 100, auto: 300, super: 540 };
const VARIANT_RANK: Partial<Record<RarityId, number>> = { base: 1, silver: 2, holo: 3, kings: 4, walls: 5, phenom: 6, gold: 7, mosaic: 8, potw: 9, auto: 10, rauto: 11, patch: 12, downtown: 13, techno: 13.5, black: 14, super: 15 };
const RARITIES: Rarity[] = ([
  ["base", "Base", "Base", 458.8, 442.7, 249.1, 647.4, 0, "#c8c2b4", "#2a2a28", "transparent", "linear-gradient(180deg, #fbf8f1, #e7e1d4)"],
  ["silver", "Silver Parallel", "Silver", 210, 196, 345, 130, 674.1, "#b8c0c8", "#1c242c", "rgba(192,206,220,0.85)", "linear-gradient(180deg, #f4f7fb, #d5dce6)"],
  ["holo", "Holo/Prizm", "Holo", 52, 52, 82, 36, 42, "#7df9ff", "#06203a", "rgba(111,224,255,0.7)", "linear-gradient(115deg, #073b60, #30227d)"],
  ["kings", "Gridiron Kings", "Kings", 10, 40, 10, 10, 0, "#9a63ff", "#f3e9ff", "rgba(160,110,255,0.95)", "linear-gradient(180deg, #f1e6ff, #cdb0ff)"],
  ["walls", "Defensive Walls", "Walls", 10, 40, 10, 10, 0, "#27b6d6", "#06222b", "rgba(40,190,225,0.9)", "linear-gradient(180deg, #e2f9ff, #a9e4f2)"],
  ["phenom", "Rookie Phenoms", "Phenom", 30, 0.1, 0.1, 0.1, 0.1, "#ff7a2f", "#2e1204", "rgba(255,80,30,1)", "linear-gradient(180deg, #fff4d6, #ff7a2f 40%, #ff3b6e)"],
  ["gold", "Gold", "Gold", 122, 122, 118, 127, 0, "#e0b23a", "#3a2a08", "rgba(240,196,64,0.95)", "linear-gradient(180deg, #fff6d0, #f0d37a)"],
  ["mosaic", "Mosaic", "Mosaic", 30, 30, 54, 18, 22, "#e83e8c", "#ffffff", "rgba(232,62,140,0.65)", "linear-gradient(150deg, #3b2368, #102d4a)"],
  ["potw", "Player of the Week", "POTW", 4, 4, 4, 4, 250, "#1fd37a", "#04281a", "rgba(40,235,130,0.95)", "linear-gradient(180deg, #eafff3, #b6f2d0)"],
  ["auto", "Autograph", "Auto", 47, 47, 58, 12, 0, "#6ee0c4", "#083028", "rgba(80,230,190,0.95)", "linear-gradient(180deg, #f3fff9, #d9f3ea)"],
  ["rauto", "Rookie Auto", "Rookie Auto", 0, 0, 0, 0, 0, "#4aa3ff", "#ffffff", "rgba(64,160,255,0.7)", "linear-gradient(145deg, #1768c9, #08245f)"],
  ["patch", "Patch Auto", "Patch Auto", 7, 7, 25, 3, 5, "#e8c979", "#ffffff", "rgba(255,211,105,0.65)", "linear-gradient(145deg, #123f91, #061638)"],
  ["downtown", "Downtown", "Downtown", 1.2, 1.2, 4.8, 0.5, 0.8, "#ff8a45", "#ffffff", "rgba(255,112,77,0.65)", "linear-gradient(160deg, #381b60, #15102d)"],
  ["black", "Black Gold /10", "/10", 3, 3, 15, 1, 2, "#d9b45e", "#ffe7a8", "rgba(255,194,65,0.8)", "linear-gradient(180deg, #302919, #050505)"],
  ["techno", "Techno", "Techno", 0, 0, 0, 0, 0, "linear-gradient(135deg,#19f4ff 0%,#303849 22%,#0b1020 40%,#ff2bd6 62%,#b6ff3b 82%,#19f4ff 100%)", "#ffffff", "rgba(25,244,255,0.65)", "linear-gradient(160deg, #0c1932, #050917)"],
  ["super", "1/1 Superfractal", "1/1", 15, 15, 25, 1, 4, "#d46cff", "#fbeaff", "rgba(210,120,255,1)", "linear-gradient(135deg, #3b0a4a 0%, #1a1040 35%, #0d2a3a 70%, #3a0a2a 100%)"],
] as [RarityId, string, string, number, number, number, number, number, string, string, string, string][]).map(([id, name, short, r, s, l, t, w, frame, ink, glow, bg], i) => ({ id, name, short, tenths: { rookie: r, stars: s, legends: l, standard: t, potw: w, boom: BOOM_TENTHS[id] ?? 0, season: SEASON_TENTHS[id] ?? 0, free: FREE_TENTHS[id] ?? 0, rb1: RB1_TENTHS[id] ?? 0, rb2: RB2_TENTHS[id] ?? 0, rb3: RB3_TENTHS[id] ?? 0 }, rank: VARIANT_RANK[id] ?? i + 1, frame, ink, glow, bg }));
// Display / sort rank follows the 2.67.00 ladder: Base, Silver, Holo/Prizm, inserts, Gold, Mosaic, POTW, Autograph, Rookie Auto, Patch Auto, Downtown, Black Gold /10, 1/1.
const RB = Object.fromEntries(RARITIES.map((r) => [r.id, r])) as Record<RarityId, Rarity>;

const PACKS: Pack[] = [
  { id: "standard", name: "Standard Pack", hint: "All players", blurb: "The whole set at regular odds, with a tiny shot at POTW chase 1/1s.", bg: "repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, rgba(0,0,0,0.05) 1px 3px), linear-gradient(165deg, #1e2429 0%, #8e98a3 45%, #39414a 100%)", trim: "#e6ebf0", thumb: "1", price: 10 },
  { id: "rookie", name: "Rising Stars Pack", hint: "80+", blurb: "Young standouts from across the league, and the best shot at Rookie Phenoms.", bg: "linear-gradient(165deg, #061a40 0%, #2f7bff 45%, #0a2c78 100%)", trim: "#cfe2ff", thumb: "9", price: 100 },
  { id: "stars", name: "Stars Pack", hint: "80+", blurb: "Today's established stars, with a much better shot at Gridiron Kings and Defensive Walls.", bg: "linear-gradient(165deg, #3a0612 0%, #e0314f 45%, #5a0a1f 100%)", trim: "#ffd0d8", thumb: "15", price: 100 },
  { id: "legends", name: "Legends Pack", hint: "88+", blurb: "Retired all-time greats, three from each team.", bg: "linear-gradient(165deg, #4a3408 0%, #f0c44a 40%, #8a5a10 100%)", trim: "#fff3c0", thumb: "88", price: 500 },
  makeSeasonPack(),
  { id: "potw", name: "Player of the Week Pack", hint: "10.29% POTW", blurb: "10.29% green POTW cards, Silver from the whole set, and a small shot at 3 ★ chase 1/1s.", bg: "repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 10px, rgba(0,0,0,0.05) 10px 20px), linear-gradient(165deg, #04301c 0%, #1fd37a 45%, #0a6b3c 100%)", trim: "#d6ffe9", thumb: "W", price: 50 },
  { id: "boom", name: "Boom or Bust Pack", hint: "Boom/Bust", blurb: "All-or-nothing: most pulls are a Bust. An Autograph or ★ Chase 1/1 is a Boom, and other inserts can also appear.", bg: "linear-gradient(115deg, #0c0c10 0%, #0c0c10 47%, #e0141e 47%, #8f0a12 100%)", trim: "#ffb3a0", thumb: "B", price: 100 },
  { id: "rb1", name: "Awakening Pack", hint: "Rebirth 1", blurb: "An exclusive Rebirth pack of today's elite players, unlocked after your first rebirth.", bg: "linear-gradient(165deg, #1a0833 0%, #8a3dff 45%, #3a0a6a 100%)", trim: "#e2c8ff", thumb: "R1", price: 125 },
  { id: "rb2", name: "Dynasty Pack", hint: "Rebirth 1+", blurb: "The one Rebirth pack. It gets better with every Rebirth: better odds, stronger players, and every Rebirth ★ chase.", bg: "linear-gradient(165deg, #2a0a10 0%, #c41a3a 40%, #7a1020 70%, #f0c44a 100%)", trim: "#ffd0a8", thumb: "R5", price: 200 },
  { id: "rb3", name: "Legacy Dynasty Pack", hint: "Rebirth 6", blurb: "The final Rebirth pack: the very best players in the set, with the strongest exclusive odds.", bg: "linear-gradient(165deg, #050510 0%, #2a1048 35%, #d4b14a 58%, #0a0a14 100%)", trim: "#ffe9a8", thumb: "R6", price: 400 },
];
const FREE_BLURB = "Any card from any pack except Boom or Bust, including inserts and ★ chases. Mostly Base and Silver, with a small shot at rare stuff.";
const FREE_PACK: Pack = { id: "free", name: "Free Pack", hint: "FREE", blurb: FREE_BLURB, bg: "linear-gradient(165deg, #05261a 0%, #1fd37a 45%, #0a4a2c 100%)", trim: "#d6ffe9", thumb: "F", price: 0 };
const MULTI_UNLOCK = 500;
const MULTI_MAX = 20;
const CHASE_BOOST_SHARE = 0.2;
const LUCK_ROLL = 0.75;
const COIN_BOOST_PCT = 0.25;
const COIN_BOOST_CAP = 100;
interface ShopItem { id: "luck" | "chase" | "coin" | "skip" | "season"; name: string; blurb: string; price: number; uses: number }
const SHOP: ShopItem[] = [
  { id: "skip", name: "Cooldown Skip", blurb: "Makes your next Free Pack ready immediately if the 5-minute cooldown is running.", price: 1000, uses: 1 },
  { id: "coin", name: "Coin Boost", blurb: "+25% sell value on non-chase cards for the next 20 sells (max +100 coins per card).", price: 1500, uses: 20 },
  { id: "season", name: "Extra Season Opens", blurb: "+3 Season pack opens today (you still pay the pack price). Extra opens reset at midnight.", price: 2000, uses: 3 },
  { id: "luck", name: "Luck Boost", blurb: "Better rarity odds for the next 8 packs.", price: 3500, uses: 8 },
  { id: "chase", name: "Chase Boost", blurb: "Raises the pack's chase 1/1 odds to 1⅔ times their normal chance for the next 8 packs.", price: 5000, uses: 8 },
];
const SHOP_CAP: Record<ShopItem["id"], number> = { luck: 24, chase: 24, coin: 40, skip: 3, season: 6 };
const defaultBoosts = (): Boosts => ({ luckPacks: 0, chasePacks: 0, coinSells: 0, freeSkips: 0, seasonBonus: 0, seasonBonusDay: "" });
function loadBoosts(raw: unknown): Boosts {
  const d = defaultBoosts();
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;
  const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { luckPacks: n(o.luckPacks), chasePacks: n(o.chasePacks), coinSells: n(o.coinSells), freeSkips: n(o.freeSkips), seasonBonus: n(o.seasonBonus), seasonBonusDay: typeof o.seasonBonusDay === "string" ? o.seasonBonusDay : "" };
}
let liveBoosts: Boosts = defaultBoosts();
const setLiveBoosts = (b: Boosts): void => { liveBoosts = b; };
const PB = Object.fromEntries(PACKS.concat([FREE_PACK]).map((p) => [p.id, p])) as Record<PackId, Pack>;
const packOf = (id: PackId): Pack => (id === "season" ? makeSeasonPack() : PB[id]);
const isRebirthPack = (id: PackId): boolean => id === "rb1" || id === "rb2" || id === "rb3";
// 2.59.00: one Rebirth pack in the Store, the Dynasty Pack (id rb2), unlocked at Rebirth 1. rb1/rb3 remain valid ids so old cards, counts and ready packs keep working.
const DYNASTY_ID: PackId = "rb2";
const INFER_UNLOCK_AT: Partial<Record<PackId, number>> = { rb1: 1, rb2: 5, rb3: 6 };
// Rebirth 0 keeps Free, Standard, Rising Stars and Stars. Everything else unlocks by rebirth level.
const UNLOCK_AT: Record<PackId, number> = { free: 0, standard: 0, rookie: 0, stars: 0, potw: 1, rb1: 1, season: 2, boom: 3, legends: 4, rb2: 1, rb3: 6 };
const packUnlockAt = (id: PackId): number => UNLOCK_AT[id] ?? 0;
const isPackUnlocked = (id: PackId, rebirth: number): boolean => rebirth >= packUnlockAt(id);
// Store tiles: sort by the Rebirth needed, ascending, keeping current order within the same level.
const storePacksOf = (rebirthOnly: boolean): Pack[] => PACKS.filter((p) => p.id !== "potw" && (rebirthOnly ? p.id === DYNASTY_ID : !isRebirthPack(p.id))).slice().sort((a, b) => packUnlockAt(a.id) - packUnlockAt(b.id));
const unlocksAt = (n: number): PackId[] => PIDS.filter((id) => id !== "potw" && packUnlockAt(id) === n && (!isRebirthPack(id) || id === DYNASTY_ID));
// Coin cost to take the next Rebirth (paid from your balance). After the listed steps, the cost rises about 1.5x and rounds to the nearest 1,000.
const REBIRTH_REQ = [5000, 8000, 12000, 18000, 27000, 40000, 60000];
const rebirthReq = (n: number): number => (n < REBIRTH_REQ.length ? REBIRTH_REQ[n] : Math.round(REBIRTH_REQ[REBIRTH_REQ.length - 1] * Math.pow(1.5, n - (REBIRTH_REQ.length - 1)) / 1000) * 1000);

let liveRebirth = 0;
const setLiveRebirth = (n: number): void => { liveRebirth = Math.max(0, Math.floor(n)); };
const currentRebirth = (): number => liveRebirth;
const liveHeldRebirthChase = new Set<string>();
const setLiveHeldRebirthChase = (ids: Iterable<string>): void => { liveHeldRebirthChase.clear(); for (const id of ids) liveHeldRebirthChase.add(id); };

// ---- Dynasty Pack scaling and Rebirth perks (2.59.00) ----
// Tier = max(1, Rebirth). Odds move smoothly from the old Awakening odds (Rebirth 1) through the old Dynasty odds
// (Rebirth 5) to the old Ascension odds (Rebirth 6), then keep improving slowly up to a cap at Rebirth 10.
type Tenths = Record<RarityId, number>;
const DYN_KEYS: RarityId[] = ["base", "silver", "kings", "walls", "phenom", "gold", "potw", "auto", "super", "holo", "mosaic", "patch", "black", "downtown", "rauto"];
const DYN_T1: Tenths = {base: 449.5, silver: 260.9, kings: 15, walls: 15, phenom: 0.1, gold: 91, potw: 4, auto: 24, super: 20, holo: 60, mosaic: 38, patch: 13, black: 7, downtown: 2.6, rauto: 0};
const DYN_T5: Tenths = {base: 353.8, silver: 278.9, kings: 18, walls: 18, phenom: 0.1, gold: 104, potw: 4, auto: 48, super: 36, holo: 68, mosaic: 42, patch: 16, black: 9, downtown: 3.2, rauto: 0};
const DYN_T6: Tenths = {base: 213.4, silver: 210.9, kings: 30, walls: 30, phenom: 0.1, gold: 165, potw: 4, auto: 120, super: 80, holo: 72, mosaic: 46, patch: 19, black: 11, downtown: 3.6, rauto: 0};
const DYN_T10: Tenths = {base: 129.8, silver: 160.9, kings: 40, walls: 40, phenom: 0.1, gold: 200, potw: 4, auto: 154, super: 110, holo: 76, mosaic: 50, patch: 22, black: 13, downtown: 4.2, rauto: 0};
const dynastyTier = (rebirth = liveRebirth): number => Math.max(1, Math.floor(rebirth));
const lerpT = (a: Tenths, b: Tenths, t: number): Tenths => Object.fromEntries(DYN_KEYS.map((k) => [k, Math.round((a[k] + (b[k] - a[k]) * t) * 10) / 10])) as Tenths;
// 2.84.00: paid-pack odds, in tenths of a percent, restoring 2.76.00 average sell returns. The super slot now contains only ★ Chase 1/1s.
// Former intervals are retained only to preserve chase odds with Luck Boost and Chase Boost.
const CHASE_WINDOW_TENTHS: Record<string, number> = {"standard":0.71755,"potw":3.6183,"rookie":13.898,"stars":4.9888,"season":5.4276,"boom":12.772,"legends":22.783,"season-superbowl":6,"season-rookies":5.443,"season-halloween":5.1955,"season-thanksgiving":4.8646,"dyn1":18.371,"dyn2":19.717,"dyn3":21.993,"dyn4":29.383,"dyn5":32.881,"dyn6":71.901,"dyn7":78.501,"dyn8":85.101,"dyn9":91.701,"dyn10":98.301,"free":5};
const BALANCED_TENTHS: Partial<Record<PackId, Tenths>> = {"standard":{"base":525.113897,"silver":228.075478,"holo":37.962312,"kings":15.234281,"walls":15.293328,"phenom":0.4,"gold":119.621118,"mosaic":22.537891,"potw":12.333783,"auto":12.049301,"rauto":0,"patch":4.61695,"downtown":1.149661,"black":4,"techno":1.6,"super":0.011999999999888501},"potw":{"base":0,"silver":656.921135,"holo":73.959393,"kings":0,"walls":0,"phenom":0.4,"gold":64.542196,"mosaic":57.178776,"potw":103,"auto":10.1585,"rauto":0,"patch":20,"downtown":3.2,"black":8,"techno":2.4,"super":0.239999999999025},"rookie":{"base":421.471008,"silver":199.771803,"holo":15.663082,"kings":3.803246,"walls":3.761839,"phenom":34.982176,"gold":98.318633,"mosaic":80.0,"potw":20.104846,"auto":20.723367,"rauto":6.0,"patch":39.0,"downtown":12.5,"black":31.0,"techno":12.0,"super":0.899999999993166},"stars":{"base":371.344706,"silver":179.486763,"holo":34.457496,"kings":37.588545,"walls":38.897545,"phenom":0.14,"gold":100.066562,"mosaic":80.0,"potw":27.227584,"auto":29.990799,"rauto":6.0,"patch":39.0,"downtown":12.5,"black":31.0,"techno":12.0,"super":0.3000000000006016},"season":{"base":269.432671,"silver":218.348082,"holo":48.086148,"kings":16.558593,"walls":14.631181,"phenom":0.4,"gold":148.496405,"mosaic":60.011136,"potw":25.694978,"auto":138.441687,"rauto":0,"patch":24.813685,"downtown":7.525434,"black":24,"techno":3.2,"super":0.3600000000018984},"boom":{"base":378.735386,"silver":137.28773,"holo":76.869203,"kings":0,"walls":0,"phenom":0.450672,"gold":17.208657,"mosaic":72.712985,"potw":16.112162,"auto":228.533653,"rauto":0,"patch":31.689552,"downtown":9.6,"black":26.0,"techno":3.6,"super":1.200000000001524},"legends":{"base":150,"silver":150,"holo":109.39575,"kings":11.03155,"walls":10.63208,"phenom":3.459549,"gold":127.978334,"mosaic":68.0,"potw":64.75076,"auto":223.126977,"rauto":0,"patch":33.15,"downtown":10.625,"black":26.35,"techno":10,"super":1.499999999989503}};
const BALANCED_DYNASTY: Tenths[] = [{"base":435.75903,"silver":276.45692,"holo":62.33073,"kings":18.290721,"walls":18.536018,"phenom":0.460678,"gold":88.678124,"mosaic":39.43318,"potw":10.182995,"auto":24.472913,"rauto":0,"patch":13.437725,"downtown":2.806416,"black":7.374894,"techno":0.579656,"super":1.1999999999977529},{"base":536.106408,"silver":131.477445,"holo":63.037772,"kings":25.163066,"walls":25.039468,"phenom":1.160124,"gold":102.045008,"mosaic":44.575735,"potw":10.546941,"auto":31.50332,"rauto":0,"patch":15.455785,"downtown":3.676159,"black":8.207389,"techno":0.56538,"super":1.4400000000093949},{"base":338.324419,"silver":270.844902,"holo":66.046616,"kings":53.72894,"walls":54.202206,"phenom":1.149978,"gold":98.515267,"mosaic":43.530984,"potw":9.869869,"auto":36.001562,"rauto":0,"patch":15.134573,"downtown":3.486684,"black":7.324743,"techno":0.159257,"super":1.680000000004674},{"base":325.21488,"silver":253.742424,"holo":71.923126,"kings":38.925126,"walls":38.674394,"phenom":1.315055,"gold":139.405152,"mosaic":46.731643,"potw":10.296181,"auto":43.785839,"rauto":0,"patch":16.562944,"downtown":3.816711,"black":7.586579,"techno":0.099946,"super":1.9199999999882198},{"base":336.166511,"silver":246.730351,"holo":74.785352,"kings":25.395565,"walls":26.173084,"phenom":2.263934,"gold":142.839249,"mosaic":51.699224,"potw":10.411455,"auto":50.950154,"rauto":0,"patch":18.094194,"downtown":4.451321,"black":7.824793,"techno":0.054813,"super":2.1599999999897017},{"base":225.237102,"silver":208.630585,"holo":71.213968,"kings":29.930229,"walls":29.930535,"phenom":1.392122,"gold":200.968384,"mosaic":56.978903,"potw":13.866075,"auto":118.68742,"rauto":0,"patch":20.655537,"downtown":4.593423,"black":11.871493,"techno":1.244224,"super":4.800000000032649},{"base":236.487223,"silver":144.431347,"holo":50.630593,"kings":22.554226,"walls":22.555192,"phenom":0.092114,"gold":285.908447,"mosaic":77.516972,"potw":21.347119,"auto":89.058436,"rauto":0,"patch":23.271788,"downtown":6.930646,"black":12.259253,"techno":1.706644,"super":5.249999999997441},{"base":241.769434,"silver":144.747236,"holo":48.226426,"kings":22.91601,"walls":22.922233,"phenom":0.08952,"gold":301.000505,"mosaic":60.553201,"potw":24.133124,"auto":89.088664,"rauto":0,"patch":21.099175,"downtown":6.10376,"black":10.762173,"techno":0.888539,"super":5.700000000025137},{"base":232.160223,"silver":133.847617,"holo":44.1028,"kings":22.218309,"walls":22.223746,"phenom":0.087568,"gold":333.178704,"mosaic":53.752232,"potw":22.294726,"auto":85.552741,"rauto":0,"patch":26.584519,"downtown":6.280785,"black":10.761005,"techno":0.805025,"super":6.149999999986703},{"base":263.720842,"silver":146.619795,"holo":39.127033,"kings":20.836194,"walls":20.841392,"phenom":0.084554,"gold":321.964138,"mosaic":29.381677,"potw":13.16753,"auto":79.512395,"rauto":0,"patch":34.206997,"downtown":11.299522,"black":11.982859,"techno":0.655072,"super":6.599999999980947}];
const BALANCED_SEASONS: Partial<Record<SeasonId, Tenths>> = {"superbowl":{"base":242.486858,"silver":206.11,"holo":35.655884,"kings":13.135844,"walls":11.050816,"phenom":0.4,"gold":107.417815,"mosaic":52.629518,"potw":39.468691,"auto":239.039025,"rauto":0,"patch":19.935133,"downtown":5.110416,"black":24,"techno":3.2,"super":0.36},"rookies":{"base":225.483613,"silver":242.258509,"holo":53.052069,"kings":18.121489,"walls":16.093493,"phenom":0.4,"gold":166.715263,"mosaic":58.394858,"potw":33.728758,"auto":127.973985,"rauto":0,"patch":23.533302,"downtown":6.684661,"black":24,"techno":3.2,"super":0.36000000000241794},"halloween":{"base":244.252584,"silver":260.013304,"holo":49.609703,"kings":16.426053,"walls":14.826043,"phenom":0.363486,"gold":157.699339,"mosaic":58.396762,"potw":21.910177,"auto":116.213385,"rauto":0,"patch":24.814513,"downtown":7.914651,"black":24,"techno":3.2,"super":0.3600000000023575},"thanksgiving":{"base":208.237506,"silver":213.217821,"holo":52.317523,"kings":18.610686,"walls":16.405442,"phenom":0.4,"gold":165.269482,"mosaic":48.879616,"potw":57.773381,"auto":164.738408,"rauto":0,"patch":20.113956,"downtown":6.476179,"black":24,"techno":3.2,"super":0.3599999999987768}};
const balancedTenths = (id: PackId): Tenths | undefined => id === "free" ? undefined : isRebirthPack(id) ? BALANCED_DYNASTY[Math.min(10, dynastyTier()) - 1] : id === "season" ? (BALANCED_SEASONS[seasonOf()] ?? BALANCED_TENTHS[id]) : BALANCED_TENTHS[id];

function dynastyTenths(rebirth = liveRebirth): Tenths {
  const t = dynastyTier(rebirth);
  const balanced = BALANCED_DYNASTY[Math.min(10, t) - 1];
  if (balanced) {
    const scale = eligiblePotwPlayers("rb2").length > 0 ? 1 / POTW_WEIGHT : 1;
    const out = { ...balanced };
    out.potw = balanced.potw * scale;
    out.base = balanced.base + balanced.techno + (balanced.potw - out.potw);
    out.techno = 0;
    return out;
  }
  let out: Tenths;
  if (t <= 5) out = lerpT(DYN_T1, DYN_T5, (t - 1) / 4);
  else if (t === 6) out = { ...DYN_T6 };
  else out = lerpT(DYN_T6, DYN_T10, Math.min(1, (t - 6) / 4));
  // Keep the table summing to exactly 1000 by adjusting Base.
  const sum = DYN_KEYS.filter((k) => k !== "base").reduce((n, k) => n + out[k], 0);
  out.base = Math.round((1000 - sum) * 10) / 10;
  return out;
}
// Minimum overall of the Dynasty player pool.
function dynastyMinOvr(rebirth = liveRebirth): number {
  const t = dynastyTier(rebirth);
  if (t <= 2) return 86;
  if (t === 3) return 88;
  if (t === 4) return 89;
  if (t === 5) return 90;
  if (t === 6) return 92;
  if (t === 7) return 93;
  return 94;
}
const dynastyPoolName = (rebirth = liveRebirth): string => { const t = dynastyTier(rebirth); return t <= 2 ? "elite current stars" : t <= 5 ? "top stars and legends" : "best of the best"; };
const dynastyPrice = (rebirth = liveRebirth): number => { const t = dynastyTier(rebirth); return t <= 2 ? 125 : t <= 5 ? 200 : 250; };
// Rarity odds for a pack: every Rebirth pack id uses the current Dynasty tier odds.
const originalPackTenths = (id: PackId, r: RarityId): number => {
  if (isRebirthPack(id)) return dynastyTenths()[r];
  const balanced = balancedTenths(id);
  if (!balanced) return RB[r].tenths[id];
  const common: RarityId = RB.base.tenths[id] > 0 ? "base" : "silver";
  const factor = id !== "potw" && eligiblePotwPlayers(id).length > 0 ? POTW_WEIGHT : 1;
  const potw = balanced.potw / factor;
  if (r === "potw") return potw;
  if (r === "techno") return 0;
  if (r === common) return balanced[r] + balanced.techno + (balanced.potw - potw);
  return balanced[r];
};
// 2.65.00: extra green POTW chances come from the most common rarity; 1/1 and chase odds stay the same.
const packTenthsBeforeTechno = (id: PackId, r: RarityId): number => {
  const base = originalPackTenths(id, r);
  if (id === "potw" || (r !== "potw" && r !== "base" && r !== "silver")) return base;
  const initial = originalPackTenths(id, "potw");
  if (initial <= 0) return base;
  const common: RarityId = originalPackTenths(id, "base") > 0 ? "base" : "silver";
  if (r !== "potw" && r !== common) return base;
  if (eligiblePotwPlayers(id).length === 0) return base;
  const extra = Math.min(initial * (POTW_WEIGHT - 1), originalPackTenths(id, common));
  return r === "potw" ? base + extra : base - extra;
};
// 2.75.00: Techno is a rare insert in every pack. Its chance comes from Base
// (or Silver in the Player of the Week pack, which has no Base cards).
const TECHNO_TENTHS: Record<PackId, number> = {
  free: 0.5, standard: 0.8, potw: 1.2, rookie: 1.5, stars: 1.5, season: 1.6, boom: 1.8,
  rb1: 0.4, rb2: 0.4, rb3: 1, legends: 5,
};
const technoCommon = (id: PackId): RarityId => packTenthsBeforeTechno(id, "base") > 0 ? "base" : "silver";
const technoTenths = (id: PackId): number => {
  const balanced = balancedTenths(id);
  if (balanced) return balanced.techno;
  if (!isRebirthPack(id)) return TECHNO_TENTHS[id];
  const t = dynastyTier();
  return t <= 2 ? 0.4 : t <= 5 ? 0.7 : 1;
};
const packTenths = (id: PackId, r: RarityId): number => {
  if (r === "techno") return technoTenths(id);
  const old = packTenthsBeforeTechno(id, r);
  if (r !== "base" && r !== "silver") return old;
  return r === technoCommon(id) ? Math.max(0, old - technoTenths(id)) : old;
};

// Rebirth perks (permanent, derived from the current Rebirth level, so existing Rebirth players get them too).
const FREE_COOLDOWN = 5 * 60 * 1000;
const FREE_COOLDOWN_FLOOR = 2 * 60 * 1000;
const freeCooldownMs = (rebirth = liveRebirth): number => Math.max(FREE_COOLDOWN_FLOOR, FREE_COOLDOWN - 20 * 1000 * Math.max(0, rebirth));
const rebirthSeasonBonus = (rebirth = liveRebirth): number => Math.max(0, rebirth);
const rebirthStipend = (level: number): number => Math.min(10000, 500 * Math.max(1, level));
interface RebirthBundle { coins: number; luck: number; chase: number; coin: number; skip: number }
// Immediate bundle granted when you reach Rebirth `level`.
const rebirthBundle = (level: number): RebirthBundle => ({ coins: rebirthStipend(level), luck: 8, chase: level >= 3 ? 8 : 0, coin: 10, skip: 1 });
// Combined unlocks and bundles for every level reached by one Rebirth action.
const rebirthUnlocksBetween = (from: number, to: number): PackId[] => {
  const out: PackId[] = [];
  for (let n = from + 1; n <= to; n++) for (const id of unlocksAt(n)) if (!out.includes(id)) out.push(id);
  return out;
};
const rebirthBundleBetween = (from: number, to: number): RebirthBundle => {
  const out: RebirthBundle = { coins: 0, luck: 0, chase: 0, coin: 0, skip: 0 };
  for (let n = from + 1; n <= to; n++) {
    const b = rebirthBundle(n);
    out.coins += b.coins; out.luck += b.luck; out.chase += b.chase; out.coin += b.coin; out.skip += b.skip;
  }
  return out;
};
const bundleText = (b: RebirthBundle): string => [money(b.coins) + " coins", b.luck + " Luck Boost packs", b.chase ? b.chase + " Chase Boost packs" : "", b.coin + " Coin Boost sells", b.skip + (b.skip === 1 ? " Cooldown Skip" : " Cooldown Skips")].filter(Boolean).join(", ");
const packPrice = (id: PackId): number => (isRebirthPack(id) ? dynastyPrice() : PB[id].price);
const cooldownText = (ms: number): string => { const sec = Math.round(ms / 1000); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };
const chaseSlotPct = (id: PackId): number => {
  // Free Pack can still pull home / POTW / season chases; the odds line is an aggregate, not a card list.
  if (id === "free" || chaseDraw(id).length > 0) return (packTenths(id, "super") / 10) * chaseShareOf(id);
  return 0;
};
const packUsedIn = (opened: Record<string, number>, collection: Card[], ready: { packId: PackId } | null, id: PackId): boolean => {
  if ((opened[id] ?? 0) > 0) return true;
  if (ready?.packId === id) return true;
  return collection.some((c) => c.packId === id || c.via === id);
};
const inferRebirth = (opened: Record<string, number>, collection: Card[], ready: { packId: PackId } | null): number => {
  let n = 0;
  for (const id of PIDS) { const at = INFER_UNLOCK_AT[id] ?? packUnlockAt(id); if (at > 0 && packUsedIn(opened, collection, ready, id)) n = Math.max(n, at); }
  return n;
};

const TEAMS: Team[] = "ARI,Arizona Cardinals,97233F,FFB612;ATL,Atlanta Falcons,A71930,101820;BAL,Baltimore Ravens,241773,9E7C0C;BUF,Buffalo Bills,00338D,C60C30;CAR,Carolina Panthers,0085CA,101820;CHI,Chicago Bears,0B162A,C83803;CIN,Cincinnati Bengals,FB4F14,101820;CLE,Cleveland Browns,311D00,FF3C00;DAL,Dallas Cowboys,041E42,869397;DEN,Denver Broncos,FB4F14,002244;DET,Detroit Lions,0076B6,B0B7BC;GB,Green Bay Packers,203731,FFB612;HOU,Houston Texans,03202F,A71930;IND,Indianapolis Colts,002C5F,A2AAAD;JAX,Jacksonville Jaguars,006778,D7A22A;KC,Kansas City Chiefs,E31837,FFB612;LV,Las Vegas Raiders,101820,A5ACAF;LAC,Los Angeles Chargers,0080C6,FFC20E;LAR,Los Angeles Rams,003594,FFA300;MIA,Miami Dolphins,008E97,FC4C02;MIN,Minnesota Vikings,4F2683,FFC62F;NE,New England Patriots,002244,C60C30;NO,New Orleans Saints,101820,D3BC8D;NYG,New York Giants,0B2265,A71930;NYJ,New York Jets,125740,101820;PHI,Philadelphia Eagles,004C54,A5ACAF;PIT,Pittsburgh Steelers,101820,FFB612;SF,San Francisco 49ers,AA0000,B3995D;SEA,Seattle Seahawks,002244,69BE28;TB,Tampa Bay Buccaneers,D50A0A,0A0A08;TEN,Tennessee Titans,0C2340,4B92DB;WAS,Washington Commanders,5A1414,FFB612".split(";").map((row) => {
  const [abbr = "", name = "", a = "", b = ""] = row.split(",");
  return { abbr, name, primary: "#" + a, secondary: "#" + b };
});

// Three players per team per pack. The first 64 entries are two per team in team order (original IDs); the last 32 are one more per team, appended. Name,POS,jersey,tier
const ROSTER: Record<HomeId, string> = {
  rookie: "Marvin Harrison Jr.,WR,18,4,ARI,HOU;Trey Benson,RB,33,3,ARI;Michael Penix Jr.,QB,9,3,ATL;Jalon Walker,LB,11,3,ATL;Zay Flowers,WR,4,4,BAL;Nate Wiggins,CB,2,3,BAL;Dalton Kincaid,TE,86,3,BUF;Keon Coleman,WR,0,3,BUF;Bryce Young,QB,9,3,CAR;Tetairoa McMillan,WR,4,4,CAR;Caleb Williams,QB,18,4,CHI;Rome Odunze,WR,15,4,CHI;Chase Brown,RB,30,3,CIN;Mason Graham,DT,94,3,CLE;Quinshon Judkins,RB,10,3,CLE;James Pearce Jr.,DE,27,3,DAL,ATL,Marshawn Kneeland;Troy Franklin,WR,11,3,DEN;Jonah Elliss,LB,52,3,DEN;Terrion Arnold,CB,17,3,DET,SEA;Ennis Rakestraw Jr.,CB,2,2,DET;Jayden Reed,WR,11,3,GB;Edgerrin Cooper,LB,56,3,GB;Kamari Lassiter,CB,3,3,HOU;Calen Bullock,S,2,3,HOU;Adonai Mitchell,WR,15,3,IND,NYJ;Laiatu Latu,DE,97,3,IND;Brian Thomas Jr.,WR,7,4,JAX;Travis Hunter,WR,12,4,JAX;Xavier Worthy,WR,1,3,KC;Rashee Rice,WR,4,3,KC;Ashton Jeanty,RB,2,4,LV;Jack Bech,WR,18,3,LV;Ladd McConkey,WR,15,4,LAC;Omarion Hampton,RB,8,4,LAC;Jared Verse,DE,8,4,LAR,CLE;Blake Corum,RB,24,3,LAR;Chop Robinson,LB,44,3,MIA;Jaylen Wright,RB,5,3,MIA;J.J. McCarthy,QB,18,3,MIN,NYG;Jordan Addison,WR,3,3,MIN;Drake Maye,QB,10,4,NE;Spencer Rattler,QB,2,2,NO;Kool-Aid McKinstry,CB,1,3,NO;Jaxson Dart,QB,6,3,NYG;Tyrone Tracy Jr.,RB,29,3,NYG;Braelon Allen,RB,0,3,NYJ;Cooper DeJean,CB,33,3,PHI;Quinyon Mitchell,CB,27,4,PHI;Payton Wilson,LB,41,3,PIT;Kaleb Johnson,RB,26,3,PIT,GB;Ricky Pearsall,WR,1,3,SF;Isaac Guerendo,RB,31,3,SF;Byron Murphy II,DT,91,3,SEA;AJ Barner,TE,88,2,SEA;Bucky Irving,RB,7,4,TB;Emeka Egbuka,WR,2,3,TB;Cam Ward,QB,1,4,TEN;Tyjae Spears,RB,2,3,TEN;Jer'Zhan Newton,DT,95,3,WAS;Ben Sinnott,TE,82,2,WAS;Michael Wilson,WR,14,3,ARI;Kyle Pitts,TE,8,4,ATL;Isaiah Likely,TE,9,3,BAL,NYG;Ray Davis,RB,7,3,BUF;Xavier Legette,WR,17,3,CAR;Gervon Dexter,DT,95,3,CHI,ATL;Andrei Iosivas,WR,80,2,CIN;Shedeur Sanders,QB,2,3,CLE;Luke Schoonmaker,TE,86,2,DAL;Marvin Mims Jr.,WR,19,3,DEN;Sam LaPorta,TE,87,4,DET;Luke Musgrave,TE,88,3,GB;Tank Dell,WR,1,3,HOU;Anthony Richardson,QB,5,3,IND;Tank Bigsby,RB,8,3,JAX,PHI;Leo Chenal,LB,54,3,KC,WAS;Michael Mayer,TE,87,3,LV;Joe Alt,OT,76,4,LAC;Kyren Williams,RB,23,4,LAR;Jaylen Waddle,WR,17,4,MIA,DEN;Jalen Nailor,WR,9,3,MIN,LV;TreVeyon Henderson,RB,32,3,NE;Abdul Carter,LB,3,4,NYG;Breece Hall,RB,20,4,NYJ;Jalen Carter,DT,98,4,PHI;Brock Purdy,QB,13,4,SF;Kenneth Walker III,RB,9,4,SEA,KC;Rachaad White,RB,1,3,TB,WAS;Will Levis,QB,4,3,TEN,NYJ;Brian Robinson Jr.,RB,15,3,WAS,ATL;Colston Loveland,TE,84,3,CHI;Luther Burden III,WR,10,3,CHI;Tyler Warren,TE,84,3,IND;Matthew Golden,WR,0,3,GB;Mason Taylor,TE,85,3,NYJ;Mykel Williams,DE,98,3,SF;Tyler Shough,QB,6,3,NO;Dillon Gabriel,QB,6,3,CLE;Jalen Milroe,QB,6,2,SEA;Cam Skattebo,RB,44,3,NYG;RJ Harvey,RB,12,3,DEN;Jayden Higgins,WR,81,3,HOU;Tre Harris,WR,9,3,LAC;Harold Fannin Jr.,TE,44,3,CLE;Carson Schwesinger,LB,49,3,CLE;Malaki Starks,S,24,3,BAL;Jahdae Barron,CB,23,3,DEN;Will Johnson,CB,2,3,ARI;Walter Nolen,DT,97,3,ARI;Shemar Stewart,DE,94,3,CIN;Nick Emmanwori,S,3,3,SEA;Luke McCaffrey,WR,15,3,WAS;Mike Sainristil,CB,0,3,WAS;Dallas Turner,LB,15,3,MIN;Theo Johnson,TE,84,2,NYG;Cole Bishop,S,24,3,BUF;Tyler Nubin,S,27,3,MIN,NYG;Jalen McMillan,WR,11,3,NE,TB,Ja'Lynn Polk;Brenton Strange,TE,85,3,JAX;Jack Campbell,LB,46,3,DET;Josh Downs,WR,12,3,IND,KC;Christian Watson,WR,9,3,GB;Brian Branch,S,32,3,DET;Jaylen Warren,RB,30,3,PIT;Zach Charbonnet,RB,26,3,SEA;Dontayvion Wicks,WR,13,3,GB,PHI;Fernando Mendoza,QB,15,4,LV;David Bailey,LB,31,4,NYJ;Jeremiyah Love,RB,4,4,ARI;Carnell Tate,WR,14,4,TEN;Arvell Reese,LB,52,4,NYG;Mansoor Delane,CB,5,4,KC;Sonny Styles,LB,52,4,WAS;Jordyn Tyson,WR,0,3,NO;Caleb Downs,S,13,4,DAL;Ty Simpson,QB,15,3,LAR;Rueben Bain Jr.,DE,3,4,TB;Kenyon Sadiq,TE,16,3,NYJ;Makai Lemon,WR,9,3,PHI;Peter Woods,DT,99,4,KC;Keldric Faulk,DE,15,3,TEN;Jadarian Price,RB,8,3,SEA",
  stars: "Kyler Murray,QB,1,4,ARI,MIN;Trey McBride,TE,85,4,ARI;Bijan Robinson,RB,7,5,ATL;Drake London,WR,5,4,ATL;Lamar Jackson,QB,8,5,BAL;Derrick Henry,RB,22,4,BAL;Josh Allen,QB,17,5,BUF;James Cook,RB,4,4,BUF;Derrick Brown,DT,95,3,CAR;Chuba Hubbard,RB,30,3,CAR;DJ Moore,WR,2,4,CHI,BUF;Montez Sweat,DE,98,4,CHI;Joe Burrow,QB,9,5,CIN;Ja'Marr Chase,WR,1,5,CIN;Myles Garrett,DE,95,5,CLE,LAR;Denzel Ward,CB,21,4,CLE;Dak Prescott,QB,4,4,DAL;CeeDee Lamb,WR,88,5,DAL;Bo Nix,QB,10,4,DEN;Patrick Surtain II,CB,2,5,DEN;Jahmyr Gibbs,RB,0,5,DET;Amon-Ra St. Brown,WR,14,5,DET;Jordan Love,QB,10,4,GB;Micah Parsons,DE,1,5,GB;C.J. Stroud,QB,7,4,HOU;Nico Collins,WR,12,4,HOU;Jonathan Taylor,RB,28,4,IND;DeForest Buckner,DT,99,4,IND,SF;Trevor Lawrence,QB,16,3,JAX;Josh Hines-Allen,DE,41,4,JAX;Patrick Mahomes,QB,15,5,KC;Travis Kelce,TE,87,5,KC;Maxx Crosby,DE,98,5,LV;Brock Bowers,TE,89,5,LV;Justin Herbert,QB,10,5,LAC;Derwin James,S,3,4,LAC;Matthew Stafford,QB,9,4,LAR;Puka Nacua,WR,12,5,LAR;Jameson Williams,WR,1,4,MIA,DET,Tyreek Hill;De'Von Achane,RB,28,4,MIA;Justin Jefferson,WR,18,5,MIN;Aaron Jones,RB,33,3,MIN;Stefon Diggs,WR,3,3,NE,WAS;Christian Gonzalez,CB,0,4,NE;Alvin Kamara,RB,41,4,NO;Chris Olave,WR,12,4,NO;Malik Nabers,WR,1,5,NYG;Dexter Lawrence,DT,97,4,NYG,CIN;Garrett Wilson,WR,5,4,NYJ;Sauce Gardner,CB,1,5,NYJ,IND;Jalen Hurts,QB,1,5,PHI;Saquon Barkley,RB,26,5,PHI;T.J. Watt,LB,90,5,PIT;DK Metcalf,WR,4,4,PIT;Christian McCaffrey,RB,23,5,SF;Nick Bosa,DE,97,5,SF;Jaxon Smith-Njigba,WR,11,4,SEA;Devon Witherspoon,CB,21,4,SEA;Baker Mayfield,QB,6,4,TB;Mike Evans,WR,5,4,TB,SF;Jeffery Simmons,DT,99,4,TEN,CHI;Calvin Ridley,WR,0,3,TEN;Jayden Daniels,QB,5,5,WAS;Terry McLaurin,WR,17,4,WAS;Budda Baker,S,3,4,ARI;A.J. Terrell,CB,24,4,ATL;Roquan Smith,LB,0,4,BAL;Khalil Shakir,WR,10,4,BUF;Jaycee Horn,CB,8,4,CAR;Tremaine Edmunds,LB,49,3,CHI,NYG;Trey Hendrickson,DE,91,4,CIN,BAL;Jerry Jeudy,WR,3,3,CLE;Trevon Diggs,CB,16,4,DAL,SEA;Courtland Sutton,WR,14,4,DEN;Aidan Hutchinson,DE,97,5,DET;Josh Jacobs,RB,8,4,GB;Will Anderson Jr.,DE,51,5,HOU;Michael Pittman Jr.,WR,11,4,IND,PIT;Travon Walker,DE,44,4,JAX;Chris Jones,DT,95,5,KC;Jakobi Meyers,WR,3,3,LV,JAX;Rashawn Slater,OT,70,4,LAC;Davante Adams,WR,17,4,LAR;Zach Sieler,DT,92,3,MIA;Harrison Smith,S,22,4,MIN;Hunter Henry,TE,85,3,NE;Demario Davis,LB,56,3,NO,NYJ;Brian Burns,DE,0,4,NYG;Quinnen Williams,DT,92,4,NYJ,DAL;A.J. Brown,WR,1,5,PHI,NE;Cameron Heyward,DT,97,4,PIT;George Kittle,TE,85,5,SF;Sam Darnold,QB,14,4,SEA;Antoine Winfield Jr.,S,31,4,TB;Tony Pollard,RB,20,3,TEN;Zaire Franklin,LB,44,3,WAS,GB,Bobby Wagner;Aaron Rodgers,QB,8,4,PIT;Tua Tagovailoa,QB,1,4,MIA,ATL;Jared Goff,QB,16,4,DET;Kirk Cousins,QB,8,3,ATL,MIN;Geno Smith,QB,7,3,LV,NYJ;Jameis Winston,QB,19,3,NYG,NYG,Russell Wilson;Daniel Jones,QB,6,3,IND,ATL;Justin Fields,QB,6,3,NYJ,KC;Cooper Kupp,WR,10,4,SEA;Brandon Aiyuk,WR,11,4,SF,WAS;George Pickens,WR,3,4,DAL;Chris Godwin,WR,14,4,TB;Tee Higgins,WR,5,4,CIN;DeVonta Smith,WR,6,4,PHI;Deebo Samuel,WR,19,3,WAS,SF;Jauan Jennings,WR,14,3,BAL,MIN,DeAndre Hopkins;Mark Andrews,TE,89,4,BAL;T.J. Hockenson,TE,87,4,MIN;Jake Ferguson,TE,87,3,DAL;David Njoku,TE,83,3,CLE,LAC;David Montgomery,RB,32,4,DET,HOU;Javonte Williams,RB,33,3,HOU,DAL,Joe Mixon;James Conner,RB,6,4,ARI;Isiah Pacheco,RB,10,3,KC,DET;Travis Etienne Jr.,RB,3,3,JAX,NO;D'Andre Swift,RB,4,3,CHI;Penei Sewell,OT,58,4,DET;Lane Johnson,OT,65,4,PHI;Tristan Wirfs,OT,78,4,TB;Trent Williams,OT,71,4,SF;Tyler Smith,OT,73,4,DAL,DAL,Zack Martin;Danielle Hunter,DE,55,4,HOU;Fred Warner,LB,54,5,SF;Kyle Hamilton,S,14,4,BAL;Minkah Fitzpatrick,S,29,4,MIA,NYJ;Jalen Ramsey,CB,5,4,PIT;Marlon Humphrey,CB,44,4,BAL;Trent McDuffie,CB,22,4,KC,LAR;Kayvon Thibodeaux,DE,5,4,NYG;Rashan Gary,DE,7,4,GB,DAL;Foyesade Oluokun,LB,23,3,TB,JAX,Lavonte David;Patrick Queen,LB,6,3,PIT;Vita Vea,DT,50,4,TB;Leonard Williams,DT,99,3,SEA;Xavier McKinney,S,29,3,GB;Jonathan Greenard,DE,52,4,MIN,PHI;Nik Bonitto,DE,15,3,NYJ,DEN,Haason Reddick;Pat Freiermuth,TE,88,3,PIT;Evan Engram,TE,1,3,DEN;Jordan Mailata,OT,68,4,PHI;Keenan Allen,WR,3,4,LAC,SF;Derek Stingley Jr.,CB,24,5,HOU;Dallas Goedert,TE,88,4,PHI;Rhamondre Stevenson,RB,38,4,NE;Romeo Doubs,WR,87,4,GB,NE;Jessie Bates III,S,0,4,ATL,JAX;Jaelan Phillips,DE,5,4,MIA,CAR;Christian Darrisaw,OT,71,5,MIN;Alex Highsmith,DE,56,4,PIT;Nick Bolton,LB,32,4,KC;Wan'Dale Robinson,WR,4,3,NYG,TEN",
  legends: "Larry Fitzgerald,WR,11,5,ARI;Kurt Warner,QB,13,5,ARI;Julio Jones,WR,11,5,ATL;Michael Vick,QB,7,4,ATL;Ray Lewis,LB,52,5,BAL;Ed Reed,S,20,5,BAL;Jim Kelly,QB,12,5,BUF;Thurman Thomas,RB,34,5,BUF;Cam Newton,QB,1,5,CAR;Luke Kuechly,LB,59,5,CAR;Walter Payton,RB,34,5,CHI;Dick Butkus,LB,51,5,CHI;Anthony Muñoz,OT,78,5,CIN;Chad Johnson,WR,85,4,CIN;Jim Brown,RB,32,5,CLE;Joe Thomas,OT,73,5,CLE;Troy Aikman,QB,8,5,DAL;Emmitt Smith,RB,22,5,DAL;John Elway,QB,7,5,DEN;Terrell Davis,RB,30,5,DEN;Barry Sanders,RB,20,5,DET;Calvin Johnson,WR,81,5,DET;Brett Favre,QB,4,5,GB;Reggie White,DE,92,5,GB;Andre Johnson,WR,80,5,HOU;J.J. Watt,DE,99,5,HOU;Peyton Manning,QB,18,5,IND;Marvin Harrison,WR,88,5,IND;Maurice Jones-Drew,RB,32,4,JAX;Tony Boselli,OT,71,5,JAX;Tony Gonzalez,TE,88,5,KC;Derrick Thomas,LB,58,5,KC;Tim Brown,WR,81,5,LV;Marcus Allen,RB,32,5,LV;LaDainian Tomlinson,RB,21,5,LAC;Antonio Gates,TE,85,5,LAC;Eric Dickerson,RB,29,5,LAR;Aaron Donald,DT,99,5,LAR;Dan Marino,QB,13,5,MIA;Larry Csonka,RB,39,5,MIA;Randy Moss,WR,84,5,MIN;Cris Carter,WR,80,5,MIN;Tom Brady,QB,12,5,NE;Rob Gronkowski,TE,87,5,NE;Drew Brees,QB,9,5,NO;Rickey Jackson,LB,57,5,NO;Lawrence Taylor,LB,56,5,NYG;Eli Manning,QB,10,5,NYG;Joe Namath,QB,12,5,NYJ;Curtis Martin,RB,28,5,NYJ;Brian Dawkins,S,20,5,PHI;Donovan McNabb,QB,5,4,PHI;Joe Greene,DT,75,5,PIT;Troy Polamalu,S,43,5,PIT;Jerry Rice,WR,80,5,SF;Joe Montana,QB,16,5,SF;Steve Largent,WR,80,5,SEA;Marshawn Lynch,RB,24,5,SEA;Warren Sapp,DT,99,5,TB;Derrick Brooks,LB,55,5,TB;Eddie George,RB,27,5,TEN;Steve McNair,QB,9,5,TEN;Darrell Green,CB,28,5,WAS;John Riggins,RB,44,5,WAS;Aeneas Williams,CB,35,5,ARI;Deion Sanders,CB,21,5,ATL;Jonathan Ogden,OT,75,5,BAL;Bruce Smith,DE,78,5,BUF;Julius Peppers,DE,90,5,CAR;Brian Urlacher,LB,54,5,CHI;Boomer Esiason,QB,7,4,CIN;Ozzie Newsome,TE,82,5,CLE;Michael Irvin,WR,88,5,DAL;Shannon Sharpe,TE,84,5,DEN;Ndamukong Suh,DT,90,4,DET;Charles Woodson,CB,21,5,GB;Arian Foster,RB,23,4,HOU;Edgerrin James,RB,32,5,IND;Fred Taylor,RB,28,4,JAX;Len Dawson,QB,16,5,KC;Ken Stabler,QB,12,5,LV;Dan Fouts,QB,14,5,LAC;Marshall Faulk,RB,28,5,LAR;Zach Thomas,LB,54,4,MIA;Adrian Peterson,RB,28,5,MIN;Ty Law,CB,24,5,NE;Reggie Bush,RB,25,4,NO;Michael Strahan,DE,92,5,NYG;Darrelle Revis,CB,24,5,NYJ;Randall Cunningham,QB,12,4,PHI;Jerome Bettis,RB,36,5,PIT;Steve Young,QB,8,5,SF;Walter Jones,OT,71,5,SEA;Ronde Barber,CB,20,4,TB;Earl Campbell,RB,34,5,TEN;Art Monk,WR,81,5,WAS;Johnny Unitas,QB,19,5,IND;Terrell Owens,WR,81,5,SF;Ronnie Lott,S,42,5,SF;Roger Staubach,QB,12,5,DAL;Franco Harris,RB,32,5,PIT;Steve Smith Sr.,WR,89,5,CAR;Junior Seau,LB,55,5,LAC;Richard Sherman,CB,25,5,SEA;Warren Moon,QB,1,5,HOU",
};

const PLAYERS: Player[] = ([] as Player[]).concat(...HOME.map((packId) => ROSTER[packId].split(";").map((row, i) => {
  const [name = "", pos = "", num = "0", tier = "3", ab = "", cur = "", idn = ""] = row.split(",");
  const home = ((ab ? TEAMS.find((t) => t.abbr === ab) : TEAMS[i < 64 ? Math.floor(i / 2) : i - 64]) ?? TEAMS[0]) as Team; // team the ID was first minted with
  const team = ((cur ? TEAMS.find((t) => t.abbr === cur) : home) ?? home) as Team; // current team; idn keeps an old ID when a row is swapped
  return { id: home.abbr + "-" + (idn || name), name, team, pos, num: Number(num), tier: Number(tier), packId };
})));
// 2.61.00: lesser-known / young / mid-tier offensive linemen were removed from the game (packs and sets).
// Their old rows stay here, registered in PBYID only, so cards of them already in a saved collection still load, show correctly and can be sold.
const RETIRED_OL_ROWS: [HomeId, string][] = [
  ["rookie", "Amarius Mims,OT,71,2,CIN"], ["rookie", "Tyler Guyton,OT,60,3,DAL"], ["rookie", "Will Campbell,OT,66,3,NE"], ["rookie", "Olu Fashanu,OT,74,3,NYJ"],
  ["rookie", "Taliese Fuaga,OT,75,3,NO"], ["rookie", "Broderick Jones,OT,77,3,PIT,DAL"], ["rookie", "Armand Membou,OT,70,3,NYJ"], ["rookie", "Kelvin Banks Jr.,OT,71,3,NO"],
  ["rookie", "Troy Fautanu,OT,76,3,PIT"], ["rookie", "JC Latham,OT,55,3,TEN"], ["rookie", "Spencer Fano,OT,55,3,CLE"], ["rookie", "Francis Mauigoa,OT,65,3,NYG"],
  ["rookie", "Kadyn Proctor,OT,74,3,MIA"], ["stars", "Darnell Wright,OT,58,4,CHI"],
];
const RETIRED_OL: Player[] = RETIRED_OL_ROWS.map(([packId, row]) => {
  const [name = "", pos = "", num = "0", tier = "3", ab = "", cur = "", idn = ""] = row.split(",");
  const home = (TEAMS.find((t) => t.abbr === ab) ?? TEAMS[0]) as Team;
  const team = ((cur ? TEAMS.find((t) => t.abbr === cur) : home) ?? home) as Team;
  return { id: home.abbr + "-" + (idn || name), name, team, pos, num: Number(num), tier: Number(tier), packId };
});
const PBYID: Record<string, Player> = Object.fromEntries(PLAYERS.map((p) => [p.id, p]));
for (const p of RETIRED_OL) PBYID[p.id] = p;
const RETIRED_OL_BY_NAME: Record<string, Player> = Object.fromEntries(RETIRED_OL.map((p) => [p.name, p]));
// Seasonal pack: a themed roster for each window of the year. Players are cloned from the main set with unique ids so a Super Bowl Mahomes 1/1 is not the same card as the Stars chase Mahomes. All seasons stay in PBYID so pulled cards still load after the season ends.
const SEASON_ROSTER: Record<SeasonId, { chase: string[]; pool: string[] }> = {
  superbowl: { chase: ["Jalen Hurts", "Saquon Barkley", "Patrick Mahomes"], pool: ["Christian McCaffrey", "Brock Purdy", "Travis Kelce", "A.J. Brown", "DeVonta Smith", "Jalen Carter", "Fred Warner", "George Kittle", "Puka Nacua", "Matthew Stafford", "Ja'Marr Chase", "Joe Burrow", "Isiah Pacheco", "Chris Jones", "Trent Williams", "Cooper DeJean", "Xavier McKinney", "Deebo Samuel"] },
  rookies: { chase: ["Cam Ward", "Ashton Jeanty", "Travis Hunter"], pool: ["Tetairoa McMillan", "Abdul Carter", "Omarion Hampton", "Tyler Warren", "Colston Loveland", "Jaxson Dart", "Shedeur Sanders", "Mason Graham", "Luther Burden III", "Emeka Egbuka", "Matthew Golden", "Will Johnson", "Walter Nolen", "Drake Maye", "Caleb Williams", "Jayden Daniels", "Malik Nabers"] },
  halloween: { chase: ["Terry McLaurin", "Myles Garrett", "Maxx Crosby"], pool: ["T.J. Watt", "Dexter Lawrence", "Sauce Gardner", "Roquan Smith", "Derrick Henry", "DK Metcalf", "Patrick Surtain II", "Brock Bowers", "Stefon Diggs", "Baker Mayfield", "Justin Herbert", "Jordan Addison"] },
  thanksgiving: { chase: ["CeeDee Lamb", "Amon-Ra St. Brown", "Micah Parsons"], pool: ["Dak Prescott", "Jared Goff", "Jahmyr Gibbs", "David Montgomery", "Sam LaPorta", "Penei Sewell", "Brian Branch", "Jake Ferguson", "Trevon Diggs", "Tyler Smith", "Jack Campbell", "Jameson Williams", "Javonte Williams", "Tony Pollard", "Aidan Hutchinson"] },
  christmas: { chase: ["Justin Jefferson", "Lamar Jackson", "Nick Bosa"], pool: ["Chris Godwin", "Mark Andrews", "Zay Flowers", "C.J. Stroud", "Nico Collins", "Tee Higgins", "Jordan Love", "Sam Darnold", "George Pickens", "Ladd McConkey", "Breece Hall", "Jalen Ramsey", "Derwin James"] },
};
const seasonPlayer = (season: SeasonId, name: string): Player => {
  const src = PLAYERS.find((p) => p.name === name);
  if (!src) throw new Error("Missing seasonal player: " + name);
  return { ...src, id: "szn-" + season + "-" + src.id, packId: "season", season };
};
const SEASON_PLAYERS: Player[] = SEASON_IDS.flatMap((id) => {
  const r = SEASON_ROSTER[id];
  return r.chase.concat(r.pool).map((n) => seasonPlayer(id, n));
});
for (const p of SEASON_PLAYERS) PBYID[p.id] = p;
const SEASON_CHASE: Record<SeasonId, Player[]> = Object.fromEntries(SEASON_IDS.map((id) => [id, SEASON_PLAYERS.filter((p) => p.season === id && SEASON_ROSTER[id].chase.includes(p.name))])) as Record<SeasonId, Player[]>;
const ALL_SEASON_CHASE: Player[] = SEASON_IDS.flatMap((id) => SEASON_CHASE[id]);
const SEASON_CHASE_IDS = new Set(ALL_SEASON_CHASE.map((p) => p.id));
const currentSeasonPlayers = (): Player[] => SEASON_PLAYERS.filter((p) => p.season === seasonOf());
// 2.76.00: verified draft information; seasonal copies share the player's record.
// [year, round, overall pick, status]: 0 = NFL draft, 1 = undrafted (entry year), 2 = NFL supplemental draft.
const DRAFT_ROSTER: Record<string, [number, number, number, number]> = {
  "A.J. Brown": [2019, 2, 51, 0],
  "A.J. Terrell": [2020, 1, 16, 0],
  "AJ Barner": [2024, 4, 121, 0],
  "Aaron Donald": [2014, 1, 13, 0],
  "Aaron Jones": [2017, 5, 182, 0],
  "Aaron Rodgers": [2005, 1, 24, 0],
  "Abdul Carter": [2025, 1, 3, 0],
  "Adonai Mitchell": [2024, 2, 52, 0],
  "Adrian Peterson": [2007, 1, 7, 0],
  "Aeneas Williams": [1991, 3, 59, 0],
  "Aidan Hutchinson": [2022, 1, 2, 0],
  "Alex Highsmith": [2020, 3, 102, 0],
  "Alvin Kamara": [2017, 3, 67, 0],
  "Amarius Mims": [2024, 1, 18, 0],
  "Amon-Ra St. Brown": [2021, 4, 112, 0],
  "Andre Johnson": [2003, 1, 3, 0],
  "Andrei Iosivas": [2023, 6, 206, 0],
  "Anthony Muñoz": [1980, 1, 3, 0],
  "Anthony Richardson": [2023, 1, 4, 0],
  "Antoine Winfield Jr.": [2020, 2, 45, 0],
  "Antonio Gates": [2003, 0, 0, 1],
  "Arian Foster": [2009, 0, 0, 1],
  "Armand Membou": [2025, 1, 7, 0],
  "Art Monk": [1980, 1, 18, 0],
  "Arvell Reese": [2026, 1, 5, 0],
  "Ashton Jeanty": [2025, 1, 6, 0],
  "Baker Mayfield": [2018, 1, 1, 0],
  "Barry Sanders": [1989, 1, 3, 0],
  "Ben Sinnott": [2024, 2, 53, 0],
  "Bijan Robinson": [2023, 1, 8, 0],
  "Blake Corum": [2024, 3, 83, 0],
  "Bo Nix": [2024, 1, 12, 0],
  "Boomer Esiason": [1984, 2, 38, 0],
  "Braelon Allen": [2024, 4, 134, 0],
  "Brandon Aiyuk": [2020, 1, 25, 0],
  "Breece Hall": [2022, 2, 36, 0],
  "Brenton Strange": [2023, 2, 61, 0],
  "Brett Favre": [1991, 2, 33, 0],
  "Brian Branch": [2023, 2, 45, 0],
  "Brian Burns": [2019, 1, 16, 0],
  "Brian Dawkins": [1996, 2, 61, 0],
  "Brian Robinson Jr.": [2022, 3, 98, 0],
  "Brian Thomas Jr.": [2024, 1, 23, 0],
  "Brian Urlacher": [2000, 1, 9, 0],
  "Brock Bowers": [2024, 1, 13, 0],
  "Brock Purdy": [2022, 7, 262, 0],
  "Broderick Jones": [2023, 1, 14, 0],
  "Bruce Smith": [1985, 1, 1, 0],
  "Bryce Young": [2023, 1, 1, 0],
  "Bucky Irving": [2024, 4, 125, 0],
  "Budda Baker": [2017, 2, 36, 0],
  "Byron Murphy II": [2024, 1, 16, 0],
  "C.J. Stroud": [2023, 1, 2, 0],
  "Caleb Downs": [2026, 1, 11, 0],
  "Caleb Williams": [2024, 1, 1, 0],
  "Calen Bullock": [2024, 3, 78, 0],
  "Calvin Johnson": [2007, 1, 2, 0],
  "Calvin Ridley": [2018, 1, 26, 0],
  "Cam Newton": [2011, 1, 1, 0],
  "Cam Skattebo": [2025, 4, 105, 0],
  "Cam Ward": [2025, 1, 1, 0],
  "Cameron Heyward": [2011, 1, 31, 0],
  "Carnell Tate": [2026, 1, 4, 0],
  "Carson Schwesinger": [2025, 2, 33, 0],
  "CeeDee Lamb": [2020, 1, 17, 0],
  "Chad Johnson": [2001, 2, 36, 0],
  "Charles Woodson": [1998, 1, 4, 0],
  "Chase Brown": [2023, 5, 163, 0],
  "Chop Robinson": [2024, 1, 21, 0],
  "Chris Godwin": [2017, 3, 84, 0],
  "Chris Jones": [2016, 2, 37, 0],
  "Chris Olave": [2022, 1, 11, 0],
  "Christian Darrisaw": [2021, 1, 23, 0],
  "Christian Gonzalez": [2023, 1, 17, 0],
  "Christian McCaffrey": [2017, 1, 8, 0],
  "Christian Watson": [2022, 2, 34, 0],
  "Chuba Hubbard": [2021, 4, 126, 0],
  "Cole Bishop": [2024, 2, 60, 0],
  "Colston Loveland": [2025, 1, 10, 0],
  "Cooper DeJean": [2024, 2, 40, 0],
  "Cooper Kupp": [2017, 3, 69, 0],
  "Courtland Sutton": [2018, 2, 40, 0],
  "Cris Carter": [1987, 4, 0, 2],
  "Curtis Martin": [1995, 3, 74, 0],
  "D'Andre Swift": [2020, 2, 35, 0],
  "DJ Moore": [2018, 1, 24, 0],
  "DK Metcalf": [2019, 2, 64, 0],
  "Dak Prescott": [2016, 4, 135, 0],
  "Dallas Goedert": [2018, 2, 49, 0],
  "Dallas Turner": [2024, 1, 17, 0],
  "Dalton Kincaid": [2023, 1, 25, 0],
  "Dan Fouts": [1973, 3, 64, 0],
  "Dan Marino": [1983, 1, 27, 0],
  "Daniel Jones": [2019, 1, 6, 0],
  "Danielle Hunter": [2015, 3, 88, 0],
  "Darnell Wright": [2023, 1, 10, 0],
  "Darrell Green": [1983, 1, 28, 0],
  "Darrelle Revis": [2007, 1, 14, 0],
  "Davante Adams": [2014, 2, 53, 0],
  "David Bailey": [2026, 1, 2, 0],
  "David Montgomery": [2019, 3, 73, 0],
  "David Njoku": [2017, 1, 29, 0],
  "De'Von Achane": [2023, 3, 84, 0],
  "DeForest Buckner": [2016, 1, 7, 0],
  "DeVonta Smith": [2021, 1, 10, 0],
  "Deebo Samuel": [2019, 2, 36, 0],
  "Deion Sanders": [1989, 1, 5, 0],
  "Demario Davis": [2012, 3, 77, 0],
  "Denzel Ward": [2018, 1, 4, 0],
  "Derek Stingley Jr.": [2022, 1, 3, 0],
  "Derrick Brooks": [1995, 1, 28, 0],
  "Derrick Brown": [2020, 1, 7, 0],
  "Derrick Henry": [2016, 2, 45, 0],
  "Derrick Thomas": [1989, 1, 4, 0],
  "Derwin James": [2018, 1, 17, 0],
  "Devon Witherspoon": [2023, 1, 5, 0],
  "Dexter Lawrence": [2019, 1, 17, 0],
  "Dick Butkus": [1965, 1, 3, 0],
  "Dillon Gabriel": [2025, 3, 94, 0],
  "Donovan McNabb": [1999, 1, 2, 0],
  "Dontayvion Wicks": [2023, 5, 159, 0],
  "Drake London": [2022, 1, 8, 0],
  "Drake Maye": [2024, 1, 3, 0],
  "Drew Brees": [2001, 2, 32, 0],
  "Earl Campbell": [1978, 1, 1, 0],
  "Ed Reed": [2002, 1, 24, 0],
  "Eddie George": [1996, 1, 14, 0],
  "Edgerrin Cooper": [2024, 2, 45, 0],
  "Edgerrin James": [1999, 1, 4, 0],
  "Eli Manning": [2004, 1, 1, 0],
  "Emeka Egbuka": [2025, 1, 19, 0],
  "Emmitt Smith": [1990, 1, 17, 0],
  "Ennis Rakestraw Jr.": [2024, 2, 61, 0],
  "Eric Dickerson": [1983, 1, 2, 0],
  "Evan Engram": [2017, 1, 23, 0],
  "Fernando Mendoza": [2026, 1, 1, 0],
  "Foyesade Oluokun": [2018, 6, 200, 0],
  "Francis Mauigoa": [2026, 1, 10, 0],
  "Franco Harris": [1972, 1, 13, 0],
  "Fred Taylor": [1998, 1, 9, 0],
  "Fred Warner": [2018, 3, 70, 0],
  "Garrett Wilson": [2022, 1, 10, 0],
  "Geno Smith": [2013, 2, 39, 0],
  "George Kittle": [2017, 5, 146, 0],
  "George Pickens": [2022, 2, 52, 0],
  "Gervon Dexter": [2023, 2, 53, 0],
  "Harold Fannin Jr.": [2025, 3, 67, 0],
  "Harrison Smith": [2012, 1, 29, 0],
  "Hunter Henry": [2016, 2, 35, 0],
  "Isaac Guerendo": [2024, 4, 129, 0],
  "Isaiah Likely": [2022, 4, 139, 0],
  "Isiah Pacheco": [2022, 7, 251, 0],
  "J.J. McCarthy": [2024, 1, 10, 0],
  "J.J. Watt": [2011, 1, 11, 0],
  "JC Latham": [2024, 1, 7, 0],
  "Ja'Marr Chase": [2021, 1, 5, 0],
  "Jack Bech": [2025, 2, 58, 0],
  "Jack Campbell": [2023, 1, 18, 0],
  "Jadarian Price": [2026, 1, 32, 0],
  "Jaelan Phillips": [2021, 1, 18, 0],
  "Jahdae Barron": [2025, 1, 20, 0],
  "Jahmyr Gibbs": [2023, 1, 12, 0],
  "Jake Ferguson": [2022, 4, 129, 0],
  "Jakobi Meyers": [2019, 0, 0, 1],
  "Jalen Carter": [2023, 1, 9, 0],
  "Jalen Hurts": [2020, 2, 53, 0],
  "Jalen McMillan": [2024, 3, 92, 0],
  "Jalen Milroe": [2025, 3, 92, 0],
  "Jalen Nailor": [2022, 6, 191, 0],
  "Jalen Ramsey": [2016, 1, 5, 0],
  "Jalon Walker": [2025, 1, 15, 0],
  "Jameis Winston": [2015, 1, 1, 0],
  "James Conner": [2017, 3, 105, 0],
  "James Cook": [2022, 2, 63, 0],
  "James Pearce Jr.": [2025, 1, 26, 0],
  "Jameson Williams": [2022, 1, 12, 0],
  "Jared Goff": [2016, 1, 1, 0],
  "Jared Verse": [2024, 1, 19, 0],
  "Jauan Jennings": [2020, 7, 217, 0],
  "Javonte Williams": [2021, 2, 35, 0],
  "Jaxon Smith-Njigba": [2023, 1, 20, 0],
  "Jaxson Dart": [2025, 1, 25, 0],
  "Jaycee Horn": [2021, 1, 8, 0],
  "Jayden Daniels": [2024, 1, 2, 0],
  "Jayden Higgins": [2025, 2, 34, 0],
  "Jayden Reed": [2023, 2, 50, 0],
  "Jaylen Waddle": [2021, 1, 6, 0],
  "Jaylen Warren": [2022, 0, 0, 1],
  "Jaylen Wright": [2024, 4, 120, 0],
  "Jeffery Simmons": [2019, 1, 19, 0],
  "Jer'Zhan Newton": [2024, 2, 36, 0],
  "Jeremiyah Love": [2026, 1, 3, 0],
  "Jerome Bettis": [1993, 1, 10, 0],
  "Jerry Jeudy": [2020, 1, 15, 0],
  "Jerry Rice": [1985, 1, 16, 0],
  "Jessie Bates III": [2018, 2, 54, 0],
  "Jim Brown": [1957, 1, 6, 0],
  "Jim Kelly": [1983, 1, 14, 0],
  "Joe Alt": [2024, 1, 5, 0],
  "Joe Burrow": [2020, 1, 1, 0],
  "Joe Greene": [1969, 1, 4, 0],
  "Joe Montana": [1979, 3, 82, 0],
  "Joe Namath": [1965, 1, 12, 0],
  "Joe Thomas": [2007, 1, 3, 0],
  "John Elway": [1983, 1, 1, 0],
  "John Riggins": [1971, 1, 6, 0],
  "Johnny Unitas": [1955, 9, 102, 0],
  "Jonah Elliss": [2024, 3, 76, 0],
  "Jonathan Greenard": [2020, 3, 90, 0],
  "Jonathan Ogden": [1996, 1, 4, 0],
  "Jonathan Taylor": [2020, 2, 41, 0],
  "Jordan Addison": [2023, 1, 23, 0],
  "Jordan Love": [2020, 1, 26, 0],
  "Jordan Mailata": [2018, 7, 233, 0],
  "Jordyn Tyson": [2026, 1, 8, 0],
  "Josh Allen": [2018, 1, 7, 0],
  "Josh Downs": [2023, 3, 79, 0],
  "Josh Hines-Allen": [2019, 1, 7, 0],
  "Josh Jacobs": [2019, 1, 24, 0],
  "Julio Jones": [2011, 1, 6, 0],
  "Julius Peppers": [2002, 1, 2, 0],
  "Junior Seau": [1990, 1, 5, 0],
  "Justin Fields": [2021, 1, 11, 0],
  "Justin Herbert": [2020, 1, 6, 0],
  "Justin Jefferson": [2020, 1, 22, 0],
  "Kadyn Proctor": [2026, 1, 12, 0],
  "Kaleb Johnson": [2025, 3, 83, 0],
  "Kamari Lassiter": [2024, 2, 42, 0],
  "Kayvon Thibodeaux": [2022, 1, 5, 0],
  "Keenan Allen": [2013, 3, 76, 0],
  "Keldric Faulk": [2026, 1, 31, 0],
  "Kelvin Banks Jr.": [2025, 1, 9, 0],
  "Ken Stabler": [1968, 2, 52, 0],
  "Kenneth Walker III": [2022, 2, 41, 0],
  "Kenyon Sadiq": [2026, 1, 16, 0],
  "Keon Coleman": [2024, 2, 33, 0],
  "Khalil Shakir": [2022, 5, 148, 0],
  "Kirk Cousins": [2012, 4, 102, 0],
  "Kool-Aid McKinstry": [2024, 2, 41, 0],
  "Kurt Warner": [1994, 0, 0, 1],
  "Kyle Hamilton": [2022, 1, 14, 0],
  "Kyle Pitts": [2021, 1, 4, 0],
  "Kyler Murray": [2019, 1, 1, 0],
  "Kyren Williams": [2022, 5, 164, 0],
  "LaDainian Tomlinson": [2001, 1, 5, 0],
  "Ladd McConkey": [2024, 2, 34, 0],
  "Laiatu Latu": [2024, 1, 15, 0],
  "Lamar Jackson": [2018, 1, 32, 0],
  "Lane Johnson": [2013, 1, 4, 0],
  "Larry Csonka": [1968, 1, 8, 0],
  "Larry Fitzgerald": [2004, 1, 3, 0],
  "Lawrence Taylor": [1981, 1, 2, 0],
  "Len Dawson": [1957, 1, 5, 0],
  "Leo Chenal": [2022, 3, 103, 0],
  "Leonard Williams": [2015, 1, 6, 0],
  "Luke Kuechly": [2012, 1, 9, 0],
  "Luke McCaffrey": [2024, 3, 100, 0],
  "Luke Musgrave": [2023, 2, 42, 0],
  "Luke Schoonmaker": [2023, 2, 58, 0],
  "Luther Burden III": [2025, 2, 39, 0],
  "Makai Lemon": [2026, 1, 20, 0],
  "Malaki Starks": [2025, 1, 27, 0],
  "Malik Nabers": [2024, 1, 6, 0],
  "Mansoor Delane": [2026, 1, 6, 0],
  "Marcus Allen": [1982, 1, 10, 0],
  "Mark Andrews": [2018, 3, 86, 0],
  "Marlon Humphrey": [2017, 1, 16, 0],
  "Marshall Faulk": [1994, 1, 2, 0],
  "Marshawn Lynch": [2007, 1, 12, 0],
  "Marvin Harrison": [1996, 1, 19, 0],
  "Marvin Harrison Jr.": [2024, 1, 4, 0],
  "Marvin Mims Jr.": [2023, 2, 63, 0],
  "Mason Graham": [2025, 1, 5, 0],
  "Mason Taylor": [2025, 2, 42, 0],
  "Matthew Golden": [2025, 1, 23, 0],
  "Matthew Stafford": [2009, 1, 1, 0],
  "Maurice Jones-Drew": [2006, 2, 60, 0],
  "Maxx Crosby": [2019, 4, 106, 0],
  "Micah Parsons": [2021, 1, 12, 0],
  "Michael Irvin": [1988, 1, 11, 0],
  "Michael Mayer": [2023, 2, 35, 0],
  "Michael Penix Jr.": [2024, 1, 8, 0],
  "Michael Pittman Jr.": [2020, 2, 34, 0],
  "Michael Strahan": [1993, 2, 40, 0],
  "Michael Vick": [2001, 1, 1, 0],
  "Michael Wilson": [2023, 3, 94, 0],
  "Mike Evans": [2014, 1, 7, 0],
  "Mike Sainristil": [2024, 2, 50, 0],
  "Minkah Fitzpatrick": [2018, 1, 11, 0],
  "Montez Sweat": [2019, 1, 26, 0],
  "Mykel Williams": [2025, 1, 11, 0],
  "Myles Garrett": [2017, 1, 1, 0],
  "Nate Wiggins": [2024, 1, 30, 0],
  "Ndamukong Suh": [2010, 1, 2, 0],
  "Nick Bolton": [2021, 2, 58, 0],
  "Nick Bosa": [2019, 1, 2, 0],
  "Nick Emmanwori": [2025, 2, 35, 0],
  "Nico Collins": [2021, 3, 89, 0],
  "Nik Bonitto": [2022, 2, 64, 0],
  "Olu Fashanu": [2024, 1, 11, 0],
  "Omarion Hampton": [2025, 1, 22, 0],
  "Ozzie Newsome": [1978, 1, 23, 0],
  "Pat Freiermuth": [2021, 2, 55, 0],
  "Patrick Mahomes": [2017, 1, 10, 0],
  "Patrick Queen": [2020, 1, 28, 0],
  "Patrick Surtain II": [2021, 1, 9, 0],
  "Payton Wilson": [2024, 3, 98, 0],
  "Penei Sewell": [2021, 1, 7, 0],
  "Peter Woods": [2026, 1, 29, 0],
  "Peyton Manning": [1998, 1, 1, 0],
  "Puka Nacua": [2023, 5, 177, 0],
  "Quinnen Williams": [2019, 1, 3, 0],
  "Quinshon Judkins": [2025, 2, 36, 0],
  "Quinyon Mitchell": [2024, 1, 22, 0],
  "RJ Harvey": [2025, 2, 60, 0],
  "Rachaad White": [2022, 3, 91, 0],
  "Randall Cunningham": [1985, 2, 37, 0],
  "Randy Moss": [1998, 1, 21, 0],
  "Rashan Gary": [2019, 1, 12, 0],
  "Rashawn Slater": [2021, 1, 13, 0],
  "Rashee Rice": [2023, 2, 55, 0],
  "Ray Davis": [2024, 4, 128, 0],
  "Ray Lewis": [1996, 1, 26, 0],
  "Reggie Bush": [2006, 1, 2, 0],
  "Reggie White": [1984, 1, 4, 2],
  "Rhamondre Stevenson": [2021, 4, 120, 0],
  "Richard Sherman": [2011, 5, 154, 0],
  "Rickey Jackson": [1981, 2, 51, 0],
  "Ricky Pearsall": [2024, 1, 31, 0],
  "Rob Gronkowski": [2010, 2, 42, 0],
  "Roger Staubach": [1964, 10, 129, 0],
  "Rome Odunze": [2024, 1, 9, 0],
  "Romeo Doubs": [2022, 4, 132, 0],
  "Ronde Barber": [1997, 3, 66, 0],
  "Ronnie Lott": [1981, 1, 8, 0],
  "Roquan Smith": [2018, 1, 8, 0],
  "Rueben Bain Jr.": [2026, 1, 15, 0],
  "Sam Darnold": [2018, 1, 3, 0],
  "Sam LaPorta": [2023, 2, 34, 0],
  "Saquon Barkley": [2018, 1, 2, 0],
  "Sauce Gardner": [2022, 1, 4, 0],
  "Shannon Sharpe": [1990, 7, 192, 0],
  "Shedeur Sanders": [2025, 5, 144, 0],
  "Shemar Stewart": [2025, 1, 17, 0],
  "Sonny Styles": [2026, 1, 7, 0],
  "Spencer Fano": [2026, 1, 9, 0],
  "Spencer Rattler": [2024, 5, 150, 0],
  "Stefon Diggs": [2015, 5, 146, 0],
  "Steve Largent": [1976, 4, 117, 0],
  "Steve McNair": [1995, 1, 3, 0],
  "Steve Smith Sr.": [2001, 3, 74, 0],
  "Steve Young": [1984, 1, 1, 2],
  "T.J. Hockenson": [2019, 1, 8, 0],
  "T.J. Watt": [2017, 1, 30, 0],
  "Taliese Fuaga": [2024, 1, 14, 0],
  "Tank Bigsby": [2023, 3, 88, 0],
  "Tank Dell": [2023, 3, 69, 0],
  "Tee Higgins": [2020, 2, 33, 0],
  "Terrell Davis": [1995, 6, 196, 0],
  "Terrell Owens": [1996, 3, 89, 0],
  "Terrion Arnold": [2024, 1, 24, 0],
  "Terry McLaurin": [2019, 3, 76, 0],
  "Tetairoa McMillan": [2025, 1, 8, 0],
  "Theo Johnson": [2024, 4, 107, 0],
  "Thurman Thomas": [1988, 2, 40, 0],
  "Tim Brown": [1988, 1, 6, 0],
  "Tom Brady": [2000, 6, 199, 0],
  "Tony Boselli": [1995, 1, 2, 0],
  "Tony Gonzalez": [1997, 1, 13, 0],
  "Tony Pollard": [2019, 4, 128, 0],
  "Travis Etienne Jr.": [2021, 1, 25, 0],
  "Travis Hunter": [2025, 1, 2, 0],
  "Travis Kelce": [2013, 3, 63, 0],
  "Travon Walker": [2022, 1, 1, 0],
  "Tre Harris": [2025, 2, 55, 0],
  "TreVeyon Henderson": [2025, 2, 38, 0],
  "Tremaine Edmunds": [2018, 1, 16, 0],
  "Trent McDuffie": [2022, 1, 21, 0],
  "Trent Williams": [2010, 1, 4, 0],
  "Trevon Diggs": [2020, 2, 51, 0],
  "Trevor Lawrence": [2021, 1, 1, 0],
  "Trey Benson": [2024, 3, 66, 0],
  "Trey Hendrickson": [2017, 3, 103, 0],
  "Trey McBride": [2022, 2, 55, 0],
  "Tristan Wirfs": [2020, 1, 13, 0],
  "Troy Aikman": [1989, 1, 1, 0],
  "Troy Fautanu": [2024, 1, 20, 0],
  "Troy Franklin": [2024, 4, 102, 0],
  "Troy Polamalu": [2003, 1, 16, 0],
  "Tua Tagovailoa": [2020, 1, 5, 0],
  "Ty Law": [1995, 1, 23, 0],
  "Ty Simpson": [2026, 1, 13, 0],
  "Tyjae Spears": [2023, 3, 81, 0],
  "Tyler Guyton": [2024, 1, 29, 0],
  "Tyler Nubin": [2024, 2, 47, 0],
  "Tyler Shough": [2025, 2, 40, 0],
  "Tyler Smith": [2022, 1, 24, 0],
  "Tyler Warren": [2025, 1, 14, 0],
  "Tyrone Tracy Jr.": [2024, 5, 166, 0],
  "Vita Vea": [2018, 1, 12, 0],
  "Walter Jones": [1997, 1, 6, 0],
  "Walter Nolen": [2025, 1, 16, 0],
  "Walter Payton": [1975, 1, 4, 0],
  "Wan'Dale Robinson": [2022, 2, 43, 0],
  "Warren Moon": [1978, 0, 0, 1],
  "Warren Sapp": [1995, 1, 12, 0],
  "Will Anderson Jr.": [2023, 1, 3, 0],
  "Will Campbell": [2025, 1, 4, 0],
  "Will Johnson": [2025, 2, 47, 0],
  "Will Levis": [2023, 2, 33, 0],
  "Xavier Legette": [2024, 1, 32, 0],
  "Xavier McKinney": [2020, 2, 36, 0],
  "Xavier Worthy": [2024, 1, 28, 0],
  "Zach Charbonnet": [2023, 2, 52, 0],
  "Zach Sieler": [2018, 7, 238, 0],
  "Zach Thomas": [1996, 5, 154, 0],
  "Zaire Franklin": [2018, 7, 235, 0],
  "Zay Flowers": [2023, 1, 22, 0],
};
for (const p of Object.values(PBYID)) {
  const d = DRAFT_ROSTER[p.name];
  if (!d) continue;
  const [year, round, pick, status] = d;
  p.draft = status === 1 ? "Undrafted · " + year : "Drafted " + year + (status === 2 ? " (supplemental)" : "") + (round ? " · Rd " + round + (pick ? ", Pick " + pick : "") : "");
}
interface PotwData { retainedLineup?: boolean; source?: string; season?: number; seasonType?: number; nflWeek?: number; week: string | number; asOf: string; players: string[]; chase: string[]; pastChase: string[]; reasons?: Record<string, string>; chaseAnchors?: Record<string, number> }
// POTW-DATA-BEGIN
const POTW_BUNDLED: PotwData = {"week":"2026 Week 17","season":2026,"seasonType":2,"nflWeek":17,"asOf":"2027-01-01","players":["SEA-Kenneth Walker III","CHI-D'Andre Swift","BUF-Josh Allen","SF-Brock Purdy","LV-Brock Bowers","ATL-Bijan Robinson","NE-Drake Maye","CAR-Tetairoa McMillan","PIT-Jaylen Warren","DET-Jahmyr Gibbs","HOU-C.J. Stroud","CHI-Caleb Williams","CIN-Joe Burrow","ATL-Michael Penix Jr.","CIN-Tee Higgins","GB-Jordan Love","PIT-T.J. Watt","TB-Lavonte David","PIT-Jalen Ramsey","KC-Chris Jones"],"chase":["BAL-Derrick Henry","WAS-Jayden Daniels","LAR-Puka Nacua"],"pastChase":["BAL-Derrick Henry","WAS-Jayden Daniels","LAR-Puka Nacua"],"reasons":{},"retainedLineup":true};
// POTW-DATA-END
let livePotw: PotwData = POTW_BUNDLED;
const potwAnchors = new Map<string, number>();
const validPotwAnchor = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
let potwRevisionGlobal = 0;
let potwFixedValues = false;
function withFixedPotwValues<T>(fn: () => T): T {
  if (potwFixedValues) return fn();
  potwFixedValues = true;
  try { return fn(); } finally { potwFixedValues = false; }
}
function resolvePotwEntry(x: unknown): Player | undefined {
  let key: unknown = x;
  if (x && typeof x === "object" && !Array.isArray(x)) {
    const o = x as Record<string, unknown>;
    key = typeof o.id === "string" ? o.id : o.name;
  }
  if (typeof key !== "string") return undefined;
  return PLAYERS.find((p) => p.id === key) ?? PLAYERS.find((p) => p.name === key);
}
function resolvePotwList(list: unknown[]): Player[] {
  const out: Player[] = [];
  for (const x of list) {
    const p = resolvePotwEntry(x);
    if (p && !out.some((q) => q.id === p.id)) out.push(p);
  }
  return out;
}
// Players of the Week: standout performers named weekly award winners in the 2026 season (NFL.com / Pro-Football-Reference). Any pack can pull one at a very rare rate; the POTW pack draws from this list too.
const POTW_NAMES = POTW_BUNDLED.players.slice();
const POTW_PLAYERS: Player[] = resolvePotwList(POTW_NAMES);
// Regular cards of current Players of the Week share a boosted weight. Chase cards are not boosted.
const POTW_WEIGHT = 2.5;
const potwWeight = (p: Player, id?: PackId): number =>
  id !== "potw" && (POTW_BOOST_NAMES.has(p.name)) ? POTW_WEIGHT : 1;
// 2.79.00: spread paid-pack draws across different card values.
// [flattening exponent, value tilt, boost for cards slightly above the pack price]
type PlayerWeightMode = [number, number, number];
const PLAYER_WEIGHT_MODES: Record<string, Partial<Record<RarityId, PlayerWeightMode>>> = {"standard":{"base":[0.35,1.5,1],"silver":[0.35,1.5,1],"holo":[0.5,1.0,1],"kings":[0.5,1.0,1],"walls":[0.5,1.0,1],"phenom":[0.5,1.0,1],"gold":[0.4,1.0,1],"mosaic":[0.5,1.0,1],"patch":[0.5,1.0,1],"downtown":[0.5,1.0,1],"black":[0.5,1.0,1]},"potw":{"silver":[0.35,2.25,1],"holo":[0.5,0.0,1],"phenom":[0.5,0.0,1],"gold":[0.4,0.0,1],"mosaic":[0.5,0.0,1],"patch":[0.5,0.0,1],"downtown":[0.5,0.0,1],"black":[0.5,0.0,1]},"rookie":{"base":[0.35,5.16273,1],"silver":[0.35,5.16273,1],"holo":[0.5,1.16273,1],"kings":[0.5,1.10577,1],"walls":[0.5,1.10577,1],"phenom":[0.5,1.0,1],"gold":[0.4,1.16273,1],"mosaic":[0.5,1.10577,1],"patch":[0.5,1.0,1],"downtown":[0.5,1.0,1],"black":[0.5,1.0,1]},"stars":{"base":[0.35,5.0,1],"silver":[0.35,5.0,1],"holo":[0.5,1.0,1],"kings":[0.5,1.0,1],"walls":[0.5,1.0,1],"phenom":[0.5,1.0,1],"gold":[0.4,1.0,1],"mosaic":[0.5,1.0,1],"patch":[0.5,1.0,1],"downtown":[0.5,1.0,1],"black":[0.5,1.0,1]},"season":{"base":[0.35,2.5,1],"silver":[0.35,2.5,1],"holo":[0.5,0.5,1],"kings":[0.5,0.5,1],"walls":[0.5,0.5,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.5,1],"mosaic":[0.5,0.5,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"boom":{"base":[0.35,1.40188,1],"silver":[0.35,1.40188,1],"holo":[0.5,0.90188,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.90188,1],"mosaic":[0.5,0.76122,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"dyn1":{"base":[0.35,2.62129,1],"silver":[0.35,2.62129,1],"holo":[0.5,0.62129,1],"kings":[0.5,0.57884,1],"walls":[0.5,0.57884,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.62129,1],"mosaic":[0.5,0.57884,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"dyn2":{"base":[0.35,4.38175,1],"silver":[0.35,4.38175,1],"holo":[0.5,1.38175,1],"kings":[0.5,1.24814,1],"walls":[0.5,1.24814,1],"phenom":[0.5,1,1],"gold":[0.4,1.38175,1],"mosaic":[0.5,1.24814,1],"patch":[0.5,1,1],"downtown":[0.5,1,1],"black":[0.5,1,1]},"dyn3":{"base":[0.35,5.33695,3],"silver":[0.35,5.33695,3],"holo":[0.5,1.33695,1],"kings":[0.5,1.21902,1],"walls":[0.5,1.21902,1],"phenom":[0.5,1,1],"gold":[0.4,1.33695,3],"mosaic":[0.5,1.21902,1],"patch":[0.5,1,1],"downtown":[0.5,1,1],"black":[0.5,1,1]},"dyn4":{"base":[0.35,4.37003,1],"silver":[0.35,4.37003,1],"holo":[0.5,1.37003,1],"kings":[0.5,1.24052,1],"walls":[0.5,1.24052,1],"phenom":[0.5,1,1],"gold":[0.4,1.37003,1],"mosaic":[0.5,1.24052,1],"patch":[0.5,1,1],"downtown":[0.5,1,1],"black":[0.5,1,1]},"dyn5":{"base":[0.35,4.53473,1],"silver":[0.35,4.53473,1],"holo":[0.5,1.53473,1],"kings":[0.5,1.34758,1],"walls":[0.5,1.34758,1],"phenom":[0.5,1,1],"gold":[0.4,1.53473,1],"mosaic":[0.5,1.34758,1],"patch":[0.5,1,1],"downtown":[0.5,1,1],"black":[0.5,1,1]},"dyn6":{"base":[0.35,2.87356,1],"silver":[0.35,2.87356,1],"holo":[0.5,1.37356,1],"kings":[0.5,1.067815,1],"walls":[0.5,1.067815,1],"phenom":[0.5,0.5,1],"gold":[0.4,1.37356,1],"mosaic":[0.5,1.067815,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"dyn7":{"base":[0.35,4.20204,3],"silver":[0.35,4.20204,3],"holo":[0.5,3.20204,1],"kings":[0.5,2.43132,1],"walls":[0.5,2.43132,1],"phenom":[0.5,1,1],"gold":[0.4,3.20204,3],"mosaic":[0.5,2.43132,1],"patch":[0.5,1,1],"downtown":[0.5,1,1],"black":[0.5,1,1]},"dyn8":{"base":[0.35,2.57279,1],"silver":[0.35,2.57279,1],"holo":[0.5,2.57279,1],"kings":[0.5,1.67231,1],"walls":[0.5,1.67231,1],"phenom":[0.5,0,1],"gold":[0.4,2.57279,1],"mosaic":[0.5,1.67231,1],"patch":[0.5,0,1],"downtown":[0.5,0,1],"black":[0.5,0,1]},"dyn9":{"base":[0.35,3.19265,1],"silver":[0.35,3.19265,1],"holo":[0.5,3.19265,1],"kings":[0.5,2.07523,1],"walls":[0.5,2.07523,1],"phenom":[0.5,0,1],"gold":[0.4,3.19265,1],"mosaic":[0.5,2.07523,1],"patch":[0.5,0,1],"downtown":[0.5,0,1],"black":[0.5,0,1]},"dyn10":{"base":[0.35,3.5,1],"silver":[0.35,3.5,1],"holo":[0.5,3.5,1],"kings":[0.5,2.275,1],"walls":[0.5,2.275,1],"phenom":[0.5,0,1],"gold":[0.4,3.5,1],"mosaic":[0.5,2.275,1],"patch":[0.5,0,1],"downtown":[0.5,0,1],"black":[0.5,0,1]},"legends":{"base":[0.35,1.370425,1],"silver":[0.35,1.370425,1],"holo":[0.5,0.870425,1],"kings":[0.5,0.740775,1],"walls":[0.5,0.740775,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.870425,1],"mosaic":[0.5,0.740775,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"season-superbowl":{"base":[0.35,3.0,1],"silver":[0.35,3.0,1],"holo":[0.5,0.5,1],"kings":[0.5,0.5,1],"walls":[0.5,0.5,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.5,1],"mosaic":[0.5,0.5,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"season-rookies":{"base":[0.35,2.5,1],"silver":[0.35,2.5,1],"holo":[0.5,0.5,1],"kings":[0.5,0.5,1],"walls":[0.5,0.5,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.5,1],"mosaic":[0.5,0.5,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"season-halloween":{"base":[0.35,2.5,1],"silver":[0.35,2.5,1],"holo":[0.5,0.5,1],"kings":[0.5,0.5,1],"walls":[0.5,0.5,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.5,1],"mosaic":[0.5,0.5,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]},"season-thanksgiving":{"base":[0.35,2.5,1],"silver":[0.35,2.5,1],"holo":[0.5,0.5,1],"kings":[0.5,0.5,1],"walls":[0.5,0.5,1],"phenom":[0.5,0.5,1],"gold":[0.4,0.5,1],"mosaic":[0.5,0.5,1],"patch":[0.5,0.5,1],"downtown":[0.5,0.5,1],"black":[0.5,0.5,1]}};
let playerWeightCache = new Map<string, Map<string, number>>();
let playerWeightContext: unknown[] = [];
const basePlayerDrawWeight = (p: Player, id: PackId | undefined, r: RarityId): number => {
  const weight = potwWeight(p, id);
  if (!id || id === "free") return weight;
  const seasonKey = id + "|" + r;
  let mode: PlayerWeightMode | undefined;
  if (id === "season") {
    mode = (PLAYER_WEIGHT_MODES["season-" + seasonOf()] ?? PLAYER_WEIGHT_MODES.season ?? {})[r];
  } else {
    mode = (PLAYER_WEIGHT_MODES[isRebirthPack(id) ? "dyn" + Math.min(10, dynastyTier()) : id] ?? {})[r];
  }
  if (!mode) return weight;
  const day = marketDay(), coin = liveBoosts.coinSells > 0;
  const season = seasonOf();
  if (playerWeightContext[0] !== liveMarket || playerWeightContext[1] !== day || playerWeightContext[2] !== coin || playerWeightContext[3] !== liveRebirth || playerWeightContext[4] !== season) {
    playerWeightCache = new Map<string, Map<string, number>>();
    playerWeightContext = [liveMarket, day, coin, liveRebirth, season];
  }
  let cached = playerWeightCache.get(seasonKey);
  if (!cached) {
    const pool = rpool(id, r);
    const groups = new Map<number, number>();
    const vals = new Map<string, number>();
    let total = 0;
    for (const x of pool) {
      const v = previewSell(x, r, id), w = potwWeight(x, id);
      vals.set(x.id, v);
      groups.set(v, (groups.get(v) ?? 0) + w);
      total += w;
    }
    const [alpha, tilt, boost] = mode;
    const min = groups.size ? Math.min(...Array.from(groups.keys())) : 0;
    const price = packPrice(id);
    cached = new Map<string, number>();
    for (const x of pool) {
      const v = vals.get(x.id) as number;
      const group = groups.get(v) as number;
      const spread = Math.pow(group / Math.max(1, total), alpha) / Math.max(1e-12, group);
      const factor = Math.exp(-tilt * (v - min) / price) * (v > price && v <= price * 1.6 ? boost : 1);
      cached.set(x.id, potwWeight(x, id) * spread * factor * Math.max(1, total));
    }
    playerWeightCache.set(seasonKey, cached);
  }
  return cached.get(p.id) ?? weight;
};
// 2.80.00: Autographs favor lower-value players slightly more, funding the restored chase odds.
const AUTO_TILTS: Record<string, number> = {"rookie":0.04882,"boom":0.241125,"dyn1":0.072775,"dyn2":0.22905,"dyn3":0.20217,"dyn4":0.22202,"dyn5":0.32084,"dyn6":0.524135,"dyn7":1.32122,"dyn8":1.54368,"dyn9":1.91559,"dyn10":2,"legends":0.222255};
const autoPreviewCache = new Map<string, number>();
let autoWeightContext: unknown[] = [];
const playerDrawWeight = (p: Player, id: PackId | undefined, r: RarityId): number => {
  const weight = basePlayerDrawWeight(p, id, r);
  if (!id || id === "free" || r !== "auto") return weight;
  const key = id === "season" ? (AUTO_TILTS["season-" + seasonOf()] !== undefined ? "season-" + seasonOf() : "season") : isRebirthPack(id) ? "dyn" + Math.min(10, dynastyTier()) : id;
  const tilt = AUTO_TILTS[key] ?? 0;
  if (tilt <= 0) return weight;
  const day = marketDay(), coin = liveBoosts.coinSells > 0, season = seasonOf();
  if (autoWeightContext[0] !== liveMarket || autoWeightContext[1] !== day || autoWeightContext[2] !== coin || autoWeightContext[3] !== liveRebirth || autoWeightContext[4] !== season) {
    autoPreviewCache.clear();
    autoWeightContext = [liveMarket, day, coin, liveRebirth, season];
  }
  const ck = key + "|" + p.id;
  let factor = autoPreviewCache.get(ck);
  if (factor === undefined) {
    factor = Math.exp(-tilt * previewSell(p, "auto", id) / packPrice(id));
    autoPreviewCache.set(ck, factor);
  }
  return weight * factor;
};
const POTW_BOOST_NAMES = new Set(POTW_PLAYERS.map((p) => p.name));
function weightedPick<T>(list: T[], weight: (x: T) => number): T | undefined {
  let total = 0;
  let weighted = false;
  for (const x of list) { const w = weight(x); total += w; if (w !== 1) weighted = true; }
  if (!weighted) return list[Math.floor(Math.random() * list.length)];
  let roll = Math.random() * total;
  for (const x of list) { roll -= weight(x); if (roll < 0) return x; }
  return list[list.length - 1];
}
function weightedAverage<T>(list: T[], weight: (x: T) => number, value: (x: T) => number): number {
  let total = 0, sum = 0;
  for (const x of list) { const w = weight(x); total += w; sum += w * value(x); }
  return sum / total;
}
const eligiblePotwCache = new Map<string, Player[]>();
const eligiblePotwPlayers = (id: PackId): Player[] => {
  if (id === "legends") return [];
  if (id === "free" || id === "standard" || id === "boom" || id === "potw") return POTW_PLAYERS;
  const key = id + "|" + (id === "season" ? seasonOf() : isRebirthPack(id) ? dynastyMinOvr() : "");
  const hit = eligiblePotwCache.get(key);
  if (hit) return hit;
  const allowed = new Set(poolOf(id).map((p) => p.name));
  const result = POTW_PLAYERS.filter((p) => allowed.has(p.name));
  eligiblePotwCache.set(key, result);
  return result;
};
const playerOf = (id: string): Player => PBYID[id] ?? (PLAYERS[0] as Player);
const isDal = (c: Card): boolean => playerOf(c.playerId).team.abbr === "DAL";

// Chase cards: named true one-of-ones in each home pack. On a 1/1 roll there is a CHASE_SHARE chance the 1/1 is one of the pack's chase players (while any are unpulled); otherwise it is a regular 1/1. The Standard pack draws from every player; its only chase 1/1s are the POTW chase cards.
const CHASE_SHARE = 0.12;
const CHASE_SHARES: Record<string, number> = {"standard":0.01672357327,"potw":0.06632949175,"rookie":0.064757519067,"stars":0.060134701732,"season":0.066327658634,"boom":0.093955527717,"dyn1":0.065320341843,"dyn2":0.073033422935,"dyn3":0.076387941618,"dyn4":0.06534390634,"dyn5":0.065691432742,"dyn6":0.066758459549,"dyn7":0.066878128941,"dyn8":0.066979236437,"dyn9":0.067065789904,"dyn10":0.067140720847,"legends":0.065838563841,"season-superbowl":0.06,"season-rookies":0.066139996326,"season-halloween":0.069290732365,"season-thanksgiving":0.074004029108};
const previousChaseShareOf = (id: PackId, rebirth = liveRebirth): number => {
  if (id === "free") return CHASE_SHARE;
  const key = isRebirthPack(id) ? "dyn" + Math.min(10, dynastyTier(rebirth)) : id;
  if (id === "season") return CHASE_SHARES["season-" + seasonOf()] ?? CHASE_SHARES.season ?? CHASE_SHARE;
  return CHASE_SHARES[key] ?? CHASE_SHARE;
};
// Every new card in the super slot is a ★ Chase 1/1.
const chaseShareOf: (id: PackId, rebirth?: number) => number = () => 1;

const poolOf = (id: PackId): Player[] => {
  if (id === "season") return currentSeasonPlayers();
  if (id === "standard" || id === "potw" || id === "boom") return PLAYERS;
  if (id === "free") {
    const seen = new Set<string>(), out: Player[] = [];
    for (const p of PLAYERS.concat(currentSeasonPlayers())) { if (!seen.has(p.id)) { seen.add(p.id); out.push(p); } }
    return out;
  }
  if (isRebirthPack(id)) return rebirthPoolOf(id);
  return PLAYERS.filter((p) => p.packId === id);
};
const rbPoolCache: Partial<Record<PackId, Player[]>> = {};
function rebirthPoolOf(id: PackId): Player[] {
  const hit = rbPoolCache[id];
  if (hit) return hit;
  void id;
  const min = dynastyMinOvr();
  const k = ("dyn" + min) as PackId;
  const hit2 = rbPoolCache[k];
  if (hit2) return hit2;
  return (rbPoolCache[k] = PLAYERS.filter((p) => ratingOf(p) >= min));
}
const valuePoolOf = (id: PackId): Player[] => (id === "season" || id === "free" ? (id === "free" ? PLAYERS.concat(SEASON_PLAYERS) : SEASON_PLAYERS) : poolOf(id));
// Insert sets: Gridiron Kings are the top quarterbacks and Defensive Walls the top defenders, drawn from that pack's pool. Rookie Phenoms are the best young Rising Stars players; they mainly drop in the Rising Stars pack and are a 0.01% sliver in every other pack.
const INSERT_POOL: Partial<Record<RarityId, (p: Player) => boolean>> = {
  kings: (p) => p.pos === "QB" && ratingOf(p) >= 75,
  walls: (p) => ["DE", "DT", "LB", "CB", "S"].includes(p.pos) && ratingOf(p) >= 82,
  phenom: (p) => p.packId === "rookie" && ratingOf(p) >= 80,
};
const poolCache: Record<string, Player[]> = {};
const rpool = (id: PackId, r: RarityId, allSeasons = false): Player[] => {
  if (r === "potw") return POTW_PLAYERS;
  if (r === "phenom") {
    const k = "phenom|all";
    return poolCache[k] ?? (poolCache[k] = PLAYERS.filter((p) => p.packId === "rookie" && ratingOf(p) >= 80));
  }
  const base = allSeasons ? valuePoolOf(id) : poolOf(id);
  const f = INSERT_POOL[r];
  if (!f) return base;
  const k = id + "|" + r + (allSeasons ? "|all" : "");
  return poolCache[k] ?? (poolCache[k] = base.filter(f));
};
const CHASE_NAMES: Record<HomeId, string[]> = { rookie: ["Caleb Williams", "Travis Hunter", "Cam Ward", "Ashton Jeanty", "Drake Maye", "Marvin Harrison Jr."], stars: ["Patrick Mahomes", "Josh Allen", "Lamar Jackson", "Joe Burrow", "Bijan Robinson", "Justin Jefferson"], legends: ["Tom Brady", "Jerry Rice", "Ray Lewis", "Jim Brown", "Walter Payton", "Emmitt Smith"] };
const LEGACY_CHASE_NAMES: Record<HomeId, string[]> = { rookie: [], stars: ["Ja'Marr Chase"], legends: [] };
const CHASE: Record<HomeId, Player[]> = { rookie: [], stars: [], legends: [] };
for (const h of HOME) CHASE[h] = PLAYERS.filter((p) => p.packId === h && CHASE_NAMES[h].includes(p.name));
const HOME_CHASE_IDS = new Set(([] as Player[]).concat(...HOME.map((h) => CHASE[h])).map((p) => p.id));
const LEGACY_HOME_CHASE: Player[] = ([] as Player[]).concat(...HOME.map((h) => PLAYERS.filter((p) => p.packId === h && LEGACY_CHASE_NAMES[h].includes(p.name))));
const LEGACY_HOME_CHASE_IDS = new Set(LEGACY_HOME_CHASE.map((p) => p.id));
// POTW pack chase 1/1s: current NFL players known for big Player of the Week-style seasons, and not already a chase card in another pack.
const POTW_CHASE_NAMES = POTW_BUNDLED.chase.slice();
const POTW_CHASE: Player[] = resolvePotwList(POTW_CHASE_NAMES);
// Current and historical POTW chase players. Only POTW_CHASE is used for new chase draws.
const POTW_CHASE_IDS = new Set(POTW_CHASE.concat(resolvePotwList(POTW_BUNDLED.pastChase)).map((p) => p.id));
const ORIGINAL_POTW_CHASE: Player[] = POTW_CHASE.slice();
const ORIGINAL_POTW_CHASE_IDS = new Set(POTW_CHASE_IDS);
const CHASE_IDS = new Set(([] as string[]).concat(Array.from(HOME_CHASE_IDS), Array.from(SEASON_CHASE_IDS), Array.from(POTW_CHASE_IDS)));
const ALL_CHASE: Player[] = ([] as Player[]).concat(...HOME.map((h) => CHASE[h]));
// Exclusive Rebirth chase 1/1s. Milestone 3 and 5 unlock a set of current NFL stars who are not already chases elsewhere. They only drop in Rebirth packs.
const RB_CHASE_NAMES: Record<number, string[]> = { 3: ["Jahmyr Gibbs", "Dak Prescott", "Malik Nabers"], 5: ["Patrick Surtain II", "Fred Warner", "Brock Bowers"] };
const LEGACY_RB_CHASE_NAMES: Record<number, string[]> = { 3: ["Christian McCaffrey", "Justin Herbert", "A.J. Brown"], 5: ["Travis Kelce", "T.J. Watt", "George Kittle"] };
const RB_CHASE_AT: Record<string, number> = {};
const RB_CHASE: Player[] = [];
for (const at of Object.keys(RB_CHASE_NAMES).map(Number)) {
  for (const n of RB_CHASE_NAMES[at] ?? []) {
    const pl = PLAYERS.find((p) => p.name === n);
    if (!pl || CHASE_IDS.has(pl.id)) continue;
    RB_CHASE.push(pl);
    RB_CHASE_AT[pl.id] = at;
  }
}
const RB_CHASE_IDS = new Set(RB_CHASE.map((p) => p.id));
const LEGACY_RB_CHASE: Player[] = [];
const LEGACY_RB_CHASE_AT: Record<string, number> = {};
for (const at of Object.keys(LEGACY_RB_CHASE_NAMES).map(Number)) {
  for (const n of LEGACY_RB_CHASE_NAMES[at] ?? []) {
    const pl = PLAYERS.find((p) => p.name === n);
    if (!pl || CHASE_IDS.has(pl.id) || RB_CHASE_IDS.has(pl.id)) continue;
    LEGACY_RB_CHASE.push(pl);
    LEGACY_RB_CHASE_AT[pl.id] = at;
  }
}
const LEGACY_RB_CHASE_IDS = new Set(LEGACY_RB_CHASE.map((p) => p.id));
const rebirthChaseUnlockAt = (playerId: string): number => RB_CHASE_AT[playerId] ?? LEGACY_RB_CHASE_AT[playerId] ?? 99;
const isRebirthChaseUnlocked = (playerId: string, rebirth = liveRebirth): boolean => rebirth >= rebirthChaseUnlockAt(playerId);
const unlockedRebirthChases = (rebirth = liveRebirth): Player[] => RB_CHASE.filter((p) => isRebirthChaseUnlocked(p.id, rebirth));
// The Free Pack can still pull home/POTW/season chases, but chase lists never show a Free Pack section — each card is listed only under its home pack.
const chaseOf = (id: PackId): Player[] => (id === "season" ? SEASON_CHASE[seasonOf()] : id === "free" || id === "standard" ? [] : id === "potw" ? POTW_CHASE : isRebirthPack(id) ? unlockedRebirthChases() : (id === "boom" ? [] : (CHASE[id as HomeId] ?? [])));
// Boom or Bust (and the Free Pack) can hit a chase 1/1: Boom draws from the home chase players; the Free Pack can hit any home, POTW, or this season's chase, at the same CHASE_SHARE. Rebirth chases stay exclusive to Rebirth packs.
const baseChaseDraw = (id: PackId): Player[] => (id === "boom" ? ALL_CHASE : chaseOf(id));
// Former POTW pack chase 1/1s drop in every pack, with the same weight as other chase cards.
// Existing chases keep their team slot; Season is exempt from the one-chase-per-team rule.
function addPotwChases(id: PackId, base: Player[]): Player[] {
  if (id === "potw" || id === "free") return base;
  const out = base.slice();
  for (const p of POTW_CHASE) {
    if (out.some((x) => x.id === p.id)) continue;
    if (id !== "season" && out.some((x) => x.team.abbr === p.team.abbr)) continue;
    out.push(p);
  }
  return out;
}
const chaseDraw = (id: PackId): Player[] => addPotwChases(id, baseChaseDraw(id));
const isRebirthChaseCard = (c: Card): boolean => c.rarity === "super" && (RB_CHASE_IDS.has(c.playerId) || LEGACY_RB_CHASE_IDS.has(c.playerId)) && (isRebirthPack(c.packId) || (c.via != null && isRebirthPack(c.via)));
// 2.83.00: owning every current Rebirth chase card advances two levels.
// Dynasty tiers top out at 10; normal single Rebirths beyond 10 remain available.
const DOUBLE_REBIRTH_MAX = 10;
function ownedRebirthChaseCount(cards: readonly Card[]): number {
  const owned = new Set(cards.filter((c) => isRebirthChaseCard(c) && RB_CHASE_IDS.has(c.playerId)).map((c) => c.playerId));
  return RB_CHASE.filter((p) => owned.has(p.id)).length;
}
function nextRebirthLevel(level: number, cards: readonly Card[]): number {
  const full = RB_CHASE.length > 0 && ownedRebirthChaseCount(cards) === RB_CHASE.length;
  if (!full || level >= DOUBLE_REBIRTH_MAX) return level + 1;
  return Math.min(DOUBLE_REBIRTH_MAX, level + 2);
}
function otherFixedChase(id: string): boolean {
  return HOME_CHASE_IDS.has(id) || LEGACY_HOME_CHASE_IDS.has(id) || SEASON_CHASE_IDS.has(id) || RB_CHASE_IDS.has(id) || LEGACY_RB_CHASE_IDS.has(id);
}
function rememberPotwChase(id: string): void {
  if (otherFixedChase(id)) return;
  POTW_CHASE_IDS.add(id);
  CHASE_IDS.add(id);
}
function activePotwChaseIds(): Set<string> { return potwFixedValues ? ORIGINAL_POTW_CHASE_IDS : POTW_CHASE_IDS; }
function activeChaseIds(id: string): boolean {
  if (!potwFixedValues) return CHASE_IDS.has(id);
  return HOME_CHASE_IDS.has(id) || SEASON_CHASE_IDS.has(id) || ORIGINAL_POTW_CHASE_IDS.has(id);
}
const isPotwChaseCard = (c: Card): boolean => {
  if (c.rarity !== "super") return false;
  if (potwFixedValues) return ORIGINAL_POTW_CHASE_IDS.has(c.playerId);
  if (c.pc === 1 && !otherFixedChase(c.playerId)) return true;
  if (c.pc === 0) return false;
  return POTW_CHASE_IDS.has(c.playerId);
};
const isChaseCard = (c: Card): boolean => {
  if (c.rarity !== "super") return false;
  if (c.pc === 0 && !potwFixedValues) {
    return HOME_CHASE_IDS.has(c.playerId) || SEASON_CHASE_IDS.has(c.playerId) || ORIGINAL_POTW_CHASE_IDS.has(c.playerId) || LEGACY_HOME_CHASE_IDS.has(c.playerId) || isRebirthChaseCard(c);
  }
  return HOME_CHASE_IDS.has(c.playerId) || SEASON_CHASE_IDS.has(c.playerId) || isPotwChaseCard(c) || LEGACY_HOME_CHASE_IDS.has(c.playerId) || isRebirthChaseCard(c);
};
const isIns = (r: RarityId): boolean => r === "kings" || r === "walls" || r === "phenom";
// 2.67.00: Rookie Auto replaces a share of Autograph pulls, but only when the pulled player is a current 2026 rookie.
const ROOKIE_AUTO_SHARE = 0.4;
// 2.68.00: Rookie Auto only drops in packs that contain 2026 rookies, and its chance rises with pack quality:
// Free < Standard < Rising Stars < Boom or Bust. The share of a rookie Autograph that becomes a Rookie Auto is set per pack.
const ROOKIE_AUTO_RATE: Partial<Record<PackId, number>> = { free: 0.3, standard: 0.5, rookie: 0, stars: 0, boom: 0.55 };
// 2.84.00: Rising Stars and Stars have a dedicated Rookie Auto chance, using 2026 rookies.
const directRookieAuto = (id: PackId): boolean => id === "rookie" || id === "stars";
let directRookiePool: Player[] | null = null;
const directRookiePlayers = (): Player[] => directRookiePool ?? (directRookiePool = PLAYERS.filter((p) => CLASS_2026_IDS.rookie.has(p.id)));
const rookieAutoRate = (id: PackId): number => ROOKIE_AUTO_RATE[id] ?? ROOKIE_AUTO_SHARE;
const rookieAutoOf = (player: Player, rarity: RarityId, pack: PackId): RarityId => (rarity === "auto" && CLASS_2026_IDS.rookie.has(player.id) && Math.random() < rookieAutoRate(pack) ? "rauto" : rarity);
// Pull chance (percent) of a card's rarity in the pack it came from; a named chase 1/1 gets its own, smaller chance.
const pullChance = (c: Card): number => {
  if (c.rarity === "super" && !isChaseCard(c)) return 0;
  const actual = c.packId === "free" ? "free" : sourceOf(c);
  const id = isChaseCard(c) && isPotwChaseCard(c) && actual !== "potw" && actual !== "free" ? actual : originPack(c);
  const base = packTenths(isChaseCard(c) && isPotwChaseCard(c) && actual === "free" ? "free" : id, c.rarity) / 10;
  if (isChaseCard(c)) {
    const list = actual === "free" && isPotwChaseCard(c) ? freeSuperPools(new Set()).chase.map((x) => x.player) : chaseDraw(id);
    return (base * chaseShareOf(actual === "free" && isPotwChaseCard(c) ? "free" : id)) / Math.max(1, list.length);
  }
  return base;
};
// Share of a pack's Autograph pulls that become Rookie Autos (weighted like the draw).
const rookieAutoShareOf = (id: PackId): number => {
  let pool: Player[];
  if (id === "free") pool = drawsForFree("auto").map((x) => x.player);
  else pool = rpool(id, "auto");
  const total = pool.reduce((n, p) => n + playerDrawWeight(p, id, "auto"), 0);
  const rook = pool.filter((p) => CLASS_2026_IDS.rookie.has(p.id)).reduce((n, p) => n + playerDrawWeight(p, id, "auto"), 0);
  return total > 0 ? rookieAutoRate(id) * rook / total : 0;
};
const rarityPct = (c: Card): number => {
  if (c.rarity === "super" && !isChaseCard(c)) return 0;
  if (c.rarity === "rauto") {
    const id = originPack(c);
    return (packTenths(id, "rauto") + packTenths(id, "auto") * rookieAutoRate(id)) / 10;
  }
  const pct = packTenths(originPack(c), c.rarity) / 10;
  return pct;
};
// Chance (percent) of pulling this exact card from one pack: its rarity chance split over the players that can fill it.
const exactChance = (c: Card): number => {
  if (c.rarity === "rauto") {
    const id = originPack(c);
    if (directRookieAuto(id)) {
      const pool = directRookiePlayers();
      if (!pool.some((p) => p.id === c.playerId)) return 0;
      const total = pool.reduce((n, p) => n + playerDrawWeight(p, id, "rauto"), 0);
      return packTenths(id, "rauto") / 10 * playerDrawWeight(playerOf(c.playerId), id, "rauto") / Math.max(1e-12, total);
    }
    return exactChanceRaw({ ...c, rarity: "auto" }) * rookieAutoRate(id);
  }
  if (c.rarity === "auto" && CLASS_2026_IDS.rookie.has(c.playerId)) return exactChanceRaw({ ...c, rarity: "auto" }) * (1 - rookieAutoRate(originPack(c)));
  return exactChanceRaw(c);
};
const exactChanceRaw = (c: Card): number => {
  if (c.rarity === "super" && !isChaseCard(c)) return 0;
  if (isChaseCard(c)) return pullChance(c);
  const pl = playerOf(c.playerId);
  if (c.packId === "free") {
    const pulls = c.rarity === "super" ? freeSuperPools(new Set()).reg : drawsForFree(c.rarity);
    const n = pulls.filter((x) => x.player.id === c.playerId && (!c.via || x.via === c.via)).length;
    const share = c.rarity === "super" ? 1 - CHASE_SHARE : 1;
    const total = pulls.reduce((sum, x) => sum + potwWeight(x.player), 0);
    return (rarityPct(c) * share * n * potwWeight(pl)) / Math.max(1, total);
  }
  const regShare = (): number => {
    const pool = rpool(c.packId, c.rarity);
    const reg = c.rarity === "super" ? pool.filter((p) => !CHASE_IDS.has(p.id)) : pool;
    const total = reg.reduce((sum, p) => sum + playerDrawWeight(p, c.packId, c.rarity), 0);
    return playerDrawWeight(pl, c.packId, c.rarity) / Math.max(1, total);
  };
  if (c.rarity === "potw" && c.packId !== "potw") {
    const original = originalPackTenths(c.packId, "potw");
    const extra = Math.max(0, packTenths(c.packId, "potw") - original);
    const eligible = eligiblePotwPlayers(c.packId);
    return (original / 10) / Math.max(1, POTW_PLAYERS.length) + (eligible.some((p) => p.id === c.playerId) ? (extra / 10) / eligible.length : 0);
  }
  if (c.rarity !== "super") return rarityPct(c) * regShare();
  return rarityPct(c) * (chaseDraw(c.packId).length > 0 ? 1 - chaseShareOf(c.packId) : 1) * regShare();
};
const potwOddsText = (id: PackId, showPotwChase = true): string => {
  const green = formatPct(packTenths(id, "potw") / 10);
  const eligible = eligiblePotwPlayers(id);
  const main = id === "legends"
    ? "Legends Pack draws retired players for its regular cards. Its original rare green Player of the Week card remains at " + green + "."
    : eligible.length > 0
      ? "Regular cards of Players of the Week that fit this pack are 2.5 times as likely as other players in the same draw. Green Player of the Week cards: " + green + "."
      : "No current Player of the Week is in this pack's regular pool. Green Player of the Week cards: " + green + ".";
  const list = id === "free" ? freeSuperPools(new Set()).chase.map((x) => x.player) : chaseDraw(id);
  const potw = list.filter((p) => POTW_CHASE_IDS.has(p.id));
  const share = potw.length / Math.max(1, list.length);
  const commonNote = id !== "free" ? " Player draws are spread across different card values. Lower-value players are more common in some packs, and every player can still be pulled. Each pack is drawn independently, with no pity timer or guaranteed hit. When opening several packs at once, the first chase card uses normal odds; after a chase card drops, further chase rolls in that same opening use 2% of normal chase odds." : " Each pack is drawn independently.";
  if (!showPotwChase) return main + commonNote;
  return main + commonNote + " POTW chase 1/1s, at normal chase odds: " + potw.map((p) => p.name).join(", ") + " (" + formatPct(chaseSlotPct(id) * share) + " per pack when all chases are unpulled).";
};
const chanceText = (c: Card): string => RB[c.rarity].short + " · " + formatPct(rarityPct(c)) + " · this card " + formatPct(exactChance(c)) + (isChaseCard(c) ? " · ★ chase" : "") + (isBust(c) ? " · bust" : "");

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function hu(seed: number, i: number): number { const x = Math.sin(seed * 0.001 + i * 12.9898) * 43758.5453; return x - Math.floor(x); }
function rm(): boolean { try { return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } }
const sp = (fast: string, slow: string): string => (rm() ? slow : fast);

// Ratings: current-season Madden-style overalls plus the four position attributes shown on the card back (Name|overall,attr1..attr4). Retired Legends use an all-time rating from their tier instead.
const RATINGS: Record<string, number[]> = Object.fromEntries("Marvin Harrison Jr.|79,93,84,80,76;Trey Benson|77,93,94,85,95;Michael Penix Jr.|75,92,84,75,84;Jalon Walker|79,81,41,86,76;Zay Flowers|87,93,88,87,79;Nate Wiggins|82,80,96,85,75;Dalton Kincaid|81,92,60,86,84;Keon Coleman|77,87,86,76,79;Bryce Young|74,87,83,73,87;Tetairoa McMillan|80,89,87,81,82;Caleb Williams|76,93,82,66,89;Rome Odunze|83,91,87,84,78;Chase Brown|80,93,95,86,86;Amarius Mims|74,78,75,91,74;Mason Graham|80,90,85,78,78;Quinshon Judkins|80,90,91,85,96;Tyler Guyton|72,76,77,85,81;James Pearce Jr.|75,72,70,76,90;Troy Franklin|76,92,85,77,74;Jonah Elliss|73,77,44,81,76;Terrion Arnold|75,74,90,72,69;Ennis Rakestraw Jr.|72,72,89,74,69;Jayden Reed|80,94,81,82,73;Edgerrin Cooper|79,83,74,89,77;Kamari Lassiter|81,84,92,81,81;Calen Bullock|74,70,65,90,77;Adonai Mitchell|73,94,81,75,66;Laiatu Latu|77,78,79,77,84;Brian Thomas Jr.|81,97,81,83,77;Travis Hunter|82,93,85,81,80;Xavier Worthy|79,99,84,79,68;Rashee Rice|84,90,95,84,87;Ashton Jeanty|83,90,92,91,92;Jack Bech|73,89,83,75,79;Ladd McConkey|84,92,89,85,69;Omarion Hampton|80,90,93,82,91;Jared Verse|88,84,81,92,89;Blake Corum|75,88,91,89,87;Chop Robinson|75,77,48,88,74;Jaylen Wright|72,93,93,84,86;J.J. McCarthy|73,91,82,67,85;Jordan Addison|84,90,91,86,74;Drake Maye|85,94,90,84,89;Will Campbell|81,84,80,87,82;Spencer Rattler|71,90,81,67,83;Kool-Aid McKinstry|75,74,90,76,72;Jaxson Dart|73,88,83,72,84;Tyrone Tracy Jr.|79,90,91,90,90;Braelon Allen|72,88,89,83,87;Olu Fashanu|75,79,78,88,75;Cooper DeJean|84,85,92,78,86;Quinyon Mitchell|87,87,94,85,86;Payton Wilson|75,85,62,92,76;Kaleb Johnson|74,88,90,92,89;Ricky Pearsall|81,92,90,79,73;Isaac Guerendo|73,92,92,84,88;Byron Murphy II|79,86,82,83,79;AJ Barner|72,85,62,78,76;Bucky Irving|87,89,91,88,92;Emeka Egbuka|80,90,85,85,79;Cam Ward|72,91,81,64,82;Tyjae Spears|79,88,91,88,95;Jer'Zhan Newton|75,85,79,79,71;Ben Sinnott|69,79,59,83,64;Michael Wilson|78,89,88,77,75;Kyle Pitts|78,85,56,90,70;Isaiah Likely|77,89,64,83,70;Ray Davis|74,88,88,86,93;Xavier Legette|74,93,80,73,71;Gervon Dexter|79,85,81,82,85;Andrei Iosivas|71,92,82,72,64;Shedeur Sanders|66,88,80,53,78;Luke Schoonmaker|69,80,64,85,66;Marvin Mims Jr.|77,92,86,79,68;Sam LaPorta|87,93,62,86,90;Luke Musgrave|70,85,61,89,65;Tank Dell|81,92,86,82,77;Anthony Richardson|69,96,77,51,91;Tank Bigsby|78,92,92,84,88;Leo Chenal|84,86,66,88,83;Michael Mayer|73,82,64,82,63;Joe Alt|85,88,85,89,88;Kyren Williams|87,86,90,83,89;Jaylen Waddle|85,97,88,81,80;Jalen Nailor|75,91,82,76,75;TreVeyon Henderson|76,91,90,86,94;Taliese Fuaga|78,73,82,93,74;Abdul Carter|81,76,52,88,82;Breece Hall|86,93,92,90,84;Jalen Carter|90,94,82,85,90;Broderick Jones|71,74,74,86,74;Brock Purdy|82,86,89,81,78;Kenneth Walker III|88,94,94,92,94;Rachaad White|80,90,92,87,89;Will Levis|69,94,80,58,80;Brian Robinson Jr.|79,88,90,80,94;Colston Loveland|72,80,61,86,64;Luther Burden III|78,92,83,76,74;Tyler Warren|83,86,62,84,88;Matthew Golden|79,95,84,79,75;Armand Membou|80,82,81,89,79;Mason Taylor|75,84,62,83,70;Mykel Williams|77,74,80,86,81;Kelvin Banks Jr.|76,81,79,86,76;Tyler Shough|68,92,79,66,84;Dillon Gabriel|68,84,81,71,83;Jalen Milroe|65,92,76,49,93;Cam Skattebo|81,85,90,87,90;RJ Harvey|77,92,94,85,88;Jayden Higgins|74,89,86,73,77;Tre Harris|72,88,82,74,74;Harold Fannin Jr.|74,84,63,82,69;Carson Schwesinger|79,86,68,87,82;Malaki Starks|75,73,72,89,71;Jahdae Barron|77,77,93,73,78;Will Johnson|78,80,89,74,84;Walter Nolen|77,87,79,79,75;Shemar Stewart|77,76,80,87,86;Nick Emmanwori|76,70,72,93,76;Luke McCaffrey|72,90,83,74,65;Mike Sainristil|78,79,90,78,73;Dallas Turner|73,80,52,90,61;Troy Fautanu|77,80,79,87,78;JC Latham|76,76,80,94,72;Theo Johnson|76,80,62,87,80;Cole Bishop|74,70,66,91,70;Tyler Nubin|74,74,68,87,78;Jalen McMillan|74,90,82,77,71;Brenton Strange|77,86,64,83,79;Jack Campbell|86,92,68,85,87;Josh Downs|80,90,90,80,69;Christian Watson|78,96,85,78,69;Brian Branch|90,88,74,88,90;Jaylen Warren|81,90,94,80,92;Zach Charbonnet|78,88,89,82,95;Dontayvion Wicks|75,89,82,78,73;Kyler Murray|79,90,83,71,92;Trey McBride|94,98,62,87,97;Bijan Robinson|94,91,92,92,93;Drake London|91,88,97,84,91;Lamar Jackson|98,93,93,95,96;Derrick Henry|96,93,87,83,91;Josh Allen|99,98,92,96,88;James Cook|92,92,93,94,90;Derrick Brown|96,98,95,86,97;Chuba Hubbard|84,92,92,88,90;DJ Moore|85,91,91,81,85;Montez Sweat|82,79,84,80,88;Joe Burrow|96,88,97,98,84;Ja'Marr Chase|99,95,98,97,97;Myles Garrett|99,96,96,96,87;Denzel Ward|92,89,93,93,92;Dak Prescott|91,92,91,94,84;CeeDee Lamb|95,90,93,95,98;Bo Nix|80,93,86,80,88;Patrick Surtain II|97,96,94,97,98;Jahmyr Gibbs|97,96,95,93,97;Amon-Ra St. Brown|96,90,99,94,90;Jordan Love|86,92,89,87,84;Micah Parsons|98,94,81,89,90;C.J. Stroud|78,91,86,77,82;Nico Collins|88,94,96,87,92;Jonathan Taylor|95,94,94,86,95;DeForest Buckner|91,90,90,89,94;Trevor Lawrence|77,92,83,73,88;Josh Hines-Allen|89,86,81,83,88;Patrick Mahomes|97,97,92,97,85;Travis Kelce|92,93,65,82,96;Maxx Crosby|97,93,92,88,86;Brock Bowers|91,96,61,89,92;Justin Herbert|90,96,89,92,86;Derwin James|93,84,79,90,95;Matthew Stafford|92,95,92,95,78;Puka Nacua|94,93,96,91,86;Jameson Williams|82,98,84,79,73;De'Von Achane|86,96,96,91,92;Justin Jefferson|99,91,96,98,99;Aaron Jones|82,89,92,91,86;Stefon Diggs|89,91,92,88,88;Christian Gonzalez|96,89,96,97,97;Alvin Kamara|82,88,92,87,91;Chris Olave|85,93,94,85,83;Malik Nabers|88,96,87,86,78;Dexter Lawrence|97,99,96,91,96;Garrett Wilson|87,92,92,85,78;Sauce Gardner|93,93,93,94,91;Jalen Hurts|87,86,89,89,89;Saquon Barkley|99,95,94,95,97;T.J. Watt|96,96,62,83,98;DK Metcalf|86,95,89,83,89;Christian McCaffrey|91,90,93,94,92;Nick Bosa|95,96,91,94,80;Jaxon Smith-Njigba|91,91,97,92,84;Devon Witherspoon|88,84,91,89,85;Baker Mayfield|88,95,88,91,86;Mike Evans|92,90,93,87,94;Jeffery Simmons|94,97,92,91,96;Calvin Ridley|79,93,83,76,80;Jayden Daniels|83,92,87,75,90;Terry McLaurin|92,96,98,90,95;Budda Baker|90,80,80,90,91;A.J. Terrell|88,93,91,88,91;Roquan Smith|93,97,73,86,91;Khalil Shakir|82,90,94,82,74;Jaycee Horn|87,84,92,88,83;Tremaine Edmunds|82,89,68,86,88;Trey Hendrickson|92,90,78,83,84;Jerry Jeudy|83,91,82,83,80;Trevon Diggs|83,84,91,76,93;Courtland Sutton|86,90,86,80,88;Aidan Hutchinson|93,92,85,87,82;Josh Jacobs|89,90,90,86,88;Will Anderson Jr.|91,87,85,86,87;Michael Pittman Jr.|83,89,89,80,86;Travon Walker|80,76,82,88,88;Chris Jones|96,96,93,92,97;Jakobi Meyers|82,89,95,81,72;Rashawn Slater|93,95,84,93,88;Davante Adams|90,89,88,90,96;Zach Sieler|83,89,86,83,86;Harrison Smith|88,78,78,87,93;Hunter Henry|85,94,66,85,93;Demario Davis|90,90,71,88,96;Brian Burns|89,82,79,76,87;Quinnen Williams|89,92,91,88,87;A.J. Brown|89,91,94,85,89;Cameron Heyward|95,94,96,89,96;George Kittle|98,95,77,87,98;Sam Darnold|82,88,90,79,81;Antoine Winfield Jr.|92,84,77,90,95;Tony Pollard|83,92,94,85,91;Zaire Franklin|80,88,58,84,83;Aaron Rodgers|79,94,85,78,78;Tua Tagovailoa|75,87,86,70,83;Jared Goff|89,90,90,93,74;Kirk Cousins|71,85,83,71,69;Geno Smith|72,88,84,64,87;Jameis Winston|70,90,82,62,76;Daniel Jones|81,87,87,85,87;Justin Fields|74,91,82,57,92;Cooper Kupp|85,89,90,84,87;Brandon Aiyuk|86,91,90,85,85;George Pickens|86,91,87,84,78;Chris Godwin|83,88,93,84,84;Tee Higgins|87,91,97,82,90;DeVonta Smith|90,92,95,90,83;Deebo Samuel|84,91,86,82,82;Jauan Jennings|81,88,89,79,81;Mark Andrews|90,90,68,87,91;T.J. Hockenson|86,94,64,83,89;Jake Ferguson|84,91,66,81,85;David Njoku|87,87,62,86,82;David Montgomery|85,87,88,84,93;Javonte Williams|84,88,90,84,92;James Conner|84,89,87,81,89;Isiah Pacheco|81,93,95,86,95;Travis Etienne Jr.|85,93,93,89,93;D'Andre Swift|82,90,91,89,91;Penei Sewell|97,88,99,97,97;Lane Johnson|99,98,97,93,99;Tristan Wirfs|96,95,89,94,97;Trent Williams|97,92,98,95,98;Tyler Smith|88,86,88,97,85;Danielle Hunter|90,88,82,82,88;Fred Warner|97,91,82,88,99;Kyle Hamilton|91,84,80,88,89;Minkah Fitzpatrick|92,86,78,91,91;Jalen Ramsey|94,90,94,91,96;Marlon Humphrey|90,90,91,89,93;Trent McDuffie|95,92,92,95,95;Kayvon Thibodeaux|78,76,78,81,88;Rashan Gary|84,75,83,83,85;Foyesade Oluokun|86,92,70,87,92;Patrick Queen|81,86,60,88,87;Vita Vea|93,98,94,83,90;Leonard Williams|87,90,88,83,95;Xavier McKinney|93,85,83,88,94;Jonathan Greenard|85,82,83,81,86;Nik Bonitto|88,86,78,82,88;Pat Freiermuth|82,92,61,83,87;Evan Engram|80,87,62,84,77;Jordan Mailata|94,90,96,97,97;Fernando Mendoza|80,90,86,78,84;David Bailey|79,82,50,88,80;Jeremiyah Love|82,94,93,88,90;Carnell Tate|79,92,86,80,78;Arvell Reese|79,80,48,87,82;Mansoor Delane|80,86,94,82,78;Sonny Styles|78,84,70,88,80;Jordyn Tyson|77,93,85,78,74;Spencer Fano|76,80,82,88,78;Francis Mauigoa|76,78,84,90,76;Caleb Downs|81,86,78,90,84;Kadyn Proctor|75,79,81,89,76;Ty Simpson|74,90,82,70,84;Rueben Bain Jr.|80,84,82,86,84;Kenyon Sadiq|75,84,62,84,72;Makai Lemon|76,92,84,77,74;Peter Woods|78,88,90,82,80;Keldric Faulk|77,80,82,84,82;Jadarian Price|76,93,92,84,88;Keenan Allen|84,88,92,90,78;Derek Stingley Jr.|89,90,96,88,84;Dallas Goedert|85,90,64,86,84;Rhamondre Stevenson|84,88,90,86,92;Romeo Doubs|82,90,86,82,78;Jessie Bates III|88,86,78,92,90;Jaelan Phillips|84,86,80,84,88;Christian Darrisaw|92,90,94,96,90;Alex Highsmith|86,84,80,86,88;Nick Bolton|86,84,72,90,86;Wan'Dale Robinson|78,94,84,80,76;Darnell Wright|84,86,84,90,84".split(";").map((kv) => { const [n = "", v = ""] = kv.split("|"); return [n, v.split(",").map(Number)]; }));
const ratingOf = (p: Player): number => RATINGS[p.name]?.[0] ?? (p.tier >= 5 ? 95 + (hashStr(p.id) % 5) : p.tier === 4 ? 89 + (hashStr(p.id) % 4) : 56 + p.tier * 5 + (hashStr(p.id) % 5));
const RARITY_BUMP: Record<RarityId, number> = { base: 0, silver: 4, kings: 6, walls: 6, phenom: 6, gold: 8, potw: 10, auto: 12, super: 18, holo: 6, mosaic: 10, patch: 14, black: 16, downtown: 11, rauto: 13 , techno: 15 };
// Higher rarities add to the player's real rating, with the bump shrinking near the 99 cap so elite players stay distinct.
function overallOf(p: Player, r: RarityId): number {
  const base = ratingOf(p);
  return Math.max(60, Math.min(99, base + Math.round(RARITY_BUMP[r] * (base >= 92 ? 0.35 : base >= 85 ? 0.7 : 1))));
}
const cardOvr = (c: Card): number => overallOf(playerOf(c.playerId), c.rarity);

// Simulated money only. Est. value is modeled on modern NFL card market shapes: rarity sets the tier, and a player hype multiplier (position, star power, rookie premium) scales it; pack prices sit a bit above the average card value.
const START_BAL = 350;
const BAILOUT = 75;
// value = minimum + premium: the minimum is the rarity's floor ($5 Base up to $1,000 for every 1/1), and the premium grows with player hype so values spread widely.
const V_MIN: Record<RarityId, number> = { base: 5, silver: 8, kings: 12, walls: 12, phenom: 12, gold: 20, potw: 25, auto: 30, super: 1000 , holo: 8, mosaic: 20, patch: 30, black: 30, downtown: 25, rauto: 30};
const V_BASE: Record<RarityId, number> = { base: 1.9, silver: 4.5, kings: 11, walls: 11, phenom: 11, gold: 18, potw: 27, auto: 40, super: 15 , holo: 4.5, mosaic: 18, patch: 40, black: 40, downtown: 27, rauto: 40};
const V_EXP: Record<RarityId, number> = { base: 0.9, silver: 1, kings: 1.05, walls: 1.05, phenom: 1.05, gold: 1.1, potw: 1.2, auto: 1.3, super: 2.5 , holo: 1, mosaic: 1.1, patch: 1.3, black: 1.3, downtown: 1.2, rauto: 1.3};
const V_CAP: Record<RarityId, number> = { base: 25, silver: 60, kings: 220, walls: 220, phenom: 220, gold: 500, potw: 1200, auto: 3000, super: 50000 , holo: 60, mosaic: 500, patch: 3000, black: 3000, downtown: 1200, rauto: 3000};
const POS_HYPE: Record<string, number> = { QB: 1.7, WR: 1.15, RB: 1, TE: 0.8, CB: 0.55, S: 0.5, LB: 0.55, DE: 0.65, DT: 0.45, OT: 0.3 };
// Star power from the player's real rating: about 0.6 at an 80, 1.0 at 86, 2 at 93 and 3.4 at 99.
const ratingHype = (r: number): number => 0.7 * 0.6 * Math.exp(0.0907 * (Math.min(99, Math.max(60, r)) - 80));
const ELITE: Record<string, number> = Object.fromEntries("Patrick Mahomes:4;Josh Allen:3.5;Lamar Jackson:3.5;Joe Burrow:3;Bijan Robinson:3;Christian McCaffrey:2.5;Justin Jefferson:3;Ja'Marr Chase:3;Caleb Williams:4;Jayden Daniels:3.5;Travis Kelce:2.5;Saquon Barkley:2.5;CeeDee Lamb:2.5;Jalen Hurts:2.5;Cam Ward:3;Drake Maye:3;Travis Hunter:4;Ashton Jeanty:3;Malik Nabers:2.5;Brock Bowers:2.5;Puka Nacua:2.2;Justin Herbert:2;Micah Parsons:2;Myles Garrett:2;Tom Brady:8;Jerry Rice:6;Joe Montana:6;Johnny Unitas:3;Walter Payton:6;Deion Sanders:6;Emmitt Smith:5;Peyton Manning:6;Barry Sanders:6;Randy Moss:5;Jim Brown:5;Dan Marino:5;John Elway:5;Brett Favre:4;Lawrence Taylor:5;Ray Lewis:6;Troy Aikman:3;Steve Young:3;Marshall Faulk:3;Adrian Peterson:4;Aaron Donald:3;Rob Gronkowski:3;Jim Kelly:2;Eli Manning:2;Drew Brees:3;Kurt Warner:2.5;Larry Fitzgerald:3;Michael Irvin:2;Terrell Davis:2;Reggie White:3;Eric Dickerson:3;LaDainian Tomlinson:3;Michael Strahan:2;Charles Woodson:2;Ed Reed:2;Troy Polamalu:2;Brian Urlacher:2;Cam Newton:2.5;Calvin Johnson:3;Tony Gonzalez:2;Jerome Bettis:2;Shannon Sharpe:2;Dak Prescott:1.5;Matthew Stafford:1.4;Aaron Rodgers:2;Brock Purdy:1.3;Jared Goff:1.2;Bo Nix:1.5;Jordan Love:1.3;C.J. Stroud:1.6;Trevor Lawrence:1.2;Baker Mayfield:1.2;Sam Darnold:1.2;Tua Tagovailoa:1.1;Kyler Murray:1.4;Jaxson Dart:1.8;Shedeur Sanders:2.5;Michael Penix Jr.:1.5;J.J. McCarthy:1.5;Marvin Harrison Jr.:1.8;Brian Thomas Jr.:1.5;Jaxon Smith-Njigba:2;Tetairoa McMillan:1.6;Omarion Hampton:1.5;Rome Odunze:1.3;Jahmyr Gibbs:2;Amon-Ra St. Brown:1.6;Jonathan Taylor:1.5;Derrick Henry:1.5;Trey McBride:1.8;George Kittle:1.5;Abdul Carter:1.8;Will Anderson Jr.:1.3;Nick Bosa:1.3;Aidan Hutchinson:1.3;T.J. Watt:1.3;Maxx Crosby:1.4;Fred Warner:1.2;Patrick Surtain II:1.3;Colston Loveland:1.3;Mason Graham:1.3;Jalen Carter:1.2;Dalton Kincaid:1.1;Sam LaPorta:1.1;Zay Flowers:1.1;Rashee Rice:1.3;Xavier Worthy:1.1".split(";").map((kv) => { const i = kv.lastIndexOf(":"); return [kv.slice(0, i), Number(kv.slice(i + 1))]; }));
const PACK_PREM: Record<HomeId | "season", number> = { rookie: 1.5, stars: 0.82, legends: 0.792, season: 1 };
const MIN_PRICE = Math.min(...PACKS.map((x) => x.price));
const hypeOf = (p: Player): number => (POS_HYPE[p.pos] ?? 1) * ratingHype(ratingOf(p)) * (ELITE[p.name] ?? 1) * PACK_PREM[p.packId];
const rawValue = (p: Player, r: RarityId): number => {
  const v = Math.min(V_CAP[r], V_MIN[r] + V_BASE[r] * Math.pow(hypeOf(p), V_EXP[r]) * (0.9 + (hashStr(p.id + r) % 21) / 100));
  return Math.max(V_MIN[r], Math.round(v));
};
// Per-pack minimum: a pack-specific offset lifts every card so the cheapest Base card in that pack is exactly this value; higher rarities and hype still scale upward from it.
const PACK_MIN: Record<PackId, number> = { rookie: 30, stars: 54, legends: 120, standard: 6, potw: 5, boom: 5, season: 50, free: 5, rb1: 60, rb2: 80, rb3: 110 };
// Premium scale: how much of a card's hype premium above its rarity minimum a pack keeps (Standard keeps 30% so its values suit a low price).
const PACK_K: Record<PackId, number> = { rookie: 1, stars: 1, legends: 1, standard: 0.3, potw: 0.3, boom: 0.1, season: 1, free: 0.3, rb1: 1, rb2: 1, rb3: 1 };
const PACK_OFF = Object.fromEntries(PIDS.map((id) => [id, PACK_MIN[id] - Math.min(...valuePoolOf(id).map((p) => rawValue(p, "base")))])) as Record<PackId, number>;
const baseValue = (p: Player, r: RarityId, via: PackId = p.packId): number => {
  const raw = rawValue(p, r), k = PACK_K[via];
  return (k === 1 ? raw : Math.round(V_MIN[r] + (raw - V_MIN[r]) * k)) + PACK_OFF[via];
};
// Gold and Auto floors per pack: a lift added to every card of that rarity so the cheapest one equals the floor (about 1.5-2x the pack price for Gold, 3-4x for Auto); hype spread above it is kept and 1/1s are untouched.
const RARITY_FLOOR: Record<PackId, Partial<Record<RarityId, number>>> = { standard: { kings: 190, walls: 190, phenom: 190, gold: 25, potw: 38, auto: 55 }, rookie: { kings: 190, walls: 190, phenom: 190, gold: 70, potw: 338, auto: 512 }, stars: { kings: 190, walls: 190, phenom: 190, gold: 70, potw: 170, auto: 270 }, legends: { kings: 190, walls: 190, phenom: 190, gold: 300, potw: 425, auto: 600 }, season: { kings: 190, walls: 190, gold: 120, potw: 180, auto: 290 }, potw: { potw: 80 }, boom: BOOM_FLOOR, free: { kings: 190, walls: 190, phenom: 190, gold: 25, potw: 38, auto: 55 }, rb1: { kings: 190, walls: 190, phenom: 190, gold: 80, potw: 200, auto: 320 }, rb2: { kings: 190, walls: 190, phenom: 190, gold: 120, potw: 280, auto: 450 }, rb3: { kings: 190, walls: 190, phenom: 190, gold: 200, potw: 380, auto: 580 } };
const isInsert = (r: RarityId): boolean => r === "kings" || r === "walls" || r === "phenom";
const RARITY_LIFT = Object.fromEntries(PIDS.map((id) => [id, Object.fromEntries(Object.entries(RARITY_FLOOR[id]).map(([r, f]) => [r, (f as number) - Math.min(...rpool(id, r as RarityId, true).map((p) => baseValue(p, r as RarityId, id)))]))])) as Record<PackId, Record<string, number>>;
const preValue = (p: Player, r: RarityId, via: PackId = p.packId): number => baseValue(p, r, via) + (RARITY_LIFT[via][r] ?? 0);
// Per-card variation: a stable hash of player id + rarity adds 0 to 30% of the pack's cheapest value for that rarity, so cards of one rarity differ but never drop below the floor (and never change between renders or saves).
const FLOOR_V = Object.fromEntries(PIDS.map((id) => [id, Object.fromEntries(RARITIES.filter((r) => r.tenths[id] > 0 || (RARITY_FLOOR[id][r.id] ?? 0) > 0).map((r) => [r.id, Math.min(...(rpool(id, r.id, true).length ? rpool(id, r.id, true) : poolOf(id)).map((p) => preValue(p, r.id, id)))]))])) as Record<PackId, Record<string, number>>;
type ChaseFamily = "rookie" | "stars" | "legends" | "season" | "potw" | "rebirth";
const chaseFamilyOf = (p: Player): ChaseFamily => {
  if (RB_CHASE_IDS.has(p.id) || LEGACY_RB_CHASE_IDS.has(p.id)) return "rebirth";
  if ((HOME_CHASE_IDS.has(p.id) || LEGACY_HOME_CHASE_IDS.has(p.id)) && (p.packId === "rookie" || p.packId === "stars" || p.packId === "legends")) return p.packId;
  if (activePotwChaseIds().has(p.id)) return "potw";
  if (SEASON_CHASE_IDS.has(p.id)) return "season";
  return "stars";
};
const CHASE_BAND: Record<ChaseFamily, [number, number]> = { rookie: [3000, 4000], potw: [3400, 4300], season: [3600, 4600], stars: [4200, 5200], legends: [19000, 21000], rebirth: [5500, 6000] };
const chasePeersOf = (fam: ChaseFamily): Player[] => (fam === "rebirth" ? RB_CHASE : fam === "potw" ? ORIGINAL_POTW_CHASE : fam === "season" ? ALL_SEASON_CHASE : CHASE[fam]);
const chasePrestige = (p: Player): number => (POS_HYPE[p.pos] ?? 1) * ratingHype(ratingOf(p)) * (ELITE[p.name] ?? 1);
// Named chase 1/1s sell in a prestige band of 3,000-6,000, except Legends chases (about 20,000), the Ray Lewis chase (exactly 21,000), and the Tom Brady chase (exactly 50,000).
const chaseValueOf = (p: Player): number => {
  if (p.name === "Tom Brady") return 50000;
  if (p.name === "Ray Lewis") return 21000;
  const fam = chaseFamilyOf(p);
  const [lo, hi] = CHASE_BAND[fam];
  const peers = chasePeersOf(fam).filter((x) => x.name !== "Tom Brady" && x.name !== "Ray Lewis");
  const scores = (peers.length ? peers : [p]).map(chasePrestige);
  const loS = Math.min(...scores), hiS = Math.max(...scores);
  const t = hiS <= loS ? 0.5 : (chasePrestige(p) - loS) / (hiS - loS);
  return Math.max(3000, Math.round(lo + t * (hi - lo)));
};

// ---- 2.67.00: six new card variants (Holo/Prizm, Mosaic, Patch Auto, Black Gold /10, Downtown, Rookie Auto) ----
const VARIANT_IDS: RarityId[] = ["holo", "mosaic", "patch", "black", "downtown", "rauto"];
const isVariant = (r: RarityId): boolean => VARIANT_IDS.includes(r);
const VARIANT: Record<string, { frame: string; bg: string; ink: string; glow: string }> = {
  mosaic: { frame: "linear-gradient(135deg,#ffcf62,#e83e8c 22%,#8b5cf6 43%,#22b8a7 65%,#ffd76a 83%,#f06449)", bg: "linear-gradient(150deg,rgba(59,35,104,.88) 0%,rgba(33,21,66,.91) 55%,rgba(16,45,74,.88) 100%), url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20300%20120%22%20preserveAspectRatio%3D%22none%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22moslight%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23fff%22%20stop-opacity%3D%22.48%22/%3E%3Cstop%20offset%3D%22.5%22%20stop-color%3D%22%23fff%22%20stop-opacity%3D%220%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2309031c%22%20stop-opacity%3D%22.38%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width%3D%22300%22%20height%3D%22120%22%20fill%3D%22%23211537%22/%3E%3Cpolygon%20points%3D%220.0%2C0.0%2037.1%2C0.0%2040.5%2C25.4%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%226.2%2C2.4%2034.4%2C2.4%2037.0%2C20.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%220.0%2C0.0%2040.5%2C25.4%200.0%2C28.3%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%223.2%2C5.0%2034.1%2C23.3%203.2%2C25.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2237.1%2C0.0%2077.5%2C0.0%2075.9%2C26.3%2040.5%2C25.4%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2242.1%2C3.6%2072.8%2C3.6%2071.6%2C22.5%2044.7%2C21.9%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2277.5%2C0.0%20115.2%2C0.0%20106.8%2C23.2%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2282.9%2C2.2%20111.5%2C2.2%20105.1%2C18.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2277.5%2C0.0%20106.8%2C23.2%2075.9%2C26.3%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2279.7%2C4.6%20102.0%2C21.3%2078.5%2C23.5%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22115.2%2C0.0%20144.3%2C0.0%20144.6%2C29.7%20106.8%2C23.2%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22118.2%2C3.7%20140.3%2C3.7%20140.5%2C25.1%20111.8%2C20.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22144.3%2C0.0%20179.7%2C0.0%20180.4%2C28.5%22%20fill%3D%22%23f06449%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22150.0%2C2.7%20176.9%2C2.7%20177.5%2C23.2%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22144.3%2C0.0%20180.4%2C28.5%20144.6%2C29.7%22%20fill%3D%22%23386de0%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22147.2%2C5.4%20174.7%2C25.9%20147.4%2C26.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22179.7%2C0.0%20223.0%2C0.0%20218.2%2C26.6%20180.4%2C28.5%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22184.6%2C3.9%20217.6%2C3.9%20213.9%2C23.0%20185.2%2C24.3%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22223.0%2C0.0%20258.9%2C0.0%20259.9%2C22.7%20218.2%2C26.6%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22227.1%2C3.4%20254.4%2C3.4%20255.1%2C19.8%20223.4%2C22.6%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22258.9%2C0.0%20300.0%2C0.0%20300.0%2C28.8%22%20fill%3D%22%23386de0%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22265.5%2C2.7%20296.7%2C2.7%20296.7%2C23.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22258.9%2C0.0%20300.0%2C28.8%20259.9%2C22.7%22%20fill%3D%22%23f06449%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22262.3%2C4.8%20293.5%2C25.5%20263.0%2C21.1%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%220.0%2C28.3%2040.5%2C25.4%2030.5%2C53.8%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%225.7%2C30.4%2036.5%2C28.3%2028.8%2C48.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%220.0%2C28.3%2030.5%2C53.8%200.0%2C41.3%22%20fill%3D%22%2322b8a7%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%222.4%2C31.9%2025.6%2C50.3%202.4%2C41.2%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2240.5%2C25.4%2075.9%2C26.3%2075.1%2C42.3%2030.5%2C53.8%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2244.1%2C28.6%2071.0%2C29.2%2070.4%2C40.8%2036.5%2C49.1%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2275.9%2C26.3%20106.8%2C23.2%20120.3%2C54.3%2075.1%2C42.3%22%20fill%3D%22%2343c47d%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2280.4%2C29.1%20103.9%2C26.9%20114.1%2C49.3%2079.8%2C40.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22106.8%2C23.2%20144.6%2C29.7%20143.8%2C46.9%20120.3%2C54.3%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22112.1%2C27.5%20140.8%2C32.2%20140.2%2C44.6%20122.4%2C49.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22144.6%2C29.7%20180.4%2C28.5%20181.7%2C45.4%20143.8%2C46.9%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22148.9%2C31.9%20176.2%2C31.0%20177.1%2C43.2%20148.3%2C44.3%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22180.4%2C28.5%20218.2%2C26.6%20226.9%2C43.3%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22187.2%2C29.7%20215.9%2C28.3%20222.5%2C40.3%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22180.4%2C28.5%20226.9%2C43.3%20181.7%2C45.4%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22184.3%2C31.4%20219.6%2C42.1%20185.2%2C43.6%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22218.2%2C26.6%20259.9%2C22.7%20265.6%2C41.7%20226.9%2C43.3%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22224.1%2C28.6%20255.8%2C25.7%20260.1%2C39.4%20230.7%2C40.6%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22259.9%2C22.7%20300.0%2C28.8%20300.0%2C43.4%20265.6%2C41.7%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22265.1%2C25.9%20295.5%2C30.3%20295.5%2C40.8%20269.4%2C39.6%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%220.0%2C41.3%2030.5%2C53.8%2035.9%2C70.9%200.0%2C76.4%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%224.0%2C46.7%2027.1%2C55.7%2031.3%2C68.0%204.0%2C72.0%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2230.5%2C53.8%2075.1%2C42.3%2076.5%2C71.7%22%20fill%3D%22%2343c47d%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2237.7%2C54.4%2071.7%2C46.1%2072.7%2C67.3%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2230.5%2C53.8%2076.5%2C71.7%2035.9%2C70.9%22%20fill%3D%22%23e83e8c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2234.6%2C57.1%2069.6%2C69.9%2038.7%2C69.3%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2275.1%2C42.3%20120.3%2C54.3%20110.7%2C65.4%2076.5%2C71.7%22%20fill%3D%22%2322b8a7%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2280.1%2C46.8%20114.4%2C55.4%20107.1%2C63.5%2081.1%2C68.0%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22120.3%2C54.3%20143.8%2C46.9%20153.6%2C78.5%20110.7%2C65.4%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22123.1%2C56.2%20141.0%2C50.9%20148.5%2C73.7%20115.8%2C64.3%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22143.8%2C46.9%20181.7%2C45.4%20195.1%2C74.3%20153.6%2C78.5%22%20fill%3D%22%2343c47d%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22149.7%2C50.9%20178.5%2C49.8%20188.7%2C70.6%20157.2%2C73.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22181.7%2C45.4%20226.9%2C43.3%20222.7%2C70.1%20195.1%2C74.3%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22187.6%2C49.0%20222.1%2C47.5%20218.8%2C66.8%20197.9%2C69.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22226.9%2C43.3%20265.6%2C41.7%20265.5%2C74.4%20222.7%2C70.1%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22231.3%2C47.2%20260.7%2C46.1%20260.7%2C69.7%20228.1%2C66.5%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22265.6%2C41.7%20300.0%2C43.4%20300.0%2C66.6%22%20fill%3D%22%23e83e8c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22271.1%2C44.2%20297.3%2C45.4%20297.3%2C62.1%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22265.6%2C41.7%20300.0%2C66.6%20265.5%2C74.4%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22268.4%2C47.1%20294.5%2C65.0%20268.3%2C70.6%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%220.0%2C76.4%2035.9%2C70.9%2035.3%2C96.2%200.0%2C92.3%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%224.3%2C78.5%2031.6%2C74.5%2031.1%2C92.7%204.3%2C89.9%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2235.9%2C70.9%2076.5%2C71.7%2080.0%2C96.0%2035.3%2C96.2%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2241.0%2C74.5%2071.8%2C75.0%2074.4%2C92.5%2040.5%2C92.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2276.5%2C71.7%20110.7%2C65.4%20105.0%2C100.5%2080.0%2C96.0%22%20fill%3D%22%23386de0%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2280.5%2C75.0%20106.4%2C70.5%20102.1%2C95.7%2083.1%2C92.5%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22110.7%2C65.4%20153.6%2C78.5%20148.9%2C96.3%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22117.1%2C69.5%20149.8%2C79.0%20146.2%2C91.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22110.7%2C65.4%20148.9%2C96.3%20105.0%2C100.5%22%20fill%3D%22%2320a4d8%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22113.3%2C71.6%20142.3%2C93.8%20108.9%2C96.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22153.6%2C78.5%20195.1%2C74.3%20183.1%2C95.0%20148.9%2C96.3%22%20fill%3D%22%2322b8a7%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22157.6%2C80.6%20189.1%2C77.6%20180.0%2C92.5%20154.0%2C93.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22195.1%2C74.3%20222.7%2C70.1%20223.2%2C99.8%20183.1%2C95.0%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22197.7%2C77.2%20218.7%2C74.2%20219.1%2C95.6%20188.6%2C92.1%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22222.7%2C70.1%20265.5%2C74.4%20256.1%2C96.7%20223.2%2C99.8%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22227.3%2C74.3%20259.9%2C77.5%20252.7%2C93.5%20227.7%2C95.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22265.5%2C74.4%20300.0%2C66.6%20300.0%2C91.5%20256.1%2C96.7%22%20fill%3D%22%23e83e8c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22269.1%2C76.6%20295.3%2C71.0%20295.3%2C88.9%20262.0%2C92.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%220.0%2C92.3%2035.3%2C96.2%2040.6%2C120.0%200.0%2C120.0%22%20fill%3D%22%2343c47d%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%224.6%2C96.4%2031.4%2C99.2%2035.4%2C116.4%204.6%2C116.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2235.3%2C96.2%2080.0%2C96.0%2067.6%2C120.0%2040.6%2C120.0%22%20fill%3D%22%23386de0%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2240.2%2C99.5%2074.2%2C99.4%2064.8%2C116.7%2044.3%2C116.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%2280.0%2C96.0%20105.0%2C100.5%20108.9%2C120.0%2067.6%2C120.0%22%20fill%3D%22%23e85d3f%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%2282.5%2C99.7%20101.4%2C102.9%20104.5%2C117.0%2073.1%2C117.0%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22105.0%2C100.5%20148.9%2C96.3%20147.5%2C120.0%20108.9%2C120.0%22%20fill%3D%22%23f6b73c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22110.4%2C102.9%20143.8%2C99.9%20142.7%2C117.0%20113.4%2C117.0%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22148.9%2C96.3%20183.1%2C95.0%20189.7%2C120.0%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22154.9%2C98.4%20180.9%2C97.4%20185.9%2C115.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22148.9%2C96.3%20189.7%2C120.0%20147.5%2C120.0%22%20fill%3D%22%238b5cf6%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22152.0%2C100.7%20183.1%2C117.8%20151.0%2C117.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22183.1%2C95.0%20223.2%2C99.8%20217.8%2C120.0%22%20fill%3D%22%23f06449%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22189.0%2C97.8%20219.6%2C101.2%20215.5%2C115.8%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22183.1%2C95.0%20217.8%2C120.0%20189.7%2C120.0%22%20fill%3D%22%23f06449%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22186.4%2C99.7%20212.8%2C117.7%20191.4%2C117.7%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22223.2%2C99.8%20256.1%2C96.7%20261.8%2C120.0%20217.8%2C120.0%22%20fill%3D%22%23e83e8c%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22227.2%2C102.4%20252.2%2C100.2%20256.5%2C117.0%20223.1%2C117.0%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3Cpolygon%20points%3D%22256.1%2C96.7%20300.0%2C91.5%20300.0%2C120.0%20261.8%2C120.0%22%20fill%3D%22%23386de0%22%20stroke%3D%22%23211537%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpolygon%20points%3D%22261.7%2C99.6%20295.1%2C95.8%20295.1%2C116.4%20266.1%2C116.4%22%20fill%3D%22url%28%23moslight%29%22%20stroke%3D%22rgba%28255%2C255%2C255%2C.28%29%22%20stroke-width%3D%22.65%22/%3E%3C/svg%3E')", ink: "#ffffff", glow: "rgba(232,62,140,.65)" },
  patch: { frame: "linear-gradient(135deg,#fff4c2,#c9a34a 20%,#fff1b0 38%,#80602a 55%,#ffe69a 75%,#a77c32)", bg: "linear-gradient(145deg,#123f91 0%,#08285f 58%,#061638 100%)", ink: "#ffffff", glow: "rgba(255,211,105,.65)" },
  holo: { frame: "linear-gradient(120deg,#7df9ff,#a6a0ff 18%,#ff9de5 36%,#fff2a8 54%,#8cffcf 72%,#7df9ff 100%)", bg: "linear-gradient(115deg,#073b60 0%,#30227d 20%,#76236f 38%,#283b91 55%,#075e68 73%,#173d84 88%,#073b60 100%)", ink: "#ffffff", glow: "rgba(111,224,255,.7)" },
  black: { frame: "linear-gradient(115deg,#7c5616,#ffe7a0 16%,#b9872c 32%,#fff4c7 48%,#9e6c1e 65%,#ffdf8b 82%,#7c5616)", bg: "repeating-linear-gradient(135deg,rgba(255,215,120,.055) 0 1px,transparent 1px 7px),radial-gradient(ellipse at 50% 0%,#302919 0%,#11100e 48%,#050505 100%)", ink: "#ffe7a8", glow: "rgba(255,194,65,.8)" },
  downtown: { frame: "linear-gradient(135deg,#ffe0a0,#ff8a45 28%,#d94383 53%,#633d9d 76%,#ffbe70)", bg: "linear-gradient(160deg,#381b60,#21143e 60%,#15102d)", ink: "#ffffff", glow: "rgba(255,112,77,.65)" },
  rauto: { frame: "linear-gradient(135deg,#e8f7ff,#4aa3ff 24%,#ffffff 45%,#2877e8 68%,#c9ecff)", bg: "linear-gradient(145deg,#1768c9 0%,#0d3d91 55%,#08245f 100%)", ink: "#ffffff", glow: "rgba(64,160,255,.7)" },
};
const MOSAIC_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 120\" preserveAspectRatio=\"none\"><defs><linearGradient id=\"moslight\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#fff\" stop-opacity=\".48\"/><stop offset=\".5\" stop-color=\"#fff\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#09031c\" stop-opacity=\".38\"/></linearGradient></defs><rect width=\"300\" height=\"120\" fill=\"#211537\"/><polygon points=\"0.0,0.0 37.1,0.0 40.5,25.4\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"6.2,2.4 34.4,2.4 37.0,20.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"0.0,0.0 40.5,25.4 0.0,28.3\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"3.2,5.0 34.1,23.3 3.2,25.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"37.1,0.0 77.5,0.0 75.9,26.3 40.5,25.4\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"42.1,3.6 72.8,3.6 71.6,22.5 44.7,21.9\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"77.5,0.0 115.2,0.0 106.8,23.2\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"82.9,2.2 111.5,2.2 105.1,18.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"77.5,0.0 106.8,23.2 75.9,26.3\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"79.7,4.6 102.0,21.3 78.5,23.5\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"115.2,0.0 144.3,0.0 144.6,29.7 106.8,23.2\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"118.2,3.7 140.3,3.7 140.5,25.1 111.8,20.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"144.3,0.0 179.7,0.0 180.4,28.5\" fill=\"#f06449\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"150.0,2.7 176.9,2.7 177.5,23.2\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"144.3,0.0 180.4,28.5 144.6,29.7\" fill=\"#386de0\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"147.2,5.4 174.7,25.9 147.4,26.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"179.7,0.0 223.0,0.0 218.2,26.6 180.4,28.5\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"184.6,3.9 217.6,3.9 213.9,23.0 185.2,24.3\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"223.0,0.0 258.9,0.0 259.9,22.7 218.2,26.6\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"227.1,3.4 254.4,3.4 255.1,19.8 223.4,22.6\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"258.9,0.0 300.0,0.0 300.0,28.8\" fill=\"#386de0\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"265.5,2.7 296.7,2.7 296.7,23.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"258.9,0.0 300.0,28.8 259.9,22.7\" fill=\"#f06449\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"262.3,4.8 293.5,25.5 263.0,21.1\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"0.0,28.3 40.5,25.4 30.5,53.8\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"5.7,30.4 36.5,28.3 28.8,48.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"0.0,28.3 30.5,53.8 0.0,41.3\" fill=\"#22b8a7\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"2.4,31.9 25.6,50.3 2.4,41.2\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"40.5,25.4 75.9,26.3 75.1,42.3 30.5,53.8\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"44.1,28.6 71.0,29.2 70.4,40.8 36.5,49.1\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"75.9,26.3 106.8,23.2 120.3,54.3 75.1,42.3\" fill=\"#43c47d\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"80.4,29.1 103.9,26.9 114.1,49.3 79.8,40.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"106.8,23.2 144.6,29.7 143.8,46.9 120.3,54.3\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"112.1,27.5 140.8,32.2 140.2,44.6 122.4,49.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"144.6,29.7 180.4,28.5 181.7,45.4 143.8,46.9\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"148.9,31.9 176.2,31.0 177.1,43.2 148.3,44.3\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"180.4,28.5 218.2,26.6 226.9,43.3\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"187.2,29.7 215.9,28.3 222.5,40.3\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"180.4,28.5 226.9,43.3 181.7,45.4\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"184.3,31.4 219.6,42.1 185.2,43.6\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"218.2,26.6 259.9,22.7 265.6,41.7 226.9,43.3\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"224.1,28.6 255.8,25.7 260.1,39.4 230.7,40.6\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"259.9,22.7 300.0,28.8 300.0,43.4 265.6,41.7\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"265.1,25.9 295.5,30.3 295.5,40.8 269.4,39.6\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"0.0,41.3 30.5,53.8 35.9,70.9 0.0,76.4\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"4.0,46.7 27.1,55.7 31.3,68.0 4.0,72.0\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"30.5,53.8 75.1,42.3 76.5,71.7\" fill=\"#43c47d\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"37.7,54.4 71.7,46.1 72.7,67.3\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"30.5,53.8 76.5,71.7 35.9,70.9\" fill=\"#e83e8c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"34.6,57.1 69.6,69.9 38.7,69.3\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"75.1,42.3 120.3,54.3 110.7,65.4 76.5,71.7\" fill=\"#22b8a7\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"80.1,46.8 114.4,55.4 107.1,63.5 81.1,68.0\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"120.3,54.3 143.8,46.9 153.6,78.5 110.7,65.4\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"123.1,56.2 141.0,50.9 148.5,73.7 115.8,64.3\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"143.8,46.9 181.7,45.4 195.1,74.3 153.6,78.5\" fill=\"#43c47d\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"149.7,50.9 178.5,49.8 188.7,70.6 157.2,73.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"181.7,45.4 226.9,43.3 222.7,70.1 195.1,74.3\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"187.6,49.0 222.1,47.5 218.8,66.8 197.9,69.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"226.9,43.3 265.6,41.7 265.5,74.4 222.7,70.1\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"231.3,47.2 260.7,46.1 260.7,69.7 228.1,66.5\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"265.6,41.7 300.0,43.4 300.0,66.6\" fill=\"#e83e8c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"271.1,44.2 297.3,45.4 297.3,62.1\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"265.6,41.7 300.0,66.6 265.5,74.4\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"268.4,47.1 294.5,65.0 268.3,70.6\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"0.0,76.4 35.9,70.9 35.3,96.2 0.0,92.3\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"4.3,78.5 31.6,74.5 31.1,92.7 4.3,89.9\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"35.9,70.9 76.5,71.7 80.0,96.0 35.3,96.2\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"41.0,74.5 71.8,75.0 74.4,92.5 40.5,92.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"76.5,71.7 110.7,65.4 105.0,100.5 80.0,96.0\" fill=\"#386de0\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"80.5,75.0 106.4,70.5 102.1,95.7 83.1,92.5\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"110.7,65.4 153.6,78.5 148.9,96.3\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"117.1,69.5 149.8,79.0 146.2,91.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"110.7,65.4 148.9,96.3 105.0,100.5\" fill=\"#20a4d8\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"113.3,71.6 142.3,93.8 108.9,96.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"153.6,78.5 195.1,74.3 183.1,95.0 148.9,96.3\" fill=\"#22b8a7\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"157.6,80.6 189.1,77.6 180.0,92.5 154.0,93.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"195.1,74.3 222.7,70.1 223.2,99.8 183.1,95.0\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"197.7,77.2 218.7,74.2 219.1,95.6 188.6,92.1\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"222.7,70.1 265.5,74.4 256.1,96.7 223.2,99.8\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"227.3,74.3 259.9,77.5 252.7,93.5 227.7,95.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"265.5,74.4 300.0,66.6 300.0,91.5 256.1,96.7\" fill=\"#e83e8c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"269.1,76.6 295.3,71.0 295.3,88.9 262.0,92.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"0.0,92.3 35.3,96.2 40.6,120.0 0.0,120.0\" fill=\"#43c47d\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"4.6,96.4 31.4,99.2 35.4,116.4 4.6,116.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"35.3,96.2 80.0,96.0 67.6,120.0 40.6,120.0\" fill=\"#386de0\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"40.2,99.5 74.2,99.4 64.8,116.7 44.3,116.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"80.0,96.0 105.0,100.5 108.9,120.0 67.6,120.0\" fill=\"#e85d3f\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"82.5,99.7 101.4,102.9 104.5,117.0 73.1,117.0\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"105.0,100.5 148.9,96.3 147.5,120.0 108.9,120.0\" fill=\"#f6b73c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"110.4,102.9 143.8,99.9 142.7,117.0 113.4,117.0\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"148.9,96.3 183.1,95.0 189.7,120.0\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"154.9,98.4 180.9,97.4 185.9,115.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"148.9,96.3 189.7,120.0 147.5,120.0\" fill=\"#8b5cf6\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"152.0,100.7 183.1,117.8 151.0,117.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"183.1,95.0 223.2,99.8 217.8,120.0\" fill=\"#f06449\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"189.0,97.8 219.6,101.2 215.5,115.8\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"183.1,95.0 217.8,120.0 189.7,120.0\" fill=\"#f06449\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"186.4,99.7 212.8,117.7 191.4,117.7\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"223.2,99.8 256.1,96.7 261.8,120.0 217.8,120.0\" fill=\"#e83e8c\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"227.2,102.4 252.2,100.2 256.5,117.0 223.1,117.0\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/><polygon points=\"256.1,96.7 300.0,91.5 300.0,120.0 261.8,120.0\" fill=\"#386de0\" stroke=\"#211537\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><polygon points=\"261.7,99.6 295.1,95.8 295.1,116.4 266.1,116.4\" fill=\"url(#moslight)\" stroke=\"rgba(255,255,255,.28)\" stroke-width=\".65\"/></svg>";
const HOLO_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 120\" preserveAspectRatio=\"none\"><defs><linearGradient id=\"h\"><stop stop-color=\"#087fba\"/><stop offset=\".22\" stop-color=\"#4938c5\"/><stop offset=\".43\" stop-color=\"#b52f9c\"/><stop offset=\".62\" stop-color=\"#6652d9\"/><stop offset=\".8\" stop-color=\"#087f86\"/><stop offset=\"1\" stop-color=\"#2456c6\"/></linearGradient></defs><rect width=\"300\" height=\"120\" fill=\"url(#h)\"/><polygon points=\"-15, -24 15,-24 0,0\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"15,-24 30,0 0,0\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"15, -24 45,-24 30,0\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"45,-24 60,0 30,0\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"45, -24 75,-24 60,0\" fill=\"#c9a7ff\" opacity=\".32\"/><polygon points=\"75,-24 90,0 60,0\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"75, -24 105,-24 90,0\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"105,-24 120,0 90,0\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"105, -24 135,-24 120,0\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"135,-24 150,0 120,0\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"135, -24 165,-24 150,0\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"165,-24 180,0 150,0\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"165, -24 195,-24 180,0\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"195,-24 210,0 180,0\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"195, -24 225,-24 210,0\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"225,-24 240,0 210,0\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"225, -24 255,-24 240,0\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"255,-24 270,0 240,0\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"255, -24 285,-24 270,0\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"285,-24 300,0 270,0\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"285, -24 315,-24 300,0\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"315,-24 330,0 300,0\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"315, -24 345,-24 330,0\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"345,-24 360,0 330,0\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"-30, 0 0,0 -15,24\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"0,0 15,24 -15,24\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"0, 0 30,0 15,24\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"30,0 45,24 15,24\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"30, 0 60,0 45,24\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"60,0 75,24 45,24\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"60, 0 90,0 75,24\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"90,0 105,24 75,24\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"90, 0 120,0 105,24\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"120,0 135,24 105,24\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"120, 0 150,0 135,24\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"150,0 165,24 135,24\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"150, 0 180,0 165,24\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"180,0 195,24 165,24\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"180, 0 210,0 195,24\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"210,0 225,24 195,24\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"210, 0 240,0 225,24\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"240,0 255,24 225,24\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"240, 0 270,0 255,24\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"270,0 285,24 255,24\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"270, 0 300,0 285,24\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"300,0 315,24 285,24\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"300, 0 330,0 315,24\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"330,0 345,24 315,24\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"-15, 24 15,24 0,48\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"15,24 30,48 0,48\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"15, 24 45,24 30,48\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"45,24 60,48 30,48\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"45, 24 75,24 60,48\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"75,24 90,48 60,48\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"75, 24 105,24 90,48\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"105,24 120,48 90,48\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"105, 24 135,24 120,48\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"135,24 150,48 120,48\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"135, 24 165,24 150,48\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"165,24 180,48 150,48\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"165, 24 195,24 180,48\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"195,24 210,48 180,48\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"195, 24 225,24 210,48\" fill=\"#c9a7ff\" opacity=\".32\"/><polygon points=\"225,24 240,48 210,48\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"225, 24 255,24 240,48\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"255,24 270,48 240,48\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"255, 24 285,24 270,48\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"285,24 300,48 270,48\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"285, 24 315,24 300,48\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"315,24 330,48 300,48\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"315, 24 345,24 330,48\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"345,24 360,48 330,48\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"-30, 48 0,48 -15,72\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"0,48 15,72 -15,72\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"0, 48 30,48 15,72\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"30,48 45,72 15,72\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"30, 48 60,48 45,72\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"60,48 75,72 45,72\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"60, 48 90,48 75,72\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"90,48 105,72 75,72\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"90, 48 120,48 105,72\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"120,48 135,72 105,72\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"120, 48 150,48 135,72\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"150,48 165,72 135,72\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"150, 48 180,48 165,72\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"180,48 195,72 165,72\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"180, 48 210,48 195,72\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"210,48 225,72 195,72\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"210, 48 240,48 225,72\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"240,48 255,72 225,72\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"240, 48 270,48 255,72\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"270,48 285,72 255,72\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"270, 48 300,48 285,72\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"300,48 315,72 285,72\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"300, 48 330,48 315,72\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"330,48 345,72 315,72\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"-15, 72 15,72 0,96\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"15,72 30,96 0,96\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"15, 72 45,72 30,96\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"45,72 60,96 30,96\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"45, 72 75,72 60,96\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"75,72 90,96 60,96\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"75, 72 105,72 90,96\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"105,72 120,96 90,96\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"105, 72 135,72 120,96\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"135,72 150,96 120,96\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"135, 72 165,72 150,96\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"165,72 180,96 150,96\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"165, 72 195,72 180,96\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"195,72 210,96 180,96\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"195, 72 225,72 210,96\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"225,72 240,96 210,96\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"225, 72 255,72 240,96\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"255,72 270,96 240,96\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"255, 72 285,72 270,96\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"285,72 300,96 270,96\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"285, 72 315,72 300,96\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"315,72 330,96 300,96\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"315, 72 345,72 330,96\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"345,72 360,96 330,96\" fill=\"#fff3a6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"-30, 96 0,96 -15,120\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"0,96 15,120 -15,120\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"0, 96 30,96 15,120\" fill=\"#c9a7ff\" opacity=\".32\"/><polygon points=\"30,96 45,120 15,120\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"30, 96 60,96 45,120\" fill=\"#ffc0d9\" opacity=\".32\"/><polygon points=\"60,96 75,120 45,120\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"60, 96 90,96 75,120\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"90,96 105,120 75,120\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"90, 96 120,96 105,120\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"120,96 135,120 105,120\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"120, 96 150,96 135,120\" fill=\"#c9a7ff\" opacity=\".32\"/><polygon points=\"150,96 165,120 135,120\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"150, 96 180,96 165,120\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"180,96 195,120 165,120\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"180, 96 210,96 195,120\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"210,96 225,120 195,120\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"210, 96 240,96 225,120\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"240,96 255,120 225,120\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"240, 96 270,96 255,120\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"270,96 285,120 255,120\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"270, 96 300,96 285,120\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"300,96 315,120 285,120\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"300, 96 330,96 315,120\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"330,96 345,120 315,120\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"-15, 120 15,120 0,144\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"15,120 30,144 0,144\" fill=\"#8ff5ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"15, 120 45,120 30,144\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"45,120 60,144 30,144\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"45, 120 75,120 60,144\" fill=\"#a9b8ff\" opacity=\".32\"/><polygon points=\"75,120 90,144 60,144\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"75, 120 105,120 90,144\" fill=\"#a8ffd6\" opacity=\".32\"/><polygon points=\"105,120 120,144 90,144\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"105, 120 135,120 120,144\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"135,120 150,144 120,144\" fill=\"#a9b8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"135, 120 165,120 150,144\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"165,120 180,144 150,144\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"165, 120 195,120 180,144\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"195,120 210,144 180,144\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"195, 120 225,120 210,144\" fill=\"#f5a8ff\" opacity=\".32\"/><polygon points=\"225,120 240,144 210,144\" fill=\"#ffffff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"225, 120 255,120 240,144\" fill=\"#8ff5ff\" opacity=\".32\"/><polygon points=\"255,120 270,144 240,144\" fill=\"#c9a7ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"255, 120 285,120 270,144\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"285,120 300,144 270,144\" fill=\"#f5a8ff\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"285, 120 315,120 300,144\" fill=\"#ffffff\" opacity=\".32\"/><polygon points=\"315,120 330,144 300,144\" fill=\"#a8ffd6\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/><polygon points=\"315, 120 345,120 330,144\" fill=\"#fff3a6\" opacity=\".32\"/><polygon points=\"345,120 360,144 330,144\" fill=\"#ffc0d9\" opacity=\".16\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".5\"/></svg>";
const CITY_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 120\" preserveAspectRatio=\"none\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#25145e\"/><stop offset=\".42\" stop-color=\"#a52d78\"/><stop offset=\".76\" stop-color=\"#ff7948\"/><stop offset=\"1\" stop-color=\"#ffd16b\"/></linearGradient><linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#fff4ac\"/><stop offset=\"1\" stop-color=\"#ffac4d\"/></linearGradient></defs><rect width=\"300\" height=\"120\" fill=\"url(#sky)\"/><circle cx=\"51.5\" cy=\"28.5\" r=\"0.8\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"143.9\" cy=\"11.0\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"240.5\" cy=\"22.0\" r=\"0.8\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"72.4\" cy=\"3.1\" r=\"0.7\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"175.1\" cy=\"5.6\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"71.3\" cy=\"11.6\" r=\"0.4\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"296.3\" cy=\"30.3\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"184.1\" cy=\"4.3\" r=\"0.6\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"149.3\" cy=\"7.3\" r=\"1.1\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"111.3\" cy=\"8.7\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"39.7\" cy=\"37.3\" r=\"0.7\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"165.3\" cy=\"15.7\" r=\"0.7\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"58.0\" cy=\"4.4\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"72.1\" cy=\"31.9\" r=\"0.5\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"287.8\" cy=\"36.1\" r=\"0.9\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"227.3\" cy=\"24.5\" r=\"0.9\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"39.0\" cy=\"20.6\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"62.1\" cy=\"37.2\" r=\"1.0\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"123.4\" cy=\"16.5\" r=\"0.7\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"116.4\" cy=\"39.8\" r=\"0.7\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"10.9\" cy=\"6.5\" r=\"0.9\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"294.9\" cy=\"21.4\" r=\"0.7\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"164.8\" cy=\"30.7\" r=\"0.6\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"182.0\" cy=\"23.6\" r=\"0.8\" fill=\"#fff\" opacity=\".8\"/><circle cx=\"150\" cy=\"66\" r=\"48\" fill=\"url(#sun)\"/><rect x=\"100\" y=\"57\" width=\"100\" height=\"2.2\" fill=\"#e85d78\" opacity=\".65\"/><rect x=\"100\" y=\"67\" width=\"100\" height=\"2.2\" fill=\"#e85d78\" opacity=\".65\"/><rect x=\"100\" y=\"76\" width=\"100\" height=\"2.2\" fill=\"#e85d78\" opacity=\".65\"/><rect x=\"100\" y=\"84\" width=\"100\" height=\"2.2\" fill=\"#e85d78\" opacity=\".65\"/><rect x=\"100\" y=\"91\" width=\"100\" height=\"2.2\" fill=\"#e85d78\" opacity=\".65\"/><rect x=\"-3\" y=\"68\" width=\"14\" height=\"52\" fill=\"#71346f\"/><rect x=\"12\" y=\"56\" width=\"22\" height=\"64\" fill=\"#71346f\"/><rect x=\"35\" y=\"56\" width=\"17\" height=\"64\" fill=\"#71346f\"/><rect x=\"53\" y=\"59\" width=\"21\" height=\"61\" fill=\"#71346f\"/><rect x=\"75\" y=\"72\" width=\"15\" height=\"48\" fill=\"#71346f\"/><rect x=\"91\" y=\"74\" width=\"14\" height=\"46\" fill=\"#71346f\"/><rect x=\"106\" y=\"51\" width=\"14\" height=\"69\" fill=\"#71346f\"/><rect x=\"121\" y=\"68\" width=\"17\" height=\"52\" fill=\"#71346f\"/><rect x=\"139\" y=\"76\" width=\"22\" height=\"44\" fill=\"#71346f\"/><rect x=\"162\" y=\"45\" width=\"22\" height=\"75\" fill=\"#71346f\"/><rect x=\"185\" y=\"63\" width=\"22\" height=\"57\" fill=\"#71346f\"/><rect x=\"208\" y=\"68\" width=\"18\" height=\"52\" fill=\"#71346f\"/><rect x=\"227\" y=\"41\" width=\"23\" height=\"79\" fill=\"#71346f\"/><rect x=\"251\" y=\"56\" width=\"12\" height=\"64\" fill=\"#71346f\"/><rect x=\"264\" y=\"46\" width=\"19\" height=\"74\" fill=\"#71346f\"/><rect x=\"284\" y=\"63\" width=\"18\" height=\"57\" fill=\"#71346f\"/><path d=\"M0 120 V58 H15 V120Z\" fill=\"#251744\"/><path d=\"M12 58 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"3\" y=\"63\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"8\" y=\"71\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"3\" y=\"79\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"3\" y=\"95\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"8\" y=\"95\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"3\" y=\"103\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"8\" y=\"103\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><path d=\"M16 120 V40 H34 V120Z\" fill=\"#251744\"/><path d=\"M31 40 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"19\" y=\"45\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"29\" y=\"45\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"19\" y=\"53\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"19\" y=\"61\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"24\" y=\"61\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"29\" y=\"61\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"19\" y=\"69\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"29\" y=\"69\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"24\" y=\"77\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"29\" y=\"77\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"24\" y=\"85\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"19\" y=\"93\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"29\" y=\"93\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><path d=\"M35 120 V64 H48 V120Z\" fill=\"#251744\"/><path d=\"M45 64 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"43\" y=\"69\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"38\" y=\"93\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"43\" y=\"93\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"38\" y=\"101\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><path d=\"M49 120 V26 H70 V120Z\" fill=\"#251744\"/><path d=\"M52 26 V20 H58.5 V12 H60.5 V20 H67 V26Z\" fill=\"#251744\"/><path d=\"M67 26 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"57\" y=\"31\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"62\" y=\"31\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"52\" y=\"39\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"57\" y=\"39\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"62\" y=\"39\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"52\" y=\"47\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"62\" y=\"47\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"52\" y=\"55\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"52\" y=\"63\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"57\" y=\"63\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"62\" y=\"63\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"52\" y=\"71\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"62\" y=\"71\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"52\" y=\"79\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"57\" y=\"79\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"52\" y=\"87\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"62\" y=\"87\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"52\" y=\"95\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"62\" y=\"95\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M71 120 V51 H85 V120Z\" fill=\"#251744\"/><path d=\"M82 51 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"74\" y=\"56\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"79\" y=\"56\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"74\" y=\"64\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"79\" y=\"64\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"74\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"79\" y=\"80\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"79\" y=\"88\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"74\" y=\"96\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"79\" y=\"96\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"74\" y=\"104\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M86 120 V17 H104 V120Z\" fill=\"#251744\"/><path d=\"M89 17 V11 H94.0 V3 H96.0 V11 H101 V17Z\" fill=\"#251744\"/><path d=\"M101 17 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"89\" y=\"22\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"99\" y=\"22\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"94\" y=\"30\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"99\" y=\"30\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"89\" y=\"38\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"94\" y=\"38\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"99\" y=\"38\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"94\" y=\"46\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"99\" y=\"46\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"89\" y=\"54\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"94\" y=\"54\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"94\" y=\"62\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"89\" y=\"70\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"94\" y=\"70\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"99\" y=\"70\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"89\" y=\"78\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"94\" y=\"78\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"99\" y=\"78\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"89\" y=\"86\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"94\" y=\"86\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"99\" y=\"94\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"89\" y=\"102\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"99\" y=\"102\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M105 120 V48 H117 V120Z\" fill=\"#251744\"/><path d=\"M114 48 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"108\" y=\"53\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"113\" y=\"53\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"108\" y=\"61\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"113\" y=\"61\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"108\" y=\"69\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"113\" y=\"69\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"113\" y=\"77\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"113\" y=\"85\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"108\" y=\"101\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"113\" y=\"101\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><path d=\"M118 120 V35 H137 V120Z\" fill=\"#251744\"/><path d=\"M134 35 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"121\" y=\"40\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"126\" y=\"40\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"126\" y=\"48\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"126\" y=\"56\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"131\" y=\"56\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"126\" y=\"64\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"121\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"126\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"131\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"126\" y=\"80\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"131\" y=\"80\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"131\" y=\"88\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"121\" y=\"96\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"126\" y=\"96\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><path d=\"M138 120 V7 H160 V120Z\" fill=\"#251744\"/><path d=\"M141 7 V1 H148.0 V-7 H150.0 V1 H157 V7Z\" fill=\"#251744\"/><path d=\"M157 7 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"141\" y=\"12\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"146\" y=\"12\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"151\" y=\"12\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"156\" y=\"12\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"156\" y=\"20\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"141\" y=\"28\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"156\" y=\"28\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"156\" y=\"36\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"146\" y=\"44\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"151\" y=\"44\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"141\" y=\"52\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"146\" y=\"52\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"151\" y=\"52\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"156\" y=\"52\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"141\" y=\"60\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"146\" y=\"60\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"151\" y=\"60\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"156\" y=\"60\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"141\" y=\"68\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"146\" y=\"68\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"156\" y=\"68\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"141\" y=\"76\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"146\" y=\"76\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"151\" y=\"76\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"146\" y=\"84\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"151\" y=\"84\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"156\" y=\"84\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"146\" y=\"92\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"156\" y=\"92\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"141\" y=\"100\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"146\" y=\"100\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"156\" y=\"100\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M161 120 V30 H175 V120Z\" fill=\"#251744\"/><path d=\"M172 30 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"164\" y=\"35\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"169\" y=\"35\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"164\" y=\"43\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"169\" y=\"43\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"169\" y=\"51\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"169\" y=\"59\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"164\" y=\"75\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"169\" y=\"75\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"164\" y=\"83\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"169\" y=\"91\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"164\" y=\"99\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M176 120 V20 H196 V120Z\" fill=\"#251744\"/><path d=\"M179 20 V14 H185.0 V6 H187.0 V14 H193 V20Z\" fill=\"#251744\"/><path d=\"M193 20 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"179\" y=\"25\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"189\" y=\"25\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"179\" y=\"33\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"184\" y=\"33\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"179\" y=\"49\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"189\" y=\"49\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"189\" y=\"57\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"179\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"189\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"189\" y=\"73\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"179\" y=\"81\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"184\" y=\"89\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"189\" y=\"89\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"179\" y=\"97\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"184\" y=\"97\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"189\" y=\"97\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><path d=\"M197 120 V53 H210 V120Z\" fill=\"#251744\"/><path d=\"M207 53 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"200\" y=\"58\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"205\" y=\"58\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"200\" y=\"66\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"200\" y=\"74\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"205\" y=\"82\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"200\" y=\"90\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"205\" y=\"90\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"200\" y=\"98\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><path d=\"M211 120 V36 H230 V120Z\" fill=\"#251744\"/><path d=\"M227 36 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"214\" y=\"49\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"224\" y=\"49\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"214\" y=\"57\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"219\" y=\"57\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"224\" y=\"57\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"214\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"219\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"224\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"214\" y=\"73\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"224\" y=\"73\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"214\" y=\"81\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"219\" y=\"81\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"214\" y=\"89\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"219\" y=\"89\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"224\" y=\"89\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"214\" y=\"97\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"224\" y=\"97\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><path d=\"M231 120 V59 H246 V120Z\" fill=\"#251744\"/><path d=\"M243 59 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"234\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"239\" y=\"88\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"234\" y=\"104\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"239\" y=\"104\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><path d=\"M247 120 V43 H267 V120Z\" fill=\"#251744\"/><path d=\"M264 43 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"250\" y=\"48\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"255\" y=\"48\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"260\" y=\"48\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"250\" y=\"56\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"255\" y=\"56\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"250\" y=\"64\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"255\" y=\"64\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"260\" y=\"64\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"250\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"260\" y=\"72\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"250\" y=\"80\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"255\" y=\"80\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"260\" y=\"80\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"250\" y=\"88\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"255\" y=\"88\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"260\" y=\"88\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"255\" y=\"96\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"250\" y=\"104\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"260\" y=\"104\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M268 120 V28 H281 V120Z\" fill=\"#251744\"/><path d=\"M278 28 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"271\" y=\"49\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"271\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"276\" y=\"65\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"276\" y=\"73\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"271\" y=\"81\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"276\" y=\"81\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"276\" y=\"89\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"276\" y=\"97\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><path d=\"M282 120 V54 H302 V120Z\" fill=\"#251744\"/><path d=\"M299 54 V120\" stroke=\"#ff9c66\" stroke-width=\"1.2\" opacity=\".8\"/><rect x=\"285\" y=\"59\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"295\" y=\"59\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"285\" y=\"67\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"285\" y=\"75\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"295\" y=\"75\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"285\" y=\"83\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"290\" y=\"83\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><rect x=\"295\" y=\"83\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"290\" y=\"91\" width=\"2\" height=\"3.5\" fill=\"#ffcf70\" opacity=\".88\"/><rect x=\"295\" y=\"91\" width=\"2\" height=\"3.5\" fill=\"#ff9e6d\" opacity=\".88\"/><rect x=\"295\" y=\"99\" width=\"2\" height=\"3.5\" fill=\"#ffe8a3\" opacity=\".88\"/><path d=\"M0 109 H300 V120 H0Z\" fill=\"#120e2d\"/><path d=\"M0 91 Q55 91 75 57 Q112 112 145 57 Q185 105 225 57 Q265 91 300 91\" fill=\"none\" stroke=\"#ffd480\" stroke-width=\"2\"/><path d=\"M72 111 V54 H78 V111\" fill=\"#ffcc79\"/><path d=\"M142 111 V54 H148 V111\" fill=\"#ffcc79\"/><path d=\"M222 111 V54 H228 V111\" fill=\"#ffcc79\"/><path d=\"M0 99 H300\" stroke=\"#ffcc79\" stroke-width=\"3\"/><path d=\"M8 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M20 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M32 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M44 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M56 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M68 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M80 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M92 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M104 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M116 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M128 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M140 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M152 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M164 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M176 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M188 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M200 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M212 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M224 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M236 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M248 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M260 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M272 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M284 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/><path d=\"M296 99V111\" stroke=\"#f0a95d\" stroke-width=\"1.5\" opacity=\".8\"/></svg>";
// Black Gold /10 serial: stored on the card when possible; older or imported cards without one get a stable serial from their id.
const serialOf = (c: Card): number => (typeof c.sn === "number" && c.sn >= 1 && c.sn <= 10 ? c.sn : (hashStr(c.uid + "|sn") % 10) + 1);
const serialText = (c: Card): string => String(serialOf(c)).padStart(2, "0") + "/10";
const hexRgb = (h: string): [number, number, number] => { const n = parseInt(h.replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixHex = (a: string, b: string, t: number): string => { const x = hexRgb(a), y = hexRgb(b); return "#" + x.map((v, i) => Math.round(v + ((y[i] ?? 0) - v) * t).toString(16).padStart(2, "0")).join(""); };
const TEAM_CITY: Record<string, string> = { ARI: "Arizona", ATL: "Atlanta", BAL: "Baltimore", BUF: "Buffalo", CAR: "Carolina", CHI: "Chicago", CIN: "Cincinnati", CLE: "Cleveland", DAL: "Dallas", DEN: "Denver", DET: "Detroit", GB: "Green Bay", HOU: "Houston", IND: "Indianapolis", JAX: "Jacksonville", KC: "Kansas City", LV: "Las Vegas", LAC: "Los Angeles", LAR: "Los Angeles", MIA: "Miami", MIN: "Minnesota", NE: "New England", NO: "New Orleans", NYG: "New York", NYJ: "New York", PHI: "Philadelphia", PIT: "Pittsburgh", SF: "San Francisco", SEA: "Seattle", TB: "Tampa Bay", TEN: "Tennessee", WAS: "Washington" };
const cityOf = (t: Team): string => TEAM_CITY[t.abbr] ?? t.name;
// One shared skyline, tinted in the team's two colors. Gradient ids are unique per card so several Downtown cards can show together.
function downtownSvg(team: Team, uid: string): string {
  const p = team.primary, s = team.secondary;
  const dark = mixHex(p, "#000000", 0.72), mid = mixHex(p, "#000000", 0.38), back = mixHex(p, s, 0.35);
  const light = mixHex(s, "#ffffff", 0.45), lighter = mixHex(s, "#ffffff", 0.7);
  const id = "dt" + uid.replace(/[^a-zA-Z0-9]/g, "");
  return CITY_SVG
    .replace(/id="sky"/g, 'id="' + id + 's"').replace(/url\(#sky\)/g, "url(#" + id + "s)")
    .replace(/id="sun"/g, 'id="' + id + 'u"').replace(/url\(#sun\)/g, "url(#" + id + "u)")
    .replace(/stop-color="#25145e"/g, 'stop-color="' + dark + '"')
    .replace(/stop-color="#a52d78"/g, 'stop-color="' + mid + '"')
    .replace(/stop-color="#ff7948"/g, 'stop-color="' + mixHex(p, s, 0.55) + '"')
    .replace(/stop-color="#ffd16b"/g, 'stop-color="' + light + '"')
    .replace(/stop-color="#fff4ac"/g, 'stop-color="' + lighter + '"')
    .replace(/stop-color="#ffac4d"/g, 'stop-color="' + s + '"')
    .replace(/fill="#71346f"/g, 'fill="' + mixHex(back, "#000000", 0.25) + '"')
    .replace(/fill="#251744"/g, 'fill="' + mixHex(p, "#000000", 0.8) + '"')
    .replace(/fill="#120e2d"/g, 'fill="' + mixHex(p, "#000000", 0.86) + '"')
    .replace(/fill="#e85d78"/g, 'fill="' + mixHex(s, p, 0.4) + '"')
    .replace(/fill="#ff9e6d"/g, 'fill="' + light + '"')
    .replace(/fill="#ffcf70"/g, 'fill="' + s + '"')
    .replace(/fill="#ffe8a3"/g, 'fill="' + lighter + '"')
    .replace(/fill="#ffcc79"/g, 'fill="' + light + '"')
    .replace(/stroke="#f0a95d"/g, 'stroke="' + s + '"')
    .replace(/stroke="#ff9c66"/g, 'stroke="' + light + '"')
    .replace(/stroke="#ffcc79"/g, 'stroke="' + light + '"')
    .replace(/stroke="#ffd480"/g, 'stroke="' + lighter + '"');
}
// 2.74.00: Patch Auto — Game-Worn Jersey.
let jerseyInstance = 0;
function jerseyColors(team: Team) {
  if (team.abbr === "DAL") return {
    primary: team.primary, secondary: team.secondary, dark: "#00152d", ink: "#041e42",
    light: "#087fc6", mid: "#07518e", deep: "#032d5b", collar: "#032b54", collarStitch: "#116688",
    collarMid: "#aebbc3", stripe: "#a9bac3", accent: "#1260b5",
    frame1: "#075da5", frame2: "#0a4e91", frame3: "#0964ad", band: "#063c70", plate: "#07396f",
    stitch: "#8cacc8",
  };
  const primary = team.primary, secondary = team.secondary;
  const dark = mixHex(primary, "#000000", 0.65);
  const ink = lum(primary) > 0.32 ? mixHex(primary, "#000000", Math.min(0.75, (lum(primary) - 0.18) / lum(primary))) : primary;
  const base = lum(primary) > 0.48 ? mixHex(primary, "#000000", 0.28) : primary;
  const accent = lum(secondary) > 0.7 ? mixHex(secondary, primary, 0.45) : lum(secondary) < 0.16 ? mixHex(primary, "#ffffff", 0.25) : secondary;
  return {
    primary, secondary, dark, ink,
    light: mixHex(base, "#ffffff", 0.22), mid: base, deep: mixHex(primary, "#000000", 0.45),
    collar: mixHex(primary, "#000000", 0.5), collarStitch: ink,
    collarMid: mixHex(secondary, "#ffffff", 0.35), stripe: mixHex(secondary, "#ffffff", 0.2), accent,
    frame1: mixHex(ink, primary, 0.5), frame2: mixHex(ink, "#ffffff", 0.15), frame3: mixHex(ink, "#ffffff", 0.25),
    band: mixHex(ink, "#ffffff", 0.12), plate: mixHex(ink, primary, 0.45),
    stitch: mixHex(secondary, "#ffffff", 0.45),
  };
}
const JERSEY_BACK = "<svg viewBox=\"0 0 268 112\" preserveAspectRatio=\"none\" xmlns=\"http://www.w3.org/2000/svg\"> <defs><radialGradient id=\"__ID__-b1\" cx=\".36\" cy=\".45\" r=\".75\"><stop stop-color=\"__LIGHT__\" /><stop offset=\".55\" stop-color=\"__MID__\" /><stop offset=\"1\" stop-color=\"__DEEP__\" /></radialGradient> <linearGradient id=\"__ID__-b1s\" x2=\"1\" y2=\"1\"><stop stop-color=\"#fff\" stop-opacity=\".18\" /><stop offset=\".4\" stop-color=\"__DARK__\" stop-opacity=\".18\" /><stop offset=\".65\" stop-color=\"#fff\" stop-opacity=\".15\" /><stop offset=\"1\" stop-color=\"__DARK__\" stop-opacity=\".3\" /></linearGradient></defs> <rect width=\"268\" height=\"112\" fill=\"url(#__ID__-b1)\" /> <g opacity=\".13\" stroke=\"#fff\" fill=\"none\"><path d=\"M-10 0V112\" /><path d=\"M14 0V112\" /><path d=\"M38 0V112\" /><path d=\"M62 0V112\" /><path d=\"M86 0V112\" /><path d=\"M110 0V112\" /><path d=\"M134 0V112\" /><path d=\"M158 0V112\" /><path d=\"M182 0V112\" /><path d=\"M206 0V112\" /><path d=\"M230 0V112\" /><path d=\"M254 0V112\" /><path d=\"M278 0V112\" /><path d=\"M0 28H268M0 56H268M0 84H268\" /></g> <path d=\"M0 0H268V112H0Z\" fill=\"url(#__ID__-b1s)\" /> <path d=\"M43 0H159C146 36 56 36 43 0Z\" fill=\"#f5f5ed\" /> <path d=\"M53 0H149C136 28 66 28 53 0Z\" fill=\"__COLLARMID__\" /> <path d=\"M61 0H141C130 21 72 21 61 0Z\" fill=\"#f5f5ed\" /> <path d=\"M69 0C75 18 127 18 133 0Z\" fill=\"__COLLAR__\" /> <path d=\"M47 2C53 30 148 30 155 2\" fill=\"none\" stroke=\"__COLLARSTITCH__\" stroke-width=\".8\" stroke-dasharray=\"2 2\" /> <path d=\"M0 91L268 77V85L0 100Z\" fill=\"#f4f5ef\" opacity=\".9\" /> <path d=\"M0 102L268 88V94L0 108Z\" fill=\"__STRIPE__\" opacity=\".75\" /> </svg>";
const JERSEY_PATCH = "<svg viewBox=\"0 0 100 110\" xmlns=\"http://www.w3.org/2000/svg\"><defs> <pattern id=\"__ID__-p1-weave\" width=\"4\" height=\"4\" patternUnits=\"userSpaceOnUse\"> <path d=\"M0 .5H4M0 2.5H4\" stroke=\"#fff\" stroke-opacity=\".2\" stroke-width=\".7\" /> <path d=\"M.5 0V4M2.5 0V4\" stroke=\"#001020\" stroke-opacity=\".25\" stroke-width=\".8\" /> <path d=\"M1 1l1 1m1 0 1 1\" stroke=\"#fff\" stroke-opacity=\".12\" stroke-width=\".5\" /> </pattern> <linearGradient id=\"__ID__-p1-fold\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"> <stop stop-color=\"#000\" stop-opacity=\".32\" /><stop offset=\".16\" stop-color=\"#fff\" stop-opacity=\".08\" /> <stop offset=\".35\" stop-color=\"#fff\" stop-opacity=\".22\" /><stop offset=\".52\" stop-color=\"#000\" stop-opacity=\".12\" /> <stop offset=\".72\" stop-color=\"#fff\" stop-opacity=\".12\" /><stop offset=\"1\" stop-color=\"#000\" stop-opacity=\".4\" /> </linearGradient> <clipPath id=\"__ID__-p1-clip\"><path d=\"M14 5H86Q95 5 95 14V96Q95 105 86 105H14Q5 105 5 96V14Q5 5 14 5Z\" /></clipPath></defs> <path d=\"M14 5H86Q95 5 95 14V96Q95 105 86 105H14Q5 105 5 96V14Q5 5 14 5Z\" fill=\"__DARK__\" stroke=\"__DARK__\" stroke-width=\"9\" /> <path d=\"M14 5H86Q95 5 95 14V96Q95 105 86 105H14Q5 105 5 96V14Q5 5 14 5Z\" fill=\"#f4f1e6\" stroke=\"#eeeade\" stroke-width=\"7\" /> <g clip-path=\"url(#__ID__-p1-clip)\"> <rect width=\"100\" height=\"110\" fill=\"__PRIMARY__\" /> <path d=\"M0 0H30L19 110H0Z\" fill=\"#dce2e5\" /> <path d=\"M30 0L19 110\" stroke=\"#08182d\" stroke-width=\"3\" /> <path d=\"M72 0H100V110H62Z\" fill=\"__ACCENT__\" /> <path d=\"M0 77L100 65V80L0 92Z\" fill=\"#f8f5e9\" /> <path d=\"M0 92L100 80V98L0 110Z\" fill=\"#8e9ca3\" /> <path d=\"M0 74L100 62\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.2\" stroke-dasharray=\"3 2\" opacity=\".9\" /> <path d=\"M29 0L18 110M72 0L62 110\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1\" stroke-dasharray=\"3 2\" opacity=\".8\" /> <rect width=\"100\" height=\"110\" fill=\"url(#__ID__-p1-weave)\" /> <text x=\"51\" y=\"62\" text-anchor=\"middle\" font-size=\"__SIZE__\" fill=\"#fff\" stroke=\"__PRIMARY__\" stroke-width=\"5\" paint-order=\"stroke\" font-family=\"Impact, Arial Black, sans-serif\" font-weight=\"900\">__NUM__</text> <text x=\"51\" y=\"62\" text-anchor=\"middle\" font-size=\"__SIZE__\" fill=\"url(#__ID__-p1-weave)\" opacity=\".65\" font-family=\"Impact, Arial Black, sans-serif\" font-weight=\"900\">__NUM__</text> <rect width=\"100\" height=\"110\" fill=\"url(#__ID__-p1-fold)\" /> <rect x=\"8\" y=\"8\" width=\"84\" height=\"94\" rx=\"7\" fill=\"none\" stroke=\"#000\" stroke-opacity=\".22\" stroke-width=\"5\" /> </g> <path d=\"M14 3.5l2 6 M16 100.5l-2 6 M17 3.5l2 6 M19 100.5l-2 6 M20 3.5l2 6 M22 100.5l-2 6 M23 3.5l2 6 M25 100.5l-2 6 M26 3.5l2 6 M28 100.5l-2 6 M29 3.5l2 6 M31 100.5l-2 6 M32 3.5l2 6 M34 100.5l-2 6 M35 3.5l2 6 M37 100.5l-2 6 M38 3.5l2 6 M40 100.5l-2 6 M41 3.5l2 6 M43 100.5l-2 6 M44 3.5l2 6 M46 100.5l-2 6 M47 3.5l2 6 M49 100.5l-2 6 M50 3.5l2 6 M52 100.5l-2 6 M53 3.5l2 6 M55 100.5l-2 6 M56 3.5l2 6 M58 100.5l-2 6 M59 3.5l2 6 M61 100.5l-2 6 M62 3.5l2 6 M64 100.5l-2 6 M65 3.5l2 6 M67 100.5l-2 6 M68 3.5l2 6 M70 100.5l-2 6 M71 3.5l2 6 M73 100.5l-2 6 M74 3.5l2 6 M76 100.5l-2 6 M77 3.5l2 6 M79 100.5l-2 6 M80 3.5l2 6 M82 100.5l-2 6 M83 3.5l2 6 M85 100.5l-2 6 M3.5 16l6-2 M90.5 14l6 2 M3.5 19l6-2 M90.5 17l6 2 M3.5 22l6-2 M90.5 20l6 2 M3.5 25l6-2 M90.5 23l6 2 M3.5 28l6-2 M90.5 26l6 2 M3.5 31l6-2 M90.5 29l6 2 M3.5 34l6-2 M90.5 32l6 2 M3.5 37l6-2 M90.5 35l6 2 M3.5 40l6-2 M90.5 38l6 2 M3.5 43l6-2 M90.5 41l6 2 M3.5 46l6-2 M90.5 44l6 2 M3.5 49l6-2 M90.5 47l6 2 M3.5 52l6-2 M90.5 50l6 2 M3.5 55l6-2 M90.5 53l6 2 M3.5 58l6-2 M90.5 56l6 2 M3.5 61l6-2 M90.5 59l6 2 M3.5 64l6-2 M90.5 62l6 2 M3.5 67l6-2 M90.5 65l6 2 M3.5 70l6-2 M90.5 68l6 2 M3.5 73l6-2 M90.5 71l6 2 M3.5 76l6-2 M90.5 74l6 2 M3.5 79l6-2 M90.5 77l6 2 M3.5 82l6-2 M90.5 80l6 2 M3.5 85l6-2 M90.5 83l6 2 M3.5 88l6-2 M90.5 86l6 2 M3.5 91l6-2 M90.5 89l6 2 M3.5 94l6-2 M90.5 92l6 2 M3.5 97l6-2 M90.5 95l6 2\" stroke=\"#b9b8ad\" stroke-width=\"1.1\" /> <path d=\"M14 3.5l2 6 M16 100.5l-2 6 M17 3.5l2 6 M19 100.5l-2 6 M20 3.5l2 6 M22 100.5l-2 6 M23 3.5l2 6 M25 100.5l-2 6 M26 3.5l2 6 M28 100.5l-2 6 M29 3.5l2 6 M31 100.5l-2 6 M32 3.5l2 6 M34 100.5l-2 6 M35 3.5l2 6 M37 100.5l-2 6 M38 3.5l2 6 M40 100.5l-2 6 M41 3.5l2 6 M43 100.5l-2 6 M44 3.5l2 6 M46 100.5l-2 6 M47 3.5l2 6 M49 100.5l-2 6 M50 3.5l2 6 M52 100.5l-2 6 M53 3.5l2 6 M55 100.5l-2 6 M56 3.5l2 6 M58 100.5l-2 6 M59 3.5l2 6 M61 100.5l-2 6 M62 3.5l2 6 M64 100.5l-2 6 M65 3.5l2 6 M67 100.5l-2 6 M68 3.5l2 6 M70 100.5l-2 6 M71 3.5l2 6 M73 100.5l-2 6 M74 3.5l2 6 M76 100.5l-2 6 M77 3.5l2 6 M79 100.5l-2 6 M80 3.5l2 6 M82 100.5l-2 6 M83 3.5l2 6 M85 100.5l-2 6 M3.5 16l6-2 M90.5 14l6 2 M3.5 19l6-2 M90.5 17l6 2 M3.5 22l6-2 M90.5 20l6 2 M3.5 25l6-2 M90.5 23l6 2 M3.5 28l6-2 M90.5 26l6 2 M3.5 31l6-2 M90.5 29l6 2 M3.5 34l6-2 M90.5 32l6 2 M3.5 37l6-2 M90.5 35l6 2 M3.5 40l6-2 M90.5 38l6 2 M3.5 43l6-2 M90.5 41l6 2 M3.5 46l6-2 M90.5 44l6 2 M3.5 49l6-2 M90.5 47l6 2 M3.5 52l6-2 M90.5 50l6 2 M3.5 55l6-2 M90.5 53l6 2 M3.5 58l6-2 M90.5 56l6 2 M3.5 61l6-2 M90.5 59l6 2 M3.5 64l6-2 M90.5 62l6 2 M3.5 67l6-2 M90.5 65l6 2 M3.5 70l6-2 M90.5 68l6 2 M3.5 73l6-2 M90.5 71l6 2 M3.5 76l6-2 M90.5 74l6 2 M3.5 79l6-2 M90.5 77l6 2 M3.5 82l6-2 M90.5 80l6 2 M3.5 85l6-2 M90.5 83l6 2 M3.5 88l6-2 M90.5 86l6 2 M3.5 91l6-2 M90.5 89l6 2 M3.5 94l6-2 M90.5 92l6 2 M3.5 97l6-2 M90.5 95l6 2\" stroke=\"#fffef5\" stroke-width=\".65\" transform=\"translate(.3 -.3)\" /> <rect x=\"11\" y=\"11\" width=\"78\" height=\"88\" rx=\"5\" fill=\"none\" stroke=\"#fff9dc\" stroke-width=\"1.3\" stroke-dasharray=\"3.5 2.5\" /> </svg>";
function PatchJerseyArt(p: { card: Card; compact: boolean }): ReactNode {
  const player = playerOf(p.card.playerId), team = player.team;
  const [instance] = useState(() => ++jerseyInstance);
  const prefix = "glj-" + p.card.uid.replace(/[^a-zA-Z0-9_-]/g, "_") + "-" + instance;
  const colors: Record<string, string> = jerseyColors(team);
  const num = String(player.num);
  const bg = (template: string): CSSProperties => {
    const svg = template.replace(/__([A-Z]+)__/g, (_: string, key: string): string => {
      if (key === "ID") return prefix;
      if (key === "NUM") return num;
      if (key === "SIZE") return num.length > 2 ? "32" : "46";
      const color = Object.keys(colors).find((k) => k.toUpperCase() === key);
      return color ? colors[color] as string : "";
    });
    return { backgroundImage: 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")', backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" };
  };
  return <div className="glj-artwork"><div className="glj-back" style={bg(JERSEY_BACK)} /><div className="glj-patch" role="img" aria-label={"Jersey patch " + num} style={bg(JERSEY_PATCH)} /></div>;
}

// 2.75.00: Techno — three persistent art styles sharing one rarity.
let technoInstance = 0;
const technoStyleOf = (card: Card): TechnoStyle => validTechnoStyle(card.ts) ? card.ts : (hashStr(card.uid) % 3) as TechnoStyle;
const TECHNO_ART: string[] = ["<svg viewBox=\"0 0 268 150\" preserveAspectRatio=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><defs><radialGradient id=\"cbg\" cx=\".5\" cy=\".5\" r=\".7\"><stop stop-color=\"__TEAMGLOW__\" /><stop offset=\".45\" stop-color=\"#071a35\" /><stop offset=\"1\" stop-color=\"#030711\" /></radialGradient><linearGradient id=\"chip\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#64748b\" /><stop offset=\".15\" stop-color=\"#151e30\" /><stop offset=\".5\" stop-color=\"#030712\" /><stop offset=\".85\" stop-color=\"#25344c\" /><stop offset=\"1\" stop-color=\"#8b9bb0\" /></linearGradient><radialGradient id=\"core\"><stop stop-color=\"#0d5275\" /><stop offset=\".65\" stop-color=\"#071d38\" /><stop offset=\"1\" stop-color=\"#030b19\" /></radialGradient><pattern id=\"dots\" width=\"10\" height=\"10\" patternUnits=\"userSpaceOnUse\"><circle cx=\"1\" cy=\"1\" r=\".65\" fill=\"#8fa9c4\" opacity=\".22\" /></pattern><filter id=\"cf\" x=\"-30%\" y=\"-30%\" width=\"160%\" height=\"160%\"><feGaussianBlur stdDeviation=\"2.2\" /></filter></defs><rect width=\"268\" height=\"150\" fill=\"url(#cbg)\" /><rect width=\"268\" height=\"150\" fill=\"url(#dots)\" /><g><path d=\"M0 20H28L43 35H88L101 48\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 20H28L43 35H88L101 48\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"101.0\" cy=\"48.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"101.0\" cy=\"48.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 31H22L38 47H70L88 65H96\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 31H22L38 47H70L88 65H96\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"65.0\" cy=\"96.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"65.0\" cy=\"96.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 44H15L36 65H57L70 78H91\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 44H15L36 65H57L70 78H91\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"78.0\" cy=\"91.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"78.0\" cy=\"91.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 61H12L30 79H51L63 91H96\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 61H12L30 79H51L63 91H96\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"91.0\" cy=\"96.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"91.0\" cy=\"96.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 80H20L39 99H80L91 108H111\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 80H20L39 99H80L91 108H111\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"108.0\" cy=\"111.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"108.0\" cy=\"111.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 94H13L36 117H72L84 127H112\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 94H13L36 117H72L84 127H112\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"127.0\" cy=\"112.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"127.0\" cy=\"112.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 111H9L35 137H88\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 111H9L35 137H88\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"137.0\" cy=\"88.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"137.0\" cy=\"88.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 139H18L29 148H119\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 139H18L29 148H119\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"148.0\" cy=\"119.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"148.0\" cy=\"119.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M58 0V16L73 31H101L111 21\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M58 0V16L73 31H101L111 21\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"111.0\" cy=\"21.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"111.0\" cy=\"21.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M83 0V10L94 21H119L128 12V0\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M83 0V10L94 21H119L128 12V0\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"12.0\" cy=\"0.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"12.0\" cy=\"0.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M112 0V5\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M112 0V5\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"0.0\" cy=\"5.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"0.0\" cy=\"5.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 7H43L57 21\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 7H43L57 21\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"57.0\" cy=\"21.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"57.0\" cy=\"21.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M44 149V132L53 123H64\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M44 149V132L53 123H64\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"123.0\" cy=\"64.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"123.0\" cy=\"64.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M119 149V132L128 123\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M119 149V132L128 123\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"128.0\" cy=\"123.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"128.0\" cy=\"123.0\" r=\"1.3\" fill=\"#fff\" /><rect x=\"7\" y=\"120\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M9 120v6M17 120v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /><rect x=\"49\" y=\"52\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M51 52v6M59 52v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /><rect x=\"57\" y=\"105\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M59 105v6M67 105v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /><rect x=\"25\" y=\"8\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M27 8v6M35 8v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /></g><g transform=\"translate(268 0) scale(-1 1)\"><path d=\"M0 20H28L43 35H88L101 48\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 20H28L43 35H88L101 48\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"101.0\" cy=\"48.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"101.0\" cy=\"48.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 31H22L38 47H70L88 65H96\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 31H22L38 47H70L88 65H96\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"65.0\" cy=\"96.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"65.0\" cy=\"96.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 44H15L36 65H57L70 78H91\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 44H15L36 65H57L70 78H91\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"78.0\" cy=\"91.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"78.0\" cy=\"91.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 61H12L30 79H51L63 91H96\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 61H12L30 79H51L63 91H96\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"91.0\" cy=\"96.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"91.0\" cy=\"96.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 80H20L39 99H80L91 108H111\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 80H20L39 99H80L91 108H111\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"108.0\" cy=\"111.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"108.0\" cy=\"111.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 94H13L36 117H72L84 127H112\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 94H13L36 117H72L84 127H112\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"127.0\" cy=\"112.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"127.0\" cy=\"112.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 111H9L35 137H88\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 111H9L35 137H88\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"137.0\" cy=\"88.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"137.0\" cy=\"88.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 139H18L29 148H119\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 139H18L29 148H119\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"148.0\" cy=\"119.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"148.0\" cy=\"119.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M58 0V16L73 31H101L111 21\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M58 0V16L73 31H101L111 21\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"111.0\" cy=\"21.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"111.0\" cy=\"21.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M83 0V10L94 21H119L128 12V0\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M83 0V10L94 21H119L128 12V0\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"12.0\" cy=\"0.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"12.0\" cy=\"0.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M112 0V5\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M112 0V5\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"0.0\" cy=\"5.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"0.0\" cy=\"5.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M0 7H43L57 21\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M0 7H43L57 21\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"57.0\" cy=\"21.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"57.0\" cy=\"21.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M44 149V132L53 123H64\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M44 149V132L53 123H64\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"123.0\" cy=\"64.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#19f4ff\" stroke-width=\"1.4\" /><circle cx=\"123.0\" cy=\"64.0\" r=\"1.3\" fill=\"#fff\" /><path d=\"M119 149V132L128 123\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"4\" opacity=\".48\" filter=\"url(#cf)\" /><path d=\"M119 149V132L128 123\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"1.25\" stroke-linejoin=\"round\" /><circle cx=\"128.0\" cy=\"123.0\" r=\"3.2\" fill=\"#030915\" stroke=\"#ff2bd6\" stroke-width=\"1.4\" /><circle cx=\"128.0\" cy=\"123.0\" r=\"1.3\" fill=\"#fff\" /><rect x=\"7\" y=\"120\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M9 120v6M17 120v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /><rect x=\"49\" y=\"52\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M51 52v6M59 52v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /><rect x=\"57\" y=\"105\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M59 105v6M67 105v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /><rect x=\"25\" y=\"8\" width=\"12\" height=\"6\" rx=\"1\" fill=\"#111827\" stroke=\"#708096\" stroke-width=\".7\" /><path d=\"M27 8v6M35 8v6\" stroke=\"#d5e2ed\" stroke-width=\"1.5\" /></g><g stroke=\"#a8b8c9\" stroke-width=\"3\"><path d=\"M102 15v10M102 125v10M74 43h10M184 43h10\" /><path d=\"M110 15v10M110 125v10M74 51h10M184 51h10\" /><path d=\"M118 15v10M118 125v10M74 59h10M184 59h10\" /><path d=\"M126 15v10M126 125v10M74 67h10M184 67h10\" /><path d=\"M134 15v10M134 125v10M74 75h10M184 75h10\" /><path d=\"M142 15v10M142 125v10M74 83h10M184 83h10\" /><path d=\"M150 15v10M150 125v10M74 91h10M184 91h10\" /><path d=\"M158 15v10M158 125v10M74 99h10M184 99h10\" /><path d=\"M166 15v10M166 125v10M74 107h10M184 107h10\" /></g><path d=\"M101 22H167L187 42V108L167 128H101L81 108V42Z\" fill=\"url(#chip)\" stroke=\"#aab8c9\" stroke-width=\"1.5\" /><path d=\"M104 29H164L180 45V105L164 121H104L88 105V45Z\" fill=\"url(#core)\" stroke=\"__TEAMACCENT__\" stroke-width=\"1.5\" /><path d=\"M109 35H159L174 50V100L159 115H109L94 100V50Z\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\".8\" opacity=\".8\" /><path d=\"M101 22H167L187 42\" fill=\"none\" stroke=\"#19f4ff\" stroke-width=\"2\" /><path d=\"M81 108L101 128H167\" fill=\"none\" stroke=\"#ff2bd6\" stroke-width=\"2\" /></svg>", "<svg viewBox=\"0 0 268 150\" preserveAspectRatio=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><defs><radialGradient id=\"hbg\"><stop stop-color=\"#125c45\" /><stop offset=\".5\" stop-color=\"#06372e\" /><stop offset=\"1\" stop-color=\"#021b20\" /></radialGradient><linearGradient id=\"hsweep\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#caff55\" stop-opacity=\".4\" /><stop offset=\"1\" stop-color=\"#caff55\" stop-opacity=\"0\" /></linearGradient><pattern id=\"hgrid\" width=\"14\" height=\"14\" patternUnits=\"userSpaceOnUse\"><path d=\"M14 0H0V14\" fill=\"none\" stroke=\"#a5ff70\" stroke-opacity=\".12\" stroke-width=\".6\" /></pattern></defs><rect width=\"268\" height=\"150\" fill=\"url(#hbg)\" /><rect width=\"268\" height=\"150\" fill=\"url(#hgrid)\" /><g fill=\"none\" stroke=\"#b6ff3b\"><path d=\"M0 75H268M134 0V150\" opacity=\".25\" stroke-dasharray=\"3 3\" /><circle cx=\"134\" cy=\"75\" r=\"70\" opacity=\".25\" /><circle cx=\"134\" cy=\"75\" r=\"52\" opacity=\".65\" stroke=\"__TEAMACCENT__\" /><circle cx=\"134\" cy=\"75\" r=\"38\" opacity=\".3\" stroke-dasharray=\"2 4\" /><path d=\"M191.0 75.0L199.0 75.0M194.7 81.4L198.6 81.8M193.7 87.7L197.6 88.5M192.0 93.9L195.8 95.1M189.7 99.8L193.4 101.4M183.4 103.5L190.3 107.5M183.4 110.9L186.6 113.2M179.3 115.8L182.3 118.5M174.8 120.3L177.5 123.3M169.9 124.4L172.2 127.6M162.5 124.4L166.5 131.3M158.8 130.7L160.4 134.4M152.9 133.0L154.1 136.8M146.7 134.7L147.5 138.6M140.4 135.7L140.8 139.6M134.0 132.0L134.0 140.0M127.6 135.7L127.2 139.6M121.3 134.7L120.5 138.6M115.1 133.0L113.9 136.8M109.2 130.7L107.6 134.4M105.5 124.4L101.5 131.3M98.1 124.4L95.8 127.6M93.2 120.3L90.5 123.3M88.7 115.8L85.7 118.5M84.6 110.9L81.4 113.2M84.6 103.5L77.7 107.5M78.3 99.8L74.6 101.4M76.0 93.9L72.2 95.1M74.3 87.7L70.4 88.5M73.3 81.4L69.4 81.8M77.0 75.0L69.0 75.0M73.3 68.6L69.4 68.2M74.3 62.3L70.4 61.5M76.0 56.1L72.2 54.9M78.3 50.2L74.6 48.6M84.6 46.5L77.7 42.5M84.6 39.1L81.4 36.8M88.7 34.2L85.7 31.5M93.2 29.7L90.5 26.7M98.1 25.6L95.8 22.4M105.5 25.6L101.5 18.7M109.2 19.3L107.6 15.6M115.1 17.0L113.9 13.2M121.3 15.3L120.5 11.4M127.6 14.3L127.2 10.4M134.0 18.0L134.0 10.0M140.4 14.3L140.8 10.4M146.7 15.3L147.5 11.4M152.9 17.0L154.1 13.2M158.8 19.3L160.4 15.6M162.5 25.6L166.5 18.7M169.9 25.6L172.2 22.4M174.8 29.7L177.5 26.7M179.3 34.2L182.3 31.5M183.4 39.1L186.6 36.8M183.4 46.5L190.3 42.5M189.7 50.2L193.4 48.6M192.0 56.1L195.8 54.9M193.7 62.3L197.6 61.5M194.7 68.6L198.6 68.2\" opacity=\".7\" /><path d=\"M134 23A52 52 0 0 1 184 88\" stroke=\"#e5ffb0\" stroke-width=\"3\" /><path d=\"M134 127A52 52 0 0 1 84 62\" stroke=\"#b6ff3b\" stroke-width=\"3\" /><path d=\"M60 29V15H80M188 15H208V29M208 121V135H188M80 135H60V121\" stroke-width=\"2.5\" /><path d=\"M54 75H65M203 75H214M134 8V17M134 133V142\" stroke-width=\"1.5\" /><ellipse cx=\"134\" cy=\"75\" rx=\"98\" ry=\"25\" transform=\"rotate(-18 134 75)\" opacity=\".3\" stroke-dasharray=\"8 4 2 4\" /></g><path d=\"M134 75L134 23A52 52 0 0 1 179 49Z\" fill=\"url(#hsweep)\" /><rect x=\"12\" y=\"94.0\" width=\"2\" height=\"12\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"16\" y=\"92.0\" width=\"2\" height=\"16\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"20\" y=\"91.5\" width=\"2\" height=\"17\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"24\" y=\"95.5\" width=\"2\" height=\"9\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"28\" y=\"94.5\" width=\"2\" height=\"11\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"32\" y=\"97.0\" width=\"2\" height=\"6\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"36\" y=\"96.5\" width=\"2\" height=\"7\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"40\" y=\"95.5\" width=\"2\" height=\"9\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"44\" y=\"94.0\" width=\"2\" height=\"12\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"48\" y=\"89.5\" width=\"2\" height=\"21\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"52\" y=\"94.5\" width=\"2\" height=\"11\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"56\" y=\"91.5\" width=\"2\" height=\"17\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"60\" y=\"87.5\" width=\"2\" height=\"25\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"64\" y=\"97.5\" width=\"2\" height=\"5\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"68\" y=\"90.5\" width=\"2\" height=\"19\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"201\" y=\"90.0\" width=\"2\" height=\"20\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"205\" y=\"90.5\" width=\"2\" height=\"19\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"209\" y=\"91.5\" width=\"2\" height=\"17\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"213\" y=\"90.0\" width=\"2\" height=\"20\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"217\" y=\"88.5\" width=\"2\" height=\"23\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"221\" y=\"94.5\" width=\"2\" height=\"11\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"225\" y=\"91.5\" width=\"2\" height=\"17\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"229\" y=\"96.5\" width=\"2\" height=\"7\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"233\" y=\"90.0\" width=\"2\" height=\"20\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"237\" y=\"94.0\" width=\"2\" height=\"12\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"241\" y=\"97.5\" width=\"2\" height=\"5\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"245\" y=\"93.5\" width=\"2\" height=\"13\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"249\" y=\"89.5\" width=\"2\" height=\"21\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"253\" y=\"91.0\" width=\"2\" height=\"18\" fill=\"#b6ff3b\" opacity=\".65\" /><rect x=\"257\" y=\"90.0\" width=\"2\" height=\"20\" fill=\"#b6ff3b\" opacity=\".65\" /><g font-family=\"ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace\" fill=\"#c9ff79\" font-size=\"7\" font-weight=\"700\"><text x=\"8\" y=\"51\">TARGET</text><text x=\"8\" y=\"62\" fill=\"#fff\" font-size=\"11\">LOCKED</text><text x=\"260\" y=\"51\" text-anchor=\"end\">PLAYER ID</text><text x=\"260\" y=\"62\" text-anchor=\"end\" fill=\"#fff\" font-size=\"11\">__PLAYERID__</text></g><circle cx=\"30\" cy=\"76\" r=\"2\" fill=\"#b6ff3b\" /><circle cx=\"227\" cy=\"78\" r=\"2\" fill=\"#b6ff3b\" /></svg>", "<svg viewBox=\"0 0 268 150\" preserveAspectRatio=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><defs><linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#10052f\" /><stop offset=\".48\" stop-color=\"#4b087c\" /><stop offset=\".72\" stop-color=\"#d41488\" /><stop offset=\"1\" stop-color=\"#ff7a45\" /></linearGradient><linearGradient id=\"sun\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#fff27a\" /><stop offset=\".45\" stop-color=\"#ffb52e\" /><stop offset=\".8\" stop-color=\"#ff496e\" /><stop offset=\"1\" stop-color=\"#ff168f\" /></linearGradient><linearGradient id=\"floor\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#45105f\" /><stop offset=\".3\" stop-color=\"#21083f\" /><stop offset=\"1\" stop-color=\"#09051e\" /></linearGradient><mask id=\"sunmask\"><rect width=\"268\" height=\"150\" fill=\"#fff\" /><rect x=\"65\" y=\"62\" width=\"140\" height=\"1.5\" fill=\"#000\" /><rect x=\"65\" y=\"70\" width=\"140\" height=\"2.2\" fill=\"#000\" /><rect x=\"65\" y=\"78\" width=\"140\" height=\"3\" fill=\"#000\" /><rect x=\"65\" y=\"86\" width=\"140\" height=\"4\" fill=\"#000\" /><rect x=\"65\" y=\"94\" width=\"140\" height=\"5\" fill=\"#000\" /></mask><filter id=\"sf\" x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\"><feGaussianBlur stdDeviation=\"6\" /></filter></defs><rect width=\"268\" height=\"150\" fill=\"url(#sky)\" /><circle cx=\"63.3\" cy=\"9.3\" r=\"1.2\" fill=\"#fff\" opacity=\"0.61\" /><circle cx=\"24.1\" cy=\"1.8\" r=\"1\" fill=\"#fff\" opacity=\"0.82\" /><circle cx=\"205.1\" cy=\"20.0\" r=\"1\" fill=\"#fff\" opacity=\"0.48\" /><circle cx=\"46.3\" cy=\"9.6\" r=\"0.7\" fill=\"#fff\" opacity=\"0.91\" /><circle cx=\"6.9\" cy=\"57.7\" r=\"1\" fill=\"#fff\" opacity=\"0.82\" /><circle cx=\"51.8\" cy=\"27.9\" r=\"1\" fill=\"#fff\" opacity=\"0.36\" /><circle cx=\"162.4\" cy=\"60.5\" r=\"0.7\" fill=\"#fff\" opacity=\"0.42\" /><circle cx=\"126.9\" cy=\"8.0\" r=\"1\" fill=\"#fff\" opacity=\"0.30\" /><circle cx=\"78.2\" cy=\"63.4\" r=\"1\" fill=\"#fff\" opacity=\"0.85\" /><circle cx=\"136.2\" cy=\"37.3\" r=\"1\" fill=\"#fff\" opacity=\"0.58\" /><circle cx=\"43.2\" cy=\"27.5\" r=\"0.5\" fill=\"#fff\" opacity=\"0.35\" /><circle cx=\"124.0\" cy=\"89.8\" r=\"1.2\" fill=\"#fff\" opacity=\"0.76\" /><circle cx=\"38.9\" cy=\"60.6\" r=\"0.5\" fill=\"#fff\" opacity=\"0.57\" /><circle cx=\"54.3\" cy=\"56.9\" r=\"1\" fill=\"#fff\" opacity=\"0.42\" /><circle cx=\"116.8\" cy=\"53.0\" r=\"0.7\" fill=\"#fff\" opacity=\"0.89\" /><circle cx=\"27.1\" cy=\"5.5\" r=\"0.7\" fill=\"#fff\" opacity=\"0.48\" /><circle cx=\"156.0\" cy=\"77.6\" r=\"0.5\" fill=\"#fff\" opacity=\"0.52\" /><circle cx=\"47.6\" cy=\"41.3\" r=\"0.5\" fill=\"#fff\" opacity=\"0.53\" /><circle cx=\"22.1\" cy=\"86.8\" r=\"1\" fill=\"#fff\" opacity=\"0.78\" /><circle cx=\"257.2\" cy=\"1.6\" r=\"1\" fill=\"#fff\" opacity=\"0.51\" /><circle cx=\"41.0\" cy=\"58.7\" r=\"0.5\" fill=\"#fff\" opacity=\"0.49\" /><circle cx=\"51.3\" cy=\"40.0\" r=\"0.7\" fill=\"#fff\" opacity=\"0.46\" /><circle cx=\"160.5\" cy=\"14.3\" r=\"0.5\" fill=\"#fff\" opacity=\"0.54\" /><circle cx=\"121.9\" cy=\"32.9\" r=\"1\" fill=\"#fff\" opacity=\"0.95\" /><circle cx=\"153.2\" cy=\"39.5\" r=\"0.7\" fill=\"#fff\" opacity=\"0.58\" /><circle cx=\"55.7\" cy=\"5.3\" r=\"0.5\" fill=\"#fff\" opacity=\"0.78\" /><circle cx=\"159.6\" cy=\"87.4\" r=\"0.5\" fill=\"#fff\" opacity=\"0.66\" /><circle cx=\"156.2\" cy=\"28.9\" r=\"0.5\" fill=\"#fff\" opacity=\"0.38\" /><circle cx=\"141.8\" cy=\"69.6\" r=\"1.2\" fill=\"#fff\" opacity=\"0.72\" /><circle cx=\"53.7\" cy=\"18.2\" r=\"1.2\" fill=\"#fff\" opacity=\"0.57\" /><circle cx=\"9.9\" cy=\"37.9\" r=\"0.7\" fill=\"#fff\" opacity=\"0.72\" /><circle cx=\"114.7\" cy=\"19.4\" r=\"0.7\" fill=\"#fff\" opacity=\"0.32\" /><circle cx=\"68.2\" cy=\"21.8\" r=\"0.7\" fill=\"#fff\" opacity=\"0.80\" /><circle cx=\"111.8\" cy=\"23.6\" r=\"1\" fill=\"#fff\" opacity=\"0.33\" /><circle cx=\"248.7\" cy=\"50.9\" r=\"1.2\" fill=\"#fff\" opacity=\"0.93\" /><circle cx=\"175.0\" cy=\"78.4\" r=\"0.5\" fill=\"#fff\" opacity=\"0.62\" /><circle cx=\"24.9\" cy=\"19.0\" r=\"0.7\" fill=\"#fff\" opacity=\"0.52\" /><circle cx=\"176.1\" cy=\"72.0\" r=\"1\" fill=\"#fff\" opacity=\"0.83\" /><circle cx=\"141.5\" cy=\"58.9\" r=\"1\" fill=\"#fff\" opacity=\"0.52\" /><circle cx=\"105.1\" cy=\"44.7\" r=\"1\" fill=\"#fff\" opacity=\"0.93\" /><circle cx=\"179.1\" cy=\"4.0\" r=\"0.7\" fill=\"#fff\" opacity=\"0.80\" /><circle cx=\"72.2\" cy=\"77.1\" r=\"0.7\" fill=\"#fff\" opacity=\"0.75\" /><circle cx=\"124.5\" cy=\"42.5\" r=\"1.2\" fill=\"#fff\" opacity=\"0.90\" /><circle cx=\"58.6\" cy=\"0.3\" r=\"0.7\" fill=\"#fff\" opacity=\"0.31\" /><circle cx=\"234.9\" cy=\"10.4\" r=\"1.2\" fill=\"#fff\" opacity=\"0.87\" /><circle cx=\"147.6\" cy=\"79.1\" r=\"0.7\" fill=\"#fff\" opacity=\"0.41\" /><circle cx=\"163.0\" cy=\"73.7\" r=\"1.2\" fill=\"#fff\" opacity=\"0.89\" /><circle cx=\"117.8\" cy=\"7.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.62\" /><circle cx=\"231.7\" cy=\"54.7\" r=\"0.7\" fill=\"#fff\" opacity=\"0.33\" /><circle cx=\"21.4\" cy=\"79.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.49\" /><circle cx=\"93.0\" cy=\"6.7\" r=\"1.2\" fill=\"#fff\" opacity=\"0.55\" /><circle cx=\"211.0\" cy=\"28.0\" r=\"0.7\" fill=\"#fff\" opacity=\"0.79\" /><circle cx=\"229.3\" cy=\"36.0\" r=\"0.5\" fill=\"#fff\" opacity=\"0.37\" /><circle cx=\"166.4\" cy=\"79.7\" r=\"1.2\" fill=\"#fff\" opacity=\"0.57\" /><circle cx=\"190.6\" cy=\"40.0\" r=\"0.7\" fill=\"#fff\" opacity=\"0.71\" /><circle cx=\"249.2\" cy=\"43.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.82\" /><circle cx=\"44.9\" cy=\"78.7\" r=\"0.7\" fill=\"#fff\" opacity=\"0.76\" /><circle cx=\"87.5\" cy=\"77.4\" r=\"1\" fill=\"#fff\" opacity=\"0.65\" /><circle cx=\"242.3\" cy=\"63.9\" r=\"0.5\" fill=\"#fff\" opacity=\"0.72\" /><circle cx=\"32.4\" cy=\"10.0\" r=\"1.2\" fill=\"#fff\" opacity=\"0.64\" /><circle cx=\"139.6\" cy=\"37.0\" r=\"1\" fill=\"#fff\" opacity=\"0.53\" /><circle cx=\"205.5\" cy=\"88.7\" r=\"0.5\" fill=\"#fff\" opacity=\"0.74\" /><circle cx=\"163.4\" cy=\"28.2\" r=\"1.2\" fill=\"#fff\" opacity=\"0.81\" /><circle cx=\"152.3\" cy=\"84.3\" r=\"1.2\" fill=\"#fff\" opacity=\"0.70\" /><circle cx=\"118.5\" cy=\"12.7\" r=\"1\" fill=\"#fff\" opacity=\"0.94\" /><circle cx=\"134\" cy=\"61\" r=\"51\" fill=\"#ff3d91\" opacity=\".55\" filter=\"url(#sf)\" /><circle cx=\"134\" cy=\"59\" r=\"49\" fill=\"url(#sun)\" mask=\"url(#sunmask)\" /><path d=\"M0 99L0 72L21 83L43 53L62 77L82 66L105 99M163 99L188 65L207 79L228 50L249 76L268 61V99Z\" fill=\"#28094f\" stroke=\"#ff4de1\" stroke-width=\"1.2\" /><path d=\"M43 53L48 78L38 99M43 53L62 77L82 66L80 99M228 50L224 76L239 99M228 50L207 79L188 65L192 99M0 72L21 83L17 99M268 61L249 76L252 99\" fill=\"none\" stroke=\"__TEAMACCENT2__\" stroke-width=\".8\" /><path d=\"M0 99L25 87L49 96L75 82L99 99M170 99L193 84L215 94L242 81L268 92V99Z\" fill=\"#16062f\" stroke=\"#26eaff\" stroke-width=\"1\" /><rect y=\"98\" width=\"268\" height=\"52\" fill=\"url(#floor)\" /><path d=\"M134 98L-420 150M134 98L-364 150M134 98L-308 150M134 98L-252 150M134 98L-196 150M134 98L-140 150M134 98L-84 150M134 98L-28 150M134 98L28 150M134 98L84 150M134 98L140 150M134 98L196 150M134 98L252 150M134 98L308 150M134 98L364 150M134 98L420 150M134 98L476 150M134 98L532 150M134 98L588 150M134 98L644 150M134 98L700 150M0 99H268M0 103H268M0 108H268M0 115H268M0 124H268M0 136H268M0 150H268\" stroke=\"#ff2bd6\" stroke-width=\"3\" opacity=\".25\" /><path d=\"M134 98L-420 150M134 98L-364 150M134 98L-308 150M134 98L-252 150M134 98L-196 150M134 98L-140 150M134 98L-84 150M134 98L-28 150M134 98L28 150M134 98L84 150M134 98L140 150M134 98L196 150M134 98L252 150M134 98L308 150M134 98L364 150M134 98L420 150M134 98L476 150M134 98L532 150M134 98L588 150M134 98L644 150M134 98L700 150M0 99H268M0 103H268M0 108H268M0 115H268M0 124H268M0 136H268M0 150H268\" stroke=\"#f14cff\" stroke-width=\".9\" /><path d=\"M0 98H268\" stroke=\"__TEAMACCENT__\" stroke-width=\"1.5\" /></svg>"];
function TechnoArt(p: { card: Card }): ReactNode {
  const player = playerOf(p.card.playerId), team = player.team;
  const [instance] = useState(() => ++technoInstance);
  const prefix = "glt-" + p.card.uid.replace(/[^a-zA-Z0-9_-]/g, "_") + "-" + instance;
  const accent = lum(team.primary) < 0.25 ? mixHex(team.primary, team.secondary, 0.55) : team.primary;
  const svg = (TECHNO_ART[technoStyleOf(p.card)] as string)
    .replace(/__TEAMACCENT__/g, accent)
    .replace(/__TEAMACCENT2__/g, team.secondary)
    .replace(/__TEAMGLOW__/g, mixHex("#123b61", team.primary, 0.55))
    .replace(/__PLAYERID__/g, team.abbr + "-" + String(player.num).padStart(3, "0"))
    .replace(/id="/g, 'id="' + prefix + '-')
    .replace(/url\(#/g, "url(#" + prefix + "-");
  return <div className="glt-artwork" style={{ backgroundImage: 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")' }} />;
}
function VariantArt(p: { card: Card; compact: boolean }): ReactNode {
  const k = p.card.rarity, c = p.compact, player = playerOf(p.card.playerId), team = player.team;
  const svgStyle: CSSProperties = { position: "absolute", width: "100%", height: "100%", inset: 0 };
  if (k === "mosaic") return <div className="glv-art glv-art-mosaic" dangerouslySetInnerHTML={{ __html: MOSAIC_SVG }} />;
  if (k === "holo") return <div className="glv-art glv-art-holo" dangerouslySetInnerHTML={{ __html: HOLO_SVG }} />;
  if (k === "downtown") return <div className="glv-art glv-art-downtown" dangerouslySetInnerHTML={{ __html: downtownSvg(team, p.card.uid) }} />;
  if (k === "black") return <div className="glv-art glv-art-black"><svg viewBox="0 0 300 120" preserveAspectRatio="none" style={svgStyle}><g fill="none" stroke="#d9af54"><path d="M0 0L100 120M30 0L130 120M300 0L200 120M270 0L170 120M0 120L150 0L300 120M0 80L150-20L300 80" opacity=".24" /><path d="M45 5H255L270 20V100L255 115H45L30 100V20Z" opacity=".7" /><path d="M48 10H252L265 23V97L252 110H48L35 97V23Z" opacity=".35" /></g><g fill="#ffe49b"><path d="M22 53l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" /><path d="M278 53l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" /></g></svg></div>;
  if (k === "techno") return <TechnoArt card={p.card} />;
  if (k === "patch") return <PatchJerseyArt card={p.card} compact={c} />;
  if (k === "rauto") return <div className="glv-art glv-art-rookie"><div className={"glv-rc" + (c ? " glv-rc-c" : "")}><b>RC</b><span>2026</span></div></div>;
  return null;
}

// 2.68.00: the six new variants are priced above the existing tier just below them on the ladder, because they look cooler:
// Holo/Prizm above Gold, Mosaic above Autograph, Patch Auto about 2.2x Autograph, Rookie Auto above Patch Auto,
// Black Gold /10 clearly above Patch Auto but well below the 1/1, and Downtown just under Black Gold /10.
// Each is a multiple of the same player's existing tiers, so values still move with the weekly market.
const variantValue = (p: Player, r: RarityId, via: PackId): number => {
  const v = (x: RarityId): number => valueOf(p, x, via);
  const silver = v("silver"), gold = v("gold"), auto = v("auto"), one = v("super");
  const holo = Math.max(Math.round(Math.max(gold, silver) * 1.3), silver + 1);
  const mosaic = Math.max(Math.round(auto * 1.4), Math.max(gold, holo) + 1);
  const patch = Math.max(Math.round(auto * 2.2), mosaic + 1);
  const rauto = Math.max(Math.round(auto * 2.6), patch + 1);
  const downtown = Math.max(Math.round(auto * 3.5), rauto + 1);
  const black = Math.max(Math.round(auto * 3.9), downtown + 1);
  const out: Partial<Record<RarityId, number>> = { holo, mosaic, patch, rauto, downtown, black };
  void one;
  return out[r] ?? v("base");
};
const valueOf = (p: Player, r: RarityId, via: PackId = p.packId): number => {
  if (r === "techno") return technoValue(p, marketMult(p.name));
  if (isVariant(r)) return variantValue(p, r, via);
  if (r === "super" && (activeChaseIds(p.id) || LEGACY_HOME_CHASE_IDS.has(p.id) || ((RB_CHASE_IDS.has(p.id) || LEGACY_RB_CHASE_IDS.has(p.id)) && isRebirthPack(via)))) return chaseValueOf(p);
  // Gridiron Kings, Defensive Walls and Rookie Phenoms sell in a tight band around 200, the same in every pack they drop in.
  if (r === "kings" || r === "walls") return 350 + Math.round(((hashStr(p.id + "|" + r + "|v") % 1000) / 1000) * 100);
  if (r === "phenom") return 1000 + Math.round(((hashStr(p.id + "|" + r + "|v") % 1000) / 1000) * 500);
  // Rising Stars and Stars Gold cards sell in a tight band around the 70s.
  if (r === "gold" && (via === "rookie" || via === "stars")) {
    const pool = rpool(via, "gold", true);
    const list = (pool.length ? pool : valuePoolOf(via)).map((x) => ({ id: x.id, v: preValue(x, "gold", via) }));
    list.sort((a, b) => a.v - b.v || a.id.localeCompare(b.id));
    const i = Math.max(0, list.findIndex((x) => x.id === p.id));
    const t = list.length <= 1 ? 0.5 : i / (list.length - 1);
    return 70 + Math.round(t * 9);
  }
  const n = preValue(p, r, via) + Math.round(((hashStr(p.id + "|" + r + "|v") % 1000) / 1000) * 0.3 * (FLOOR_V[via][r] ?? 0));
  // Player of the Week cards pay about 1.75x their previous sell value, in every pack they can drop in.
  return r === "potw" ? Math.round(n * 1.75) : n;
};
const sourceOf = (c: Card): PackId => (c.via && c.via !== "free" ? c.via : c.packId);
// Chase 1/1s keep their home pack's look and identity even if they were pulled from the Free Pack (packId may still be "free" on the save).
const originPack = (c: Card): PackId => {
  if (!isChaseCard(c)) return c.packId;
  if (isRebirthChaseCard(c)) return isRebirthPack(c.packId) ? c.packId : (c.via && isRebirthPack(c.via) ? c.via : "rb1");
  if (isPotwChaseCard(c)) return "potw";
  const p = playerOf(c.playerId);
  return (p.packId === "season" || p.season) ? "season" : p.packId;
};

const baseCardVal = (c: Card): number => {
  if (c.rarity === "super" && !potwFixedValues && !isChaseCard(c)) return withFixedPotwValues(() => baseCardVal(c));
  if (isChaseCard(c)) return valueOf(playerOf(c.playerId), c.rarity, originPack(c));
  const via = sourceOf(c);
  return valueOf(playerOf(c.playerId), c.rarity, via === "free" ? playerOf(c.playerId).packId : via);
};
// 2.64.00: lower values for newly pulled Dynasty cards, by the tier they were pulled at.
// Cards already owned before 2.64.00 have no dyn field and keep their previous value.
// Fixed tier divisors preserve the Dynasty card values tuned in 2.64.00.
const DYN_TOP_CAP: Partial<Record<RarityId, number[]>> = { rauto: [462, 718, 872], patch: [474, 736, 894], downtown: [486, 754, 916], black: [498, 772, 938] };
const DYN_ONE_OF_ONE_DIVISOR = [1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.45, 1.5];
const DYN_VALUE_SCALE = [0.541, 0.484, 0.706, 0.631, 0.573, 0.311, 0.259, 0.246, 0.211, 0.181];
const validDynTier = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 10;
// Techno values use the percentile of each player's underlying market value across all players.
let technoDistribution: { id: string; value: number }[] = [];
let technoRanks = new Map<string, number>();
let technoMarket: MarketData | null = null;
let technoDay = -1;
const technoUnderlying = (p: Player, m: number): number => valueOf(p, "auto", "standard") * m;
function technoValue(p: Player, m: number): number {
  const day = marketDay();
  if (technoMarket !== liveMarket || technoDay !== day || technoRanks.size === 0) {
    technoMarket = liveMarket;
    technoDay = day;
    technoDistribution = Object.values(PBYID).map((x) => ({ id: x.id, value: technoUnderlying(x, marketMult(x.name)) }));
    technoDistribution.sort((a, b) => a.value - b.value);
    technoRanks = new Map();
    const n = technoDistribution.length;
    for (let i = 0; i < n;) {
      let j = i;
      while (j + 1 < n && (technoDistribution[j + 1] as { id: string; value: number }).value === (technoDistribution[i] as { id: string; value: number }).value) j++;
      const q = n <= 1 ? 0.5 : ((i + j) / 2) / (n - 1);
      for (let k = i; k <= j; k++) technoRanks.set((technoDistribution[k] as { id: string; value: number }).id, q);
      i = j + 1;
    }
  }
  const current = marketMult(p.name);
  let q = technoRanks.get(p.id) ?? 0;
  if (m !== current) {
    const x = technoUnderlying(p, m), n = technoDistribution.length;
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if ((technoDistribution[mid] as { value: number }).value < x) lo = mid + 1; else hi = mid; }
    if (lo <= 0) q = 0;
    else if (lo >= n) q = 1;
    else {
      const a = (technoDistribution[lo - 1] as { value: number }).value, b = (technoDistribution[lo] as { value: number }).value;
      q = (lo - 1 + (b > a ? (x - a) / (b - a) : 0)) / (n - 1);
    }
  }
  const value = 1000 + 8999 * q;
  return Math.max(1000, Math.min(9999, Math.round(value)));
}
function cardValAt(c: Card, m: number): number {
  if (c.rarity === "techno") return technoValue(playerOf(c.playerId), m);
  const base = baseCardVal(c);
  if (!validDynTier(c.dyn) || !isRebirthPack(isChaseCard(c) && !(isPotwChaseCard(c) && isRebirthPack(sourceOf(c))) ? originPack(c) : sourceOf(c))) return Math.max(1, Math.round(base * m));
  const t = c.dyn;
  if (c.rarity === "super") {
    // Dynasty 1/1 target value for the tier pulled.
    const target = t <= 2 ? 600 : t <= 5 ? 900 : t >= 8 ? 1050 : 1150;
    const variation = 1 + 0.12 * Math.tanh(Math.log(Math.max(1, base) / 2000)) + (isChaseCard(c) ? 0.05 : 0);
    const market = 1 + 0.15 * Math.tanh(m - 1);
    return Math.max(1, Math.round(target * variation * market / (DYN_ONE_OF_ONE_DIVISOR[t - 1] as number)));
  }
  // Keep every non-1/1 card below the value of a 1/1 from the same tier.
  // 2.67.00: tiers above Autograph get a little more room under the 1/1 so they can still sell for more than the tier below.
  const capSell = DYN_TOP_CAP[c.rarity] ? (DYN_TOP_CAP[c.rarity] as number[])[t <= 2 ? 0 : t <= 5 ? 1 : 2] as number : t <= 2 ? 450 : t <= 5 ? 700 : 850;
  const cap = capSell / (DYN_ONE_OF_ONE_DIVISOR[t - 1] as number);
  return Math.max(1, Math.round(Math.min(cap, base * m * (DYN_VALUE_SCALE[t - 1] as number))));
}
// Market price: the card's base value times its player's live market multiplier.
// 2.68.00: keep the new variant prices in their intended order after pack scaling, Dynasty caps and the market:
// Holo/Prizm above Gold, Mosaic above Autograph, Patch Auto above Mosaic, Rookie Auto above Patch Auto,
// Downtown above Rookie Auto, Black Gold /10 above Downtown, and Black Gold /10 below the 1/1 when there is room.
// 2.70.00: Holos under 200 are spread across 100–199 by the player's underlying market value within that pack and Dynasty tier.
let holoSpreads = new Map<string, number[]>();
let holoSpreadMarket: MarketData | null = null;
let holoSpreadDay = -1;
function holoUnderlying(c: Card, m: number): number {
  const base = Math.max(baseCardVal({ ...c, rarity: "gold" }), baseCardVal({ ...c, rarity: "silver" }));
  const dyn = validDynTier(c.dyn) && isRebirthPack(sourceOf(c));
  return base * m * (dyn ? DYN_VALUE_SCALE[(c.dyn as number) - 1] as number : 1);
}
function holoSpreadOf(c: Card, m: number): number {
  const player = playerOf(c.playerId);
  const src = sourceOf(c);
  const via: PackId = src === "free" ? player.packId : src;
  const dyn = validDynTier(c.dyn) && isRebirthPack(via) ? c.dyn as number : undefined;
  const poolRebirth = dyn ?? Math.max(1, liveRebirth);
  const key = via + "|" + (dyn ?? "") + "|" + (isRebirthPack(via) ? dynastyMinOvr(poolRebirth) : "");
  const day = marketDay();
  if (holoSpreadMarket !== liveMarket || holoSpreadDay !== day) {
    holoSpreads.clear();
    holoSpreadMarket = liveMarket;
    holoSpreadDay = day;
  }
  let dist = holoSpreads.get(key);
  if (!dist) {
    const pool = isRebirthPack(via) ? PLAYERS.filter((p) => ratingOf(p) >= dynastyMinOvr(poolRebirth)) : valuePoolOf(via);
    dist = [];
    for (const p of pool) {
      const peer: Card = { uid: "", playerId: p.id, rarity: "holo", packId: via, seq: 0, ...(dyn ? { dyn } : {}) };
      const pm = marketMult(p.name);
      if (previousHoloAt(peer, pm) < 200) dist.push(holoUnderlying(peer, pm));
    }
    dist.sort((a, b) => a - b);
    holoSpreads.set(key, dist);
  }
  const x = holoUnderlying(c, m), n = dist.length;
  if (n <= 1) return 150;
  if (x <= (dist[0] as number)) return 100;
  if (x >= (dist[n - 1] as number)) return 199;
  let lo = 0, hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((dist[mid] as number) < x) lo = mid + 1; else hi = mid;
  }
  let first = lo, last = lo;
  if (dist[lo] === x) {
    while (last + 1 < n && dist[last + 1] === x) last++;
    return Math.round(100 + 99 * ((first + last) / 2) / (n - 1));
  }
  const a = dist[lo - 1] as number, b = dist[lo] as number;
  const pos = lo - 1 + (x - a) / (b - a);
  return Math.max(100, Math.min(199, Math.round(100 + 99 * pos / (n - 1))));
}
function previousHoloAt(c: Card, m: number): number {
  return withFixedPotwValues(() => previousHoloAtNow(c, m));
}
function previousHoloAtNow(c: Card, m: number): number {
  const at = (r: RarityId): number => cardValAt({ ...c, rarity: r }, m);
  const one = at("super"), gold = at("gold");
  let holo = Math.max(at("holo"), Math.round(gold * 1.2), gold + 1);
  if (holo >= one && one > gold + 2) holo = Math.max(gold + 1, one - 1);
  return Math.max(100, holo, gold + 1);
}

let chaseQualityValues: Map<string, number> | null = null;
// Market multipliers when the 2.79.00 chase values were introduced.
// Later market changes move each chase card by the same percentage.
const CHASE_MARKET_ANCHOR: Record<string, number> = {"ARI-Marvin Harrison Jr.":1.03,"TEN-Cam Ward":1.18,"LV-Ashton Jeanty":1.38,"BAL-Derrick Henry":1.24,"CHI-Caleb Williams":1.14,"JAX-Travis Hunter":0.51,"szn-rookies-TEN-Cam Ward":1.18,"szn-christmas-SF-Nick Bosa":0.76,"szn-halloween-WAS-Terry McLaurin":0.5,"szn-rookies-LV-Ashton Jeanty":1.38,"szn-halloween-LV-Maxx Crosby":1.26,"szn-rookies-JAX-Travis Hunter":0.51,"szn-thanksgiving-GB-Micah Parsons":0.77,"szn-halloween-CLE-Myles Garrett":0.89,"szn-thanksgiving-DET-Amon-Ra St. Brown":1.6,"szn-superbowl-PHI-Jalen Hurts":0.5,"WAS-Jayden Daniels":0.95,"szn-thanksgiving-DAL-CeeDee Lamb":1.63,"szn-superbowl-PHI-Saquon Barkley":0.96,"NE-Drake Maye":0.69,"szn-christmas-MIN-Justin Jefferson":1.41,"ATL-Bijan Robinson":1.41,"LAR-Puka Nacua":0.97,"szn-christmas-BAL-Lamar Jackson":0.5,"CIN-Ja'Marr Chase":1.65,"MIN-Justin Jefferson":1.41,"szn-superbowl-KC-Patrick Mahomes":1.09,"CIN-Joe Burrow":1.28,"BAL-Lamar Jackson":0.5,"KC-Patrick Mahomes":1.09,"BUF-Josh Allen":1.39,"PHI-A.J. Brown":0.5,"PIT-T.J. Watt":0.98,"SF-Fred Warner":1.15,"DEN-Patrick Surtain II":0.77,"LV-Brock Bowers":1.27,"KC-Travis Kelce":1.35,"NYG-Malik Nabers":1.34,"SF-George Kittle":1.44,"SF-Christian McCaffrey":1.6,"DAL-Dak Prescott":1.34,"LAC-Justin Herbert":1.03,"DET-Jahmyr Gibbs":1.73,"DAL-Emmitt Smith":0.926,"CLE-Jim Brown":1.104,"CHI-Walter Payton":1.087,"BAL-Ray Lewis":1.029,"SF-Jerry Rice":0.914,"NE-Tom Brady":0.83};
function chaseMarketValue(c: Card, m: number): number {
  const p = playerOf(c.playerId);
  if (!chaseQualityValues) {
    const ids = new Set<string>(Array.from(HOME_CHASE_IDS).concat(Array.from(SEASON_CHASE_IDS), Array.from(ORIGINAL_POTW_CHASE_IDS), Array.from(LEGACY_HOME_CHASE_IDS), Array.from(RB_CHASE_IDS), Array.from(LEGACY_RB_CHASE_IDS)));
    const players = Array.from(ids).map((id) => PBYID[id]).filter((x): x is Player => !!x);
    chaseQualityValues = new Map<string, number>();
    for (const legends of [false, true]) {
      const group = players.filter((x) => (chaseFamilyOf(x) === "legends") === legends);
      const scores = group.map(chaseValueOf);
      const low = legends ? 20000 : 7000, high = legends ? 75000 : 20000;
      group.forEach((x, i) => {
        const score = scores[i] as number;
        const below = scores.filter((v) => v < score).length;
        const equal = scores.filter((v) => v === score).length;
        const q = group.length <= 1 ? 0 : (below + (equal - 1) / 2) / (group.length - 1);
        let value: number;
        if (legends) value = low + (high - low) * q;
        else {
          // Most current players are worth 7,000–15,000; only the top ~5% are higher.
          const elite = Math.max(1, Math.round(group.length * 0.05));
          const normal = Math.max(1, group.length - elite);
          if (q * (group.length - 1) < normal) {
            value = 7000 + 8000 * (normal <= 1 ? 0 : q * (group.length - 1) / (normal - 1));
          } else {
            value = 15000 + 5000 * (q * (group.length - 1) - normal + 1) / elite;
          }
        }
        (chaseQualityValues as Map<string, number>).set(x.id, Math.round(value));
      });
    }
  }
  const legends = chaseFamilyOf(p) === "legends";
  const low = legends ? 20000 : 7000, high = legends ? 75000 : 20000;
  let base = chaseQualityValues.get(p.id) ?? low;
  if (!chaseQualityValues.has(p.id) && (c.pc === 1 || POTW_CHASE_IDS.has(c.playerId))) {
    // New POTW chases use a fixed rating scale, similar to the original POTW chase values.
    const q = Math.max(0, Math.min(1, (ratingOf(p) - 70) / 25));
    base = legends ? low : Math.round((8000 + 3400 * q) / 100) * 100;
  }
  const anchor = CHASE_MARKET_ANCHOR[p.id] ?? c.pa ?? potwAnchors.get(p.id) ?? MARKET_BUNDLED.players[p.name]?.[0] ?? 1;
  return Math.max(low, Math.min(high, Math.round(base * m / anchor)));
}

// 2.84.00: Black Gold /10 base values are spread from 1,000 to 1,999 by player quality.
// Later market movements change that base by the same percentage.
const BLACK_GOLD_MARKET_ANCHOR: Record<string, number> = {"Marvin Harrison Jr.":1.03,"Trey Benson":1,"Michael Penix Jr.":0.51,"Jalon Walker":1,"Zay Flowers":1.46,"Nate Wiggins":0.6,"Dalton Kincaid":1.04,"Keon Coleman":0.75,"Bryce Young":1.26,"Tetairoa McMillan":1.68,"Caleb Williams":1.14,"Rome Odunze":1.39,"Chase Brown":1.12,"Mason Graham":1.16,"Quinshon Judkins":0.88,"James Pearce Jr.":0.55,"Troy Franklin":0.62,"Jonah Elliss":0.5,"Terrion Arnold":1,"Ennis Rakestraw Jr.":0.5,"Jayden Reed":0.5,"Edgerrin Cooper":0.5,"Kamari Lassiter":1.32,"Calen Bullock":1.13,"Adonai Mitchell":0.88,"Laiatu Latu":1.17,"Brian Thomas Jr.":0.57,"Travis Hunter":0.51,"Xavier Worthy":0.75,"Rashee Rice":0.96,"Ashton Jeanty":1.38,"Jack Bech":0.57,"Ladd McConkey":0.96,"Omarion Hampton":1.06,"Jared Verse":0.84,"Blake Corum":1.36,"Chop Robinson":0.87,"Jaylen Wright":0.54,"J.J. McCarthy":0.81,"Jordan Addison":0.74,"Drake Maye":0.69,"Spencer Rattler":0.8,"Kool-Aid McKinstry":1.08,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.57,"Braelon Allen":1.1,"Cooper DeJean":1.28,"Quinyon Mitchell":1.06,"Payton Wilson":1.18,"Kaleb Johnson":0.51,"Ricky Pearsall":1,"Isaac Guerendo":0.92,"Byron Murphy II":1.46,"AJ Barner":1.02,"Bucky Irving":1.24,"Emeka Egbuka":1.09,"Cam Ward":1.18,"Tyjae Spears":0.5,"Jer'Zhan Newton":0.7,"Ben Sinnott":0.5,"Michael Wilson":0.76,"Kyle Pitts":0.99,"Isaiah Likely":1.47,"Ray Davis":0.5,"Xavier Legette":0.5,"Gervon Dexter":1,"Andrei Iosivas":0.5,"Shedeur Sanders":0.75,"Luke Schoonmaker":0.5,"Marvin Mims Jr.":0.51,"Sam LaPorta":1.06,"Luke Musgrave":1,"Tank Dell":0.8,"Anthony Richardson":0.8,"Tank Bigsby":0.5,"Leo Chenal":0.5,"Michael Mayer":0.98,"Joe Alt":0.99,"Kyren Williams":1.14,"Jaylen Waddle":1.08,"Jalen Nailor":0.5,"TreVeyon Henderson":0.5,"Abdul Carter":0.76,"Breece Hall":0.83,"Jalen Carter":1.58,"Brock Purdy":1.26,"Kenneth Walker III":1.34,"Rachaad White":0.66,"Will Levis":1,"Brian Robinson Jr.":0.54,"Colston Loveland":0.75,"Luther Burden III":1.32,"Tyler Warren":1.05,"Matthew Golden":1.63,"Mason Taylor":0.92,"Mykel Williams":0.7,"Tyler Shough":0.74,"Dillon Gabriel":1,"Jalen Milroe":0.61,"Cam Skattebo":0.96,"RJ Harvey":0.9,"Jayden Higgins":1,"Tre Harris":0.67,"Harold Fannin Jr.":1.37,"Carson Schwesinger":1.02,"Malaki Starks":1.23,"Jahdae Barron":0.58,"Will Johnson":0.5,"Walter Nolen":0.98,"Shemar Stewart":0.5,"Nick Emmanwori":1.03,"Luke McCaffrey":0.51,"Mike Sainristil":0.5,"Dallas Turner":0.75,"Theo Johnson":0.5,"Cole Bishop":1.15,"Tyler Nubin":0.69,"Jalen McMillan":0.59,"Brenton Strange":0.84,"Jack Campbell":0.52,"Josh Downs":0.96,"Christian Watson":1.63,"Brian Branch":1.2,"Jaylen Warren":1.09,"Zach Charbonnet":0.98,"Dontayvion Wicks":0.51,"Fernando Mendoza":0.82,"David Bailey":1.01,"Jeremiyah Love":0.52,"Carnell Tate":1.38,"Arvell Reese":1.23,"Mansoor Delane":0.88,"Sonny Styles":1.29,"Jordyn Tyson":0.83,"Caleb Downs":1.31,"Ty Simpson":1,"Rueben Bain Jr.":0.71,"Kenyon Sadiq":0.79,"Makai Lemon":0.98,"Peter Woods":0.5,"Keldric Faulk":0.66,"Jadarian Price":0.53,"Kyler Murray":0.51,"Trey McBride":1.48,"Bijan Robinson":1.41,"Drake London":1.42,"Lamar Jackson":0.5,"Derrick Henry":1.24,"Josh Allen":1.39,"James Cook":1.52,"Derrick Brown":1.13,"Chuba Hubbard":1.8,"DJ Moore":1.28,"Montez Sweat":0.95,"Joe Burrow":1.28,"Ja'Marr Chase":1.65,"Myles Garrett":0.89,"Denzel Ward":1.22,"Dak Prescott":1.34,"CeeDee Lamb":1.63,"Bo Nix":1.07,"Patrick Surtain II":0.77,"Jahmyr Gibbs":1.73,"Amon-Ra St. Brown":1.6,"Jordan Love":1.29,"Micah Parsons":0.77,"C.J. Stroud":1.16,"Nico Collins":1.22,"Jonathan Taylor":1.46,"DeForest Buckner":1.33,"Trevor Lawrence":1.01,"Josh Hines-Allen":1.51,"Patrick Mahomes":1.09,"Travis Kelce":1.35,"Maxx Crosby":1.26,"Brock Bowers":1.27,"Justin Herbert":1.03,"Derwin James":0.54,"Matthew Stafford":0.92,"Puka Nacua":0.97,"Jameson Williams":1.44,"De'Von Achane":0.5,"Justin Jefferson":1.41,"Aaron Jones":1.13,"Stefon Diggs":1.14,"Christian Gonzalez":1.02,"Alvin Kamara":0.75,"Chris Olave":1.56,"Malik Nabers":1.34,"Dexter Lawrence":1.17,"Garrett Wilson":1.28,"Sauce Gardner":0.67,"Jalen Hurts":0.5,"Saquon Barkley":0.96,"T.J. Watt":0.98,"DK Metcalf":1.14,"Christian McCaffrey":1.6,"Nick Bosa":0.76,"Jaxon Smith-Njigba":1.81,"Devon Witherspoon":1.25,"Baker Mayfield":0.93,"Mike Evans":1.09,"Jeffery Simmons":1.58,"Calvin Ridley":0.58,"Jayden Daniels":0.95,"Terry McLaurin":0.5,"Budda Baker":1.31,"A.J. Terrell":0.91,"Roquan Smith":1.11,"Khalil Shakir":1.47,"Jaycee Horn":0.5,"Tremaine Edmunds":0.52,"Trey Hendrickson":0.69,"Jerry Jeudy":0.83,"Trevon Diggs":0.5,"Courtland Sutton":0.65,"Aidan Hutchinson":0.71,"Josh Jacobs":0.84,"Will Anderson Jr.":1.32,"Michael Pittman Jr.":0.5,"Travon Walker":1.13,"Chris Jones":1.15,"Jakobi Meyers":1.24,"Rashawn Slater":0.99,"Davante Adams":0.61,"Zach Sieler":0.59,"Harrison Smith":0.77,"Hunter Henry":1.09,"Demario Davis":0.95,"Brian Burns":0.5,"Quinnen Williams":1.8,"A.J. Brown":0.5,"Cameron Heyward":1.29,"George Kittle":1.44,"Sam Darnold":0.83,"Antoine Winfield Jr.":0.53,"Tony Pollard":1.41,"Zaire Franklin":0.77,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.16,"Kirk Cousins":1.08,"Geno Smith":1,"Jameis Winston":0.55,"Daniel Jones":0.5,"Justin Fields":0.61,"Cooper Kupp":0.97,"Brandon Aiyuk":0.75,"George Pickens":1.48,"Chris Godwin":0.7,"Tee Higgins":1.32,"DeVonta Smith":1.05,"Deebo Samuel":1.02,"Jauan Jennings":0.5,"Mark Andrews":0.8,"T.J. Hockenson":1.22,"Jake Ferguson":0.5,"David Njoku":0.63,"David Montgomery":0.61,"Javonte Williams":1.44,"James Conner":1,"Isiah Pacheco":0.59,"Travis Etienne Jr.":0.92,"D'Andre Swift":1.29,"Penei Sewell":1.05,"Lane Johnson":0.95,"Tristan Wirfs":0.95,"Trent Williams":1.26,"Tyler Smith":1.22,"Danielle Hunter":0.9,"Fred Warner":1.15,"Kyle Hamilton":1.4,"Minkah Fitzpatrick":1.26,"Jalen Ramsey":1.19,"Marlon Humphrey":1.01,"Trent McDuffie":1.01,"Kayvon Thibodeaux":1.15,"Rashan Gary":1,"Foyesade Oluokun":1.05,"Patrick Queen":1.11,"Vita Vea":0.69,"Leonard Williams":1,"Xavier McKinney":1.3,"Jonathan Greenard":0.66,"Nik Bonitto":1.19,"Pat Freiermuth":1.09,"Evan Engram":0.73,"Jordan Mailata":0.95,"Keenan Allen":1.04,"Derek Stingley Jr.":0.99,"Dallas Goedert":0.7,"Rhamondre Stevenson":1.23,"Romeo Doubs":0.7,"Jessie Bates III":1.18,"Jaelan Phillips":0.98,"Christian Darrisaw":1.01,"Alex Highsmith":1.04,"Nick Bolton":1.27,"Wan'Dale Robinson":0.51,"Larry Fitzgerald":1.004,"Kurt Warner":1.164,"Julio Jones":0.897,"Michael Vick":1.03,"Ray Lewis":1.029,"Ed Reed":0.985,"Jim Kelly":0.897,"Thurman Thomas":1.354,"Cam Newton":0.836,"Luke Kuechly":1.104,"Walter Payton":1.087,"Dick Butkus":0.947,"Anthony Mu\u00f1oz":0.971,"Chad Johnson":0.941,"Jim Brown":1.104,"Joe Thomas":0.794,"Troy Aikman":0.883,"Emmitt Smith":0.926,"John Elway":0.928,"Terrell Davis":1.059,"Barry Sanders":1.138,"Calvin Johnson":0.787,"Brett Favre":0.946,"Reggie White":0.849,"Andre Johnson":0.909,"J.J. Watt":1.297,"Peyton Manning":1.341,"Marvin Harrison":1.2,"Maurice Jones-Drew":0.997,"Tony Boselli":1.222,"Tony Gonzalez":1.074,"Derrick Thomas":1.075,"Tim Brown":1.291,"Marcus Allen":1.209,"LaDainian Tomlinson":1.027,"Antonio Gates":0.79,"Eric Dickerson":1.09,"Aaron Donald":1.012,"Dan Marino":0.905,"Larry Csonka":1.015,"Randy Moss":0.973,"Cris Carter":1.064,"Tom Brady":0.83,"Rob Gronkowski":0.936,"Drew Brees":0.832,"Rickey Jackson":0.856,"Lawrence Taylor":0.917,"Eli Manning":0.881,"Joe Namath":0.959,"Curtis Martin":1.004,"Brian Dawkins":0.989,"Donovan McNabb":0.91,"Joe Greene":1.065,"Troy Polamalu":1.005,"Jerry Rice":0.914,"Joe Montana":1.063,"Steve Largent":1.09,"Marshawn Lynch":1.21,"Warren Sapp":1.109,"Derrick Brooks":0.926,"Eddie George":1.116,"Steve McNair":1.046,"Darrell Green":1.063,"John Riggins":0.853,"Aeneas Williams":0.98,"Deion Sanders":1.133,"Jonathan Ogden":1.198,"Bruce Smith":0.789,"Julius Peppers":0.963,"Brian Urlacher":0.905,"Boomer Esiason":0.853,"Ozzie Newsome":0.98,"Michael Irvin":0.921,"Shannon Sharpe":0.858,"Ndamukong Suh":0.905,"Charles Woodson":0.772,"Arian Foster":1.079,"Edgerrin James":1.01,"Fred Taylor":0.991,"Len Dawson":0.856,"Ken Stabler":1.029,"Dan Fouts":0.843,"Marshall Faulk":0.877,"Zach Thomas":0.853,"Adrian Peterson":0.965,"Ty Law":0.838,"Reggie Bush":0.931,"Michael Strahan":1.06,"Darrelle Revis":1.169,"Randall Cunningham":0.915,"Jerome Bettis":1.058,"Steve Young":0.986,"Walter Jones":0.915,"Ronde Barber":0.75,"Earl Campbell":1.019,"Art Monk":0.765,"Johnny Unitas":1.316,"Terrell Owens":1.022,"Ronnie Lott":0.869,"Roger Staubach":1.039,"Franco Harris":0.75,"Steve Smith Sr.":0.967,"Junior Seau":1.066,"Richard Sherman":1.072,"Warren Moon":0.992,"Amarius Mims":1.06,"Tyler Guyton":1.21,"Will Campbell":1.02,"Olu Fashanu":1.03,"Taliese Fuaga":0.99,"Broderick Jones":1.21,"Armand Membou":1.03,"Kelvin Banks Jr.":0.99,"Troy Fautanu":0.94,"JC Latham":1.02,"Spencer Fano":0.97,"Francis Mauigoa":1.02,"Kadyn Proctor":0.81,"Darnell Wright":1.18};
const blackGoldSpreadCache = new Map<string, Map<string, number>>();
const blackGoldAnchor = (name: string): number => Object.prototype.hasOwnProperty.call(BLACK_GOLD_MARKET_ANCHOR, name) ? BLACK_GOLD_MARKET_ANCHOR[name] as number : 1;
const blackGoldQuality = (p: Player, via: PackId): number => {
  const c: Card = { uid: "", playerId: p.id, rarity: "black", packId: via, seq: 0 };
  return Math.max(baseCardVal({ ...c, rarity: "gold" }), baseCardVal({ ...c, rarity: "silver" })) * blackGoldAnchor(p.name);
};
function blackGoldValue(c: Card, m: number): number {
  const p = playerOf(c.playerId), src = sourceOf(c);
  const via: PackId = src === "free" ? p.packId : src;
  const key = isRebirthPack(via) ? "dynasty" : via;
  const quality = blackGoldQuality(p, via);
  let cached = blackGoldSpreadCache.get(key);
  if (!cached) { cached = new Map<string, number>(); blackGoldSpreadCache.set(key, cached); }
  let base = cached.get(p.id);
  if (base === undefined) {
    const pool = isRebirthPack(via) ? PLAYERS.filter((x) => ratingOf(x) >= dynastyMinOvr(1)) : valuePoolOf(via);
    const values = pool.map((x) => blackGoldQuality(x, via));
    // Include owned cards whose player is outside the current pool.
    if (!pool.some((x) => x.id === p.id)) values.push(quality);
    let below = 0, equal = 0;
    for (const v of values) { if (v < quality) below++; else if (v === quality) equal++; }
    const q = values.length <= 1 ? 0.5 : Math.max(0, Math.min(1, (below + (equal - 1) / 2) / (values.length - 1)));
    base = Math.max(1000, Math.min(1999, Math.round(1000 + 999 * q)));
    cached.set(p.id, base);
  }
  return Math.max(1, Math.round(base * m / blackGoldAnchor(p.name)));
}

function ladderValueAt(c: Card, m: number): number {
  // Rotating POTW chases must not change the value of ordinary cards or their variants.
  if (!potwFixedValues && !isChaseCard(c)) return withFixedPotwValues(() => ladderValueAt(c, m));
  const raw = cardValAt(c, m);
  // 2.79.00: chase values follow player quality and weekly market changes.
  // Owned cards, current values and historical price trends share this calculation.
  if (isChaseCard(c)) return chaseMarketValue(c, m);
  if (c.rarity === "black") return blackGoldValue(c, m);
  if (!isVariant(c.rarity)) return raw;
  const at = (r: RarityId): number => cardValAt({ ...c, rarity: r }, m);
  const one = at("super");
  const gold = at("gold"), auto = at("auto");
  // When the 1/1 is close to Autograph, the tiers above Autograph share the space between Autograph and the 1/1.
  const tight = one <= Math.round(auto * 4.3) + 5 && one > auto + 6;
  const slot = (k: number): number => auto + Math.round(((one - 1 - auto) * k) / 6);
  let holo = Math.max(at("holo"), Math.round(gold * 1.2), gold + 1);
  let mosaic = Math.max(at("mosaic"), Math.round(auto * 1.25), auto + 1);
  let patch: number, rauto: number, downtown: number, black: number;
  if (tight) {
    mosaic = Math.max(auto + 1, Math.min(mosaic, slot(1)));
    patch = Math.max(mosaic + 1, slot(2));
    rauto = Math.max(patch + 1, slot(3));
    downtown = Math.max(rauto + 1, slot(4));
    black = Math.max(downtown + 1, slot(5));
    if (black >= one) {
      // Very little room: step down from just under the 1/1.
      black = one - 1; downtown = black - 1; rauto = downtown - 1; patch = rauto - 1; mosaic = Math.max(auto + 1, patch - 1);
    }
  } else {
    patch = Math.max(at("patch"), Math.round(auto * 2), mosaic + 1);
    rauto = Math.max(at("rauto"), patch + Math.max(1, Math.round(auto * 0.3)));
    downtown = Math.max(at("downtown"), rauto + Math.max(1, Math.round(auto * 0.5)));
    black = Math.max(at("black"), downtown + Math.max(1, Math.round(auto * 0.3)));
  }
  // Holo stays under the 1/1 too when Gold is already close to it.
  if (holo >= one && one > gold + 2) holo = Math.max(gold + 1, one - 1);
  // 2.69.00: every Holo/Prizm is worth at least 100. The other new variants get a flat coin boost, bigger for rarer cards.
  holo = Math.max(100, holo, gold + 1);
  const oldUpper = [mosaic, patch, rauto, downtown, black];
  const boosted = oldUpper.map((x, i) => x + ([100, 125, 150, 175, 200][i] as number));
  if ((boosted[4] as number) >= one && one > auto + 6) {
    // Not enough room under the 1/1: give a smaller boost so every tier stays below the unchanged 1/1.
    const top = one - 1, want = boosted[4] as number;
    for (let i = 0; i < 5; i++) {
      const fitted = auto + Math.round((((boosted[i] as number) - auto) * (top - auto)) / (want - auto));
      boosted[i] = Math.min(top, Math.max(oldUpper[i] as number, fitted));
    }
    // Rounding must not merge two tiers or reach the 1/1.
    for (let i = 0; i < 5; i++) boosted[i] = Math.max(boosted[i] as number, (i === 0 ? auto : boosted[i - 1] as number) + 1);
    for (let i = 4; i >= 0; i--) boosted[i] = Math.min(boosted[i] as number, (i === 4 ? one : boosted[i + 1] as number) - 1);
  }
  [mosaic, patch, rauto, downtown, black] = boosted as [number, number, number, number, number];
  if (c.rarity === "holo" && holo < 200) {
    // Other rarities keep their existing values. Holo stays above Gold and below Mosaic and the 1/1.
    holo = Math.max(100, holoSpreadOf(c, m), gold + 1);
    holo = Math.min(holo, mosaic - 1, one - 1);
  }
  const out: Partial<Record<RarityId, number>> = { holo, mosaic, patch, rauto, downtown, black };
  return Math.max(1, out[c.rarity] ?? raw);
}
const cardVal = (c: Card): number => ladderValueAt(c, marketMult(playerOf(c.playerId).name));
function sellVal(c: Card, boosts: Boosts = liveBoosts): number {
  return sellAt(c, cardVal(c), boosts);
}
function sellAt(c: Card, base: number, boosts: Boosts = liveBoosts): number {
  if (isChaseCard(c) || boosts.coinSells <= 0) return base;
  return base + Math.min(COIN_BOOST_CAP, Math.round(base * COIN_BOOST_PCT));
}
// What selling a group of cards pays now: Coin Boost only covers its remaining uses.
function sellTotal(cards: Card[]): number {
  let left = liveBoosts.coinSells;
  const plain: Boosts = { ...liveBoosts, coinSells: 0 };
  let total = 0;
  for (const c of cards) {
    const use = left > 0 && !isChaseCard(c);
    total += sellVal(c, use ? { ...liveBoosts, coinSells: left } : plain);
    if (use) left -= 1;
  }
  return total;
}
const money = (n: number): string => "🪙 " + Math.round(n).toLocaleString("en-US");
// ---- Live card market (2.50.00) ----
// Current players: multipliers from real 2026 NFL stats (scripts/update-market.py writes market.json and the bundled fallback below).
// Legends: a seeded random walk that moves every few days, pulls back toward 1.00x, and stays within 0.75x to 1.40x.
interface MarketData { asOf: string; week: number; source: string; players: Record<string, [number, number]>; ids?: Record<string, string> }
// MARKET-DATA-BEGIN
const MARKET_BUNDLED: MarketData = {"asOf":"2026-12-29","week":16,"source":"ESPN 2026 regular-season game logs, rosters, schedules and injury report through week 16","players":{"Marvin Harrison Jr.":[1.03,0.93],"Trey Benson":[1.0,1.0],"Michael Penix Jr.":[0.51,0.67],"Jalon Walker":[1.0,1.0],"Zay Flowers":[1.46,1.44],"Nate Wiggins":[0.6,0.68],"Dalton Kincaid":[1.04,1.01],"Keon Coleman":[0.75,0.73],"Bryce Young":[1.26,1.23],"Tetairoa McMillan":[1.68,1.57],"Caleb Williams":[1.14,1.13],"Rome Odunze":[1.39,1.35],"Chase Brown":[1.12,1.12],"Mason Graham":[1.16,1.13],"Quinshon Judkins":[0.88,0.93],"James Pearce Jr.":[0.55,0.56],"Troy Franklin":[0.62,0.56],"Jonah Elliss":[0.5,0.5],"Terrion Arnold":[1.0,1.0],"Ennis Rakestraw Jr.":[0.5,0.5],"Jayden Reed":[0.5,0.5],"Edgerrin Cooper":[0.5,0.5],"Kamari Lassiter":[1.32,1.32],"Calen Bullock":[1.13,1.15],"Adonai Mitchell":[0.88,0.85],"Laiatu Latu":[1.17,1.14],"Brian Thomas Jr.":[0.57,0.58],"Travis Hunter":[0.51,0.52],"Xavier Worthy":[0.75,0.79],"Rashee Rice":[0.96,0.93],"Ashton Jeanty":[1.38,1.32],"Jack Bech":[0.57,0.59],"Ladd McConkey":[0.96,0.93],"Omarion Hampton":[1.06,1.06],"Jared Verse":[0.84,0.81],"Blake Corum":[1.36,1.35],"Chop Robinson":[0.87,0.88],"Jaylen Wright":[0.54,0.53],"J.J. McCarthy":[0.81,0.81],"Jordan Addison":[0.74,0.72],"Drake Maye":[0.69,0.74],"Spencer Rattler":[0.8,0.69],"Kool-Aid McKinstry":[1.08,1.05],"Jaxson Dart":[0.5,0.5],"Tyrone Tracy Jr.":[0.57,0.53],"Braelon Allen":[1.1,1.03],"Cooper DeJean":[1.28,1.24],"Quinyon Mitchell":[1.06,1.07],"Payton Wilson":[1.18,1.16],"Kaleb Johnson":[0.51,0.52],"Ricky Pearsall":[1.0,1.0],"Isaac Guerendo":[0.92,1.0],"Byron Murphy II":[1.46,1.48],"AJ Barner":[1.02,0.95],"Bucky Irving":[1.24,1.47],"Emeka Egbuka":[1.09,1.06],"Cam Ward":[1.18,1.2],"Tyjae Spears":[0.5,0.5],"Jer'Zhan Newton":[0.7,0.72],"Ben Sinnott":[0.5,0.5],"Michael Wilson":[0.76,0.79],"Kyle Pitts":[0.99,0.96],"Isaiah Likely":[1.47,1.43],"Ray Davis":[0.5,0.5],"Xavier Legette":[0.5,0.5],"Gervon Dexter":[1.0,1.03],"Andrei Iosivas":[0.5,0.5],"Shedeur Sanders":[0.75,0.68],"Luke Schoonmaker":[0.5,0.5],"Marvin Mims Jr.":[0.51,0.52],"Sam LaPorta":[1.06,1.11],"Luke Musgrave":[1.0,1.0],"Tank Dell":[0.8,0.82],"Anthony Richardson":[0.8,0.7],"Tank Bigsby":[0.5,0.5],"Leo Chenal":[0.5,0.5],"Michael Mayer":[0.98,0.99],"Joe Alt":[0.99,0.93],"Kyren Williams":[1.14,1.15],"Jaylen Waddle":[1.08,1.05],"Jalen Nailor":[0.5,0.51],"TreVeyon Henderson":[0.5,0.5],"Abdul Carter":[0.76,0.71],"Breece Hall":[0.83,0.81],"Jalen Carter":[1.58,1.55],"Brock Purdy":[1.26,1.25],"Kenneth Walker III":[1.34,1.3],"Rachaad White":[0.66,0.66],"Will Levis":[1.0,1.0],"Brian Robinson Jr.":[0.54,0.52],"Colston Loveland":[0.75,0.78],"Luther Burden III":[1.32,1.3],"Tyler Warren":[1.05,0.98],"Matthew Golden":[1.63,1.57],"Mason Taylor":[0.92,0.89],"Mykel Williams":[0.7,0.74],"Tyler Shough":[0.74,0.82],"Dillon Gabriel":[1.0,1.0],"Jalen Milroe":[0.61,0.63],"Cam Skattebo":[0.96,0.95],"RJ Harvey":[0.9,0.76],"Jayden Higgins":[1.0,1.0],"Tre Harris":[0.67,0.76],"Harold Fannin Jr.":[1.37,1.35],"Carson Schwesinger":[1.02,1.16],"Malaki Starks":[1.23,1.23],"Jahdae Barron":[0.58,0.64],"Will Johnson":[0.5,0.5],"Walter Nolen":[0.98,1.01],"Shemar Stewart":[0.5,0.5],"Nick Emmanwori":[1.03,1.01],"Luke McCaffrey":[0.51,0.51],"Mike Sainristil":[0.5,0.51],"Dallas Turner":[0.75,0.74],"Theo Johnson":[0.5,0.5],"Cole Bishop":[1.15,1.16],"Tyler Nubin":[0.69,0.69],"Jalen McMillan":[0.59,0.61],"Brenton Strange":[0.84,0.86],"Jack Campbell":[0.52,0.53],"Josh Downs":[0.96,0.97],"Christian Watson":[1.63,1.62],"Brian Branch":[1.2,1.17],"Jaylen Warren":[1.09,1.1],"Zach Charbonnet":[0.98,0.97],"Dontayvion Wicks":[0.51,0.51],"Fernando Mendoza":[0.82,0.8],"David Bailey":[1.01,1.08],"Jeremiyah Love":[0.52,0.5],"Carnell Tate":[1.38,1.39],"Arvell Reese":[1.23,1.2],"Mansoor Delane":[0.88,0.87],"Sonny Styles":[1.29,1.25],"Jordyn Tyson":[0.83,0.75],"Caleb Downs":[1.31,1.31],"Ty Simpson":[1.0,1.0],"Rueben Bain Jr.":[0.71,0.66],"Kenyon Sadiq":[0.79,0.76],"Makai Lemon":[0.98,0.99],"Peter Woods":[0.5,0.51],"Keldric Faulk":[0.66,0.64],"Jadarian Price":[0.53,0.56],"Kyler Murray":[0.51,0.51],"Trey McBride":[1.48,1.51],"Bijan Robinson":[1.41,1.49],"Drake London":[1.42,1.47],"Lamar Jackson":[0.5,0.5],"Derrick Henry":[1.24,1.3],"Josh Allen":[1.39,1.31],"James Cook":[1.52,1.53],"Derrick Brown":[1.13,1.19],"Chuba Hubbard":[1.8,1.8],"DJ Moore":[1.28,1.14],"Montez Sweat":[0.95,0.92],"Joe Burrow":[1.28,1.29],"Ja'Marr Chase":[1.65,1.6],"Myles Garrett":[0.89,0.84],"Denzel Ward":[1.22,1.23],"Dak Prescott":[1.34,1.36],"CeeDee Lamb":[1.63,1.62],"Bo Nix":[1.07,1.02],"Patrick Surtain II":[0.77,0.75],"Jahmyr Gibbs":[1.73,1.68],"Amon-Ra St. Brown":[1.6,1.62],"Jordan Love":[1.29,1.25],"Micah Parsons":[0.77,0.75],"C.J. Stroud":[1.16,1.2],"Nico Collins":[1.22,1.28],"Jonathan Taylor":[1.46,1.39],"DeForest Buckner":[1.33,1.37],"Trevor Lawrence":[1.01,1.05],"Josh Hines-Allen":[1.51,1.45],"Patrick Mahomes":[1.09,1.11],"Travis Kelce":[1.35,1.33],"Maxx Crosby":[1.26,1.3],"Brock Bowers":[1.27,1.18],"Justin Herbert":[1.03,0.95],"Derwin James":[0.54,0.5],"Matthew Stafford":[0.92,0.94],"Puka Nacua":[0.97,0.88],"Jameson Williams":[1.44,1.4],"De'Von Achane":[0.5,0.5],"Justin Jefferson":[1.41,1.37],"Aaron Jones":[1.13,1.11],"Stefon Diggs":[1.14,1.17],"Christian Gonzalez":[1.02,1.05],"Alvin Kamara":[0.75,0.73],"Chris Olave":[1.56,1.51],"Malik Nabers":[1.34,1.34],"Dexter Lawrence":[1.17,1.14],"Garrett Wilson":[1.28,1.2],"Sauce Gardner":[0.67,0.62],"Jalen Hurts":[0.5,0.5],"Saquon Barkley":[0.96,0.95],"T.J. Watt":[0.98,0.91],"DK Metcalf":[1.14,1.12],"Christian McCaffrey":[1.6,1.6],"Nick Bosa":[0.76,0.74],"Jaxon Smith-Njigba":[1.81,1.76],"Devon Witherspoon":[1.25,1.23],"Baker Mayfield":[0.93,0.9],"Mike Evans":[1.09,1.11],"Jeffery Simmons":[1.58,1.57],"Calvin Ridley":[0.58,0.56],"Jayden Daniels":[0.95,0.94],"Terry McLaurin":[0.5,0.51],"Budda Baker":[1.31,1.31],"A.J. Terrell":[0.91,0.91],"Roquan Smith":[1.11,1.09],"Khalil Shakir":[1.47,1.33],"Jaycee Horn":[0.5,0.5],"Tremaine Edmunds":[0.52,0.53],"Trey Hendrickson":[0.69,0.63],"Jerry Jeudy":[0.83,0.9],"Trevon Diggs":[0.5,0.5],"Courtland Sutton":[0.65,0.66],"Aidan Hutchinson":[0.71,0.76],"Josh Jacobs":[0.84,0.81],"Will Anderson Jr.":[1.32,1.33],"Michael Pittman Jr.":[0.5,0.5],"Travon Walker":[1.13,1.16],"Chris Jones":[1.15,1.12],"Jakobi Meyers":[1.24,1.2],"Rashawn Slater":[0.99,0.93],"Davante Adams":[0.61,0.62],"Zach Sieler":[0.59,0.63],"Harrison Smith":[0.77,0.76],"Hunter Henry":[1.09,1.06],"Demario Davis":[0.95,0.98],"Brian Burns":[0.5,0.5],"Quinnen Williams":[1.8,1.85],"A.J. Brown":[0.5,0.5],"Cameron Heyward":[1.29,1.34],"George Kittle":[1.44,1.48],"Sam Darnold":[0.83,0.81],"Antoine Winfield Jr.":[0.53,0.56],"Tony Pollard":[1.41,1.36],"Zaire Franklin":[0.77,0.66],"Aaron Rodgers":[0.7,0.7],"Tua Tagovailoa":[0.7,0.7],"Jared Goff":[1.16,1.17],"Kirk Cousins":[1.08,1.06],"Geno Smith":[1.0,1.01],"Jameis Winston":[0.55,0.59],"Daniel Jones":[0.5,0.5],"Justin Fields":[0.61,0.63],"Cooper Kupp":[0.97,0.98],"Brandon Aiyuk":[0.75,0.75],"George Pickens":[1.48,1.44],"Chris Godwin":[0.7,0.7],"Tee Higgins":[1.32,1.28],"DeVonta Smith":[1.05,1.02],"Deebo Samuel":[1.02,1.03],"Jauan Jennings":[0.5,0.7],"Mark Andrews":[0.8,0.8],"T.J. Hockenson":[1.22,1.21],"Jake Ferguson":[0.5,0.53],"David Njoku":[0.63,0.58],"David Montgomery":[0.61,0.65],"Javonte Williams":[1.44,1.47],"James Conner":[1.0,1.0],"Isiah Pacheco":[0.59,0.63],"Travis Etienne Jr.":[0.92,0.89],"D'Andre Swift":[1.29,1.28],"Penei Sewell":[1.05,1.03],"Lane Johnson":[0.95,0.7],"Tristan Wirfs":[0.95,1.05],"Trent Williams":[1.26,1.23],"Tyler Smith":[1.22,1.21],"Danielle Hunter":[0.9,0.88],"Fred Warner":[1.15,1.14],"Kyle Hamilton":[1.4,1.42],"Minkah Fitzpatrick":[1.26,1.27],"Jalen Ramsey":[1.19,1.22],"Marlon Humphrey":[1.01,1.0],"Trent McDuffie":[1.01,0.97],"Kayvon Thibodeaux":[1.15,1.14],"Rashan Gary":[1.0,0.97],"Foyesade Oluokun":[1.05,1.07],"Patrick Queen":[1.11,1.08],"Vita Vea":[0.69,0.83],"Leonard Williams":[1.0,0.97],"Xavier McKinney":[1.3,1.37],"Jonathan Greenard":[0.66,0.71],"Nik Bonitto":[1.19,1.22],"Pat Freiermuth":[1.09,1.1],"Evan Engram":[0.73,0.73],"Jordan Mailata":[0.95,0.92],"Keenan Allen":[1.04,1.01],"Derek Stingley Jr.":[0.99,0.99],"Dallas Goedert":[0.7,0.71],"Rhamondre Stevenson":[1.23,1.25],"Romeo Doubs":[0.7,0.66],"Jessie Bates III":[1.18,1.22],"Jaelan Phillips":[0.98,0.98],"Christian Darrisaw":[1.01,0.98],"Alex Highsmith":[1.04,1.01],"Nick Bolton":[1.27,1.26],"Wan'Dale Robinson":[0.51,0.63]},"ids":{"A.J. Brown":"4047646","A.J. Terrell":"4239995","AJ Barner":"4576297","Aaron Jones":"3042519","Abdul Carter":"4725996","Adonai Mitchell":"4597500","Aidan Hutchinson":"4372099","Alex Highsmith":"4037333","Alvin Kamara":"3054850","Amon-Ra St. Brown":"4374302","Andrei Iosivas":"4368003","Anthony Richardson":"4429084","Antoine Winfield Jr.":"4034790","Arvell Reese":"4950400","Ashton Jeanty":"4890973","Baker Mayfield":"3052587","Ben Sinnott":"4690923","Bijan Robinson":"4430807","Blake Corum":"4429096","Bo Nix":"4426338","Braelon Allen":"4685247","Brandon Aiyuk":"4360438","Breece Hall":"4427366","Brenton Strange":"4430539","Brian Branch":"4692025","Brian Burns":"4035631","Brian Robinson Jr.":"4241474","Brian Thomas Jr.":"4432773","Brock Bowers":"4432665","Brock Purdy":"4361741","Bryce Young":"4685720","Bucky Irving":"4596448","Budda Baker":"3127287","Byron Murphy II":"4570040","C.J. Stroud":"4432577","Caleb Downs":"4870706","Caleb Williams":"4431611","Calen Bullock":"4431517","Calvin Ridley":"3925357","Cam Skattebo":"4696981","Cam Ward":"4688380","Cameron Heyward":"13977","Carnell Tate":"4871023","Carson Schwesinger":"4876017","CeeDee Lamb":"4241389","Chase Brown":"4362238","Chop Robinson":"4431586","Chris Godwin":"3116165","Chris Jones":"3044859","Chris Olave":"4361370","Christian Darrisaw":"4361985","Christian Gonzalez":"4686772","Christian McCaffrey":"3117251","Christian Watson":"4248528","Chuba Hubbard":"4241416","Cole Bishop":"4676004","Colston Loveland":"4723086","Cooper DeJean":"4682618","Cooper Kupp":"2977187","Courtland Sutton":"3128429","D'Andre Swift":"4259545","DJ Moore":"3915416","DK Metcalf":"4047650","Dak Prescott":"2577417","Dallas Goedert":"3121023","Dallas Turner":"4565190","Dalton Kincaid":"4385690","Daniel Jones":"3917792","Danielle Hunter":"2976560","Davante Adams":"16800","David Bailey":"4685248","David Montgomery":"4035538","David Njoku":"3123076","De'Von Achane":"4429160","DeForest Buckner":"2971282","DeVonta Smith":"4241478","Deebo Samuel":"3126486","Demario Davis":"14958","Denzel Ward":"3915535","Derek Stingley Jr.":"4426434","Derrick Brown":"4035495","Derrick Henry":"3043078","Derwin James":"3691739","Devon Witherspoon":"4575431","Dexter Lawrence":"4035483","Dillon Gabriel":"4427238","Dontayvion Wicks":"4428850","Drake London":"4426502","Drake Maye":"4431452","Edgerrin Cooper":"4430438","Emeka Egbuka":"4567750","Ennis Rakestraw Jr.":"4566092","Evan Engram":"3051876","Fernando Mendoza":"4837248","Foyesade Oluokun":"3050073","Fred Warner":"3138826","Garrett Wilson":"4569618","Geno Smith":"15864","George Kittle":"3040151","George Pickens":"4426354","Gervon Dexter":"4429014","Harold Fannin Jr.":"5083076","Harrison Smith":"14945","Hunter Henry":"3046439","Isaac Guerendo":"4372561","Isaiah Likely":"4361050","Isiah Pacheco":"4361529","J.J. McCarthy":"4433970","Ja'Marr Chase":"4362628","Jack Bech":"4603186","Jack Campbell":"4569465","Jadarian Price":"4685512","Jaelan Phillips":"4242975","Jahdae Barron":"4430925","Jahmyr Gibbs":"4429795","Jake Ferguson":"4242355","Jakobi Meyers":"3916433","Jalen Carter":"4685759","Jalen Hurts":"4040715","Jalen McMillan":"4430834","Jalen Milroe":"4432734","Jalen Nailor":"4382466","Jalen Ramsey":"3045373","Jalon Walker":"4685597","Jameis Winston":"2969939","James Conner":"3045147","James Cook":"4379399","James Pearce Jr.":"5081394","Jameson Williams":"4426388","Jared Goff":"3046779","Jared Verse":"4578085","Jauan Jennings":"3886598","Javonte Williams":"4361579","Jaxon Smith-Njigba":"4430878","Jaxson Dart":"4689114","Jaycee Horn":"4362847","Jayden Daniels":"4426348","Jayden Higgins":"4877706","Jayden Reed":"4362249","Jaylen Waddle":"4372016","Jaylen Warren":"4569987","Jaylen Wright":"4682745","Jeffery Simmons":"4035369","Jer'Zhan Newton":"4430560","Jeremiyah Love":"4870808","Jerry Jeudy":"4241463","Jessie Bates III":"3919512","Joe Alt":"4683487","Joe Burrow":"3915511","Jonah Elliss":"4687592","Jonathan Greenard":"3916409","Jonathan Taylor":"4242335","Jordan Addison":"4429205","Jordan Love":"4036378","Jordan Mailata":"4334215","Jordyn Tyson":"4880281","Josh Allen":"3918298","Josh Downs":"4688813","Josh Hines-Allen":"3915239","Josh Jacobs":"4047365","Justin Fields":"4362887","Justin Herbert":"4038941","Justin Jefferson":"4262921","Kaleb Johnson":"4819231","Kamari Lassiter":"4602699","Kayvon Thibodeaux":"4426326","Keenan Allen":"15818","Keldric Faulk":"4870707","Kenneth Walker III":"4567048","Kenyon Sadiq":"5083315","Keon Coleman":"4635008","Khalil Shakir":"4373678","Kirk Cousins":"14880","Kool-Aid McKinstry":"4433975","Kyle Hamilton":"4575517","Kyle Pitts":"4360248","Kyler Murray":"3917315","Kyren Williams":"4430737","Ladd McConkey":"4612826","Laiatu Latu":"4426473","Lamar Jackson":"3916387","Lane Johnson":"15797","Leo Chenal":"4426901","Leonard Williams":"2971622","Luke McCaffrey":"4426948","Luke Musgrave":"4428085","Luke Schoonmaker":"4372096","Luther Burden III":"4685278","Makai Lemon":"4870795","Malaki Starks":"4685530","Malik Nabers":"4595348","Mansoor Delane":"4880124","Mark Andrews":"3116365","Marlon Humphrey":"3126356","Marvin Harrison Jr.":"4432708","Marvin Mims Jr.":"4686472","Mason Graham":"4873232","Mason Taylor":"4808766","Matthew Golden":"4701936","Matthew Stafford":"12483","Maxx Crosby":"3916655","Micah Parsons":"4361423","Michael Mayer":"4429086","Michael Penix Jr.":"4360423","Michael Pittman Jr.":"4035687","Michael Wilson":"4360761","Mike Evans":"16737","Mike Sainristil":"4428414","Minkah Fitzpatrick":"3925345","Montez Sweat":"3134690","Mykel Williams":"4685623","Myles Garrett":"3122132","Nate Wiggins":"4601278","Nick Bolton":"4362759","Nick Bosa":"4040605","Nick Emmanwori":"4869523","Nico Collins":"4258173","Nik Bonitto":"4360259","Omarion Hampton":"4685382","Pat Freiermuth":"4361411","Patrick Mahomes":"3139477","Patrick Queen":"4242207","Patrick Surtain II":"4372012","Payton Wilson":"4361652","Penei Sewell":"4373825","Peter Woods":"4871063","Puka Nacua":"4426515","Quinnen Williams":"4040982","Quinshon Judkins":"4685702","Quinyon Mitchell":"4686273","RJ Harvey":"4568490","Rachaad White":"4697815","Rashan Gary":"4046523","Rashawn Slater":"4242283","Rashee Rice":"4428331","Ray Davis":"4429501","Rhamondre Stevenson":"4569173","Ricky Pearsall":"4428209","Rome Odunze":"4431299","Romeo Doubs":"4361432","Roquan Smith":"3915189","Rueben Bain Jr.":"4870617","Sam Darnold":"3912547","Sam LaPorta":"4430027","Saquon Barkley":"3929630","Sauce Gardner":"4427250","Shedeur Sanders":"4432762","Shemar Stewart":"4685562","Sonny Styles":"5081807","Spencer Rattler":"4426339","Stefon Diggs":"2976212","T.J. Hockenson":"4036133","T.J. Watt":"3045282","Tank Bigsby":"4429013","Tank Dell":"4366031","Tee Higgins":"4239993","Terrion Arnold":"4592837","Terry McLaurin":"3121422","Tetairoa McMillan":"4685472","Theo Johnson":"4429148","Tony Pollard":"3916148","Travis Etienne Jr.":"4239996","Travis Hunter":"4685415","Travis Kelce":"15847","Travon Walker":"4426349","Tre Harris":"4686612","TreVeyon Henderson":"4432710","Tremaine Edmunds":"3929950","Trent McDuffie":"4426405","Trent Williams":"13241","Trevon Diggs":"4040966","Trevor Lawrence":"4360310","Trey Benson":"4429275","Trey Hendrickson":"3052743","Trey McBride":"4361307","Tristan Wirfs":"4240589","Troy Franklin":"4431280","Ty Simpson":"4685522","Tyjae Spears":"4428557","Tyler Nubin":"4430261","Tyler Shough":"4360689","Tyler Smith":"4568652","Tyler Warren":"4431459","Tyrone Tracy Jr.":"4360516","Vita Vea":"3134362","Walter Nolen":"4685503","Wan'Dale Robinson":"4569587","Will Anderson Jr.":"4685724","Will Johnson":"4685408","Will Levis":"4361418","Xavier Legette":"4430034","Xavier McKinney":"4241470","Xavier Worthy":"4683062","Zach Charbonnet":"4426385","Zach Sieler":"3057956","Zaire Franklin":"3124005","Zay Flowers":"4429615"}};
// MARKET-DATA-END
let liveMarket: MarketData = MARKET_BUNDLED;
const isMarketData = (v: unknown): v is MarketData => {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.asOf === "string" && !!o.players && typeof o.players === "object";
};
const setLiveMarket = (m: MarketData): boolean => {
  if (m.asOf < liveMarket.asOf) return false;
  const players: Record<string, [number, number]> = {};
  for (const [k, v] of Object.entries(m.players)) {
    if (!Array.isArray(v)) continue;
    const a = Number(v[0]), b = Number(v[1]);
    if (Number.isFinite(a) && a > 0) players[k] = [Math.max(0.5, Math.min(2, a)), Number.isFinite(b) && b > 0 ? Math.max(0.5, Math.min(2, b)) : a];
  }
  const ids: Record<string, string> = {};
  if (m.ids && typeof m.ids === "object") {
    for (const [k, v] of Object.entries(m.ids)) if (typeof v === "string" && /^\d+$/.test(v)) ids[k] = v;
  } else if (liveMarket.ids) Object.assign(ids, liveMarket.ids);
  liveMarket = { asOf: m.asOf, week: Number(m.week) || 0, source: String(m.source || ""), players, ids };
  return true;
};
const LEGEND_EPOCH = Math.floor(Date.UTC(2026, 11, 1) / 86400000);
let historicalMarketDay: number | null = null;
const marketDay = (now?: number): number => now === undefined && historicalMarketDay !== null ? historicalMarketDay : Math.floor((now ?? Date.now()) / 86400000);
const legendCache = new Map<string, Map<number, { day: number; m: number; prev: number; moved: number }>>();
function legendWalk(name: string, day: number = marketDay()): { m: number; prev: number; moved: number } {
  let byDay = legendCache.get(name);
  if (!byDay) { byDay = new Map(); legendCache.set(name, byDay); }
  const hit = byDay.get(day);
  if (hit) return hit;
  let m = 1, prev = 1, moved = LEGEND_EPOCH;
  for (let d = LEGEND_EPOCH + 1; d <= day; d++) {
    const h = hashStr(name + "|mkt|" + d);
    if (h % 3 !== 0) continue; // about one day in three
    const size = 0.03 + ((Math.floor(h / 7) % 1000) / 1000) * 0.12;
    const pUp = Math.max(0.15, Math.min(0.85, 0.5 + (1 - m) * 1.5));
    const up = (Math.floor(h / 7001) % 1000) / 1000 < pUp;
    prev = m;
    m = Math.round(Math.max(0.75, Math.min(1.4, m * (up ? 1 + size : 1 - size))) * 1000) / 1000;
    moved = d;
  }
  const out = { day, m, prev, moved };
  byDay.set(day, out);
  return out;
}
const LEGEND_NAMES = new Set(PLAYERS.filter((x) => x.packId === "legends").map((x) => x.name));
// 2.61.00: last recorded market multipliers (week 15) and ESPN photo ids of the removed O-linemen, kept for owned cards
// and for refunding any holdings of these players in an old save.
const RETIRED_OL_MARKET: Record<string, [number, number]> = {"Amarius Mims":[1.06,1.08],"Tyler Guyton":[1.21,1.25],"Will Campbell":[1.02,1.02],"Olu Fashanu":[1.03,1.0],"Taliese Fuaga":[0.99,0.97],"Broderick Jones":[1.21,1.25],"Armand Membou":[1.03,1.0],"Kelvin Banks Jr.":[0.99,0.97],"Troy Fautanu":[0.94,0.96],"JC Latham":[1.02,1.04],"Spencer Fano":[0.97,0.97],"Francis Mauigoa":[1.02,1.03],"Kadyn Proctor":[0.81,0.83],"Darnell Wright":[1.18,1.18]};
const RETIRED_OL_IDS: Record<string, string> = {"Amarius Mims":"4431571","Tyler Guyton":"4609048","Will Campbell":"4685298","Olu Fashanu":"4431809","Taliese Fuaga":"4606711","Broderick Jones":"4428990","Armand Membou":"4789907","Kelvin Banks Jr.":"4685260","Troy Fautanu":"4427170","JC Latham":"4431437","Spencer Fano":"4870723","Francis Mauigoa":"4870914","Kadyn Proctor":"4870976","Darnell Wright":"4426358"};
const marketOf = (name: string): { m: number; prev: number } => {
  if (LEGEND_NAMES.has(name)) { const w = legendWalk(name); return { m: w.m, prev: w.prev }; }
  const rq = RETIRED_OL_MARKET[name];
  if (rq && !liveMarket.players[name]) return { m: rq[0], prev: rq[1] };
  const v = liveMarket.players[name];
  return v ? { m: v[0], prev: v[1] } : { m: 1, prev: 1 };
};
const marketMult = (name: string): number => marketOf(name).m;
// Percent change since the last market update (rounded to whole percent).
const marketChange = (name: string): number => { const x = marketOf(name); return x.prev > 0 ? Math.round((x.m / x.prev - 1) * 100) : 0; };
const marketTag = (name: string): string => { const ch = marketChange(name); return ch > 0 ? "▲" + ch + "%" : ch < 0 ? "▼" + Math.abs(ch) + "%" : ""; };
const marketColor = (name: string): string => (marketChange(name) > 0 ? "#1f9d55" : "#d64545");
function MarketTag(p: { card: Card; size?: number }): ReactNode {
  const change = cardMarketChange(p.card);
  const tag = cardMarketTag(p.card);
  if (!tag) return null;
  return <span style={{ color: change > 0 ? "#1f9d55" : "#d64545", fontWeight: 800, fontSize: p.size, whiteSpace: "nowrap" }}>{" " + tag}</span>;
}

// ---- Price trend history (2.56.00) ----
// Recorded weekly market snapshots only (scripts/update-market.py appends to market-history.json). Nothing is invented.
interface MarketHistory { snapshots: { asOf: string; week: number; model?: string; players: Record<string, number> }[] }
// MARKET-HISTORY-BEGIN
const HISTORY_BUNDLED: MarketHistory = {"snapshots":[{"asOf":"2026-11-10","week":9,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.75,"Trey Benson":1.0,"Michael Penix Jr.":0.89,"Jalon Walker":1.0,"Zay Flowers":1.33,"Nate Wiggins":0.81,"Dalton Kincaid":0.98,"Keon Coleman":1.05,"Bryce Young":1.14,"Tetairoa McMillan":1.39,"Caleb Williams":0.88,"Rome Odunze":1.09,"Chase Brown":1.08,"Mason Graham":0.93,"Quinshon Judkins":1.03,"James Pearce Jr.":0.76,"Troy Franklin":0.63,"Jonah Elliss":0.61,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.66,"Jayden Reed":0.51,"Edgerrin Cooper":0.65,"Kamari Lassiter":1.33,"Calen Bullock":1.07,"Adonai Mitchell":0.63,"Laiatu Latu":0.92,"Brian Thomas Jr.":0.72,"Travis Hunter":0.63,"Xavier Worthy":0.95,"Rashee Rice":0.91,"Ashton Jeanty":1.28,"Jack Bech":0.52,"Ladd McConkey":0.81,"Omarion Hampton":0.91,"Jared Verse":0.74,"Blake Corum":1.15,"Chop Robinson":0.68,"Jaylen Wright":0.63,"J.J. McCarthy":0.64,"Jordan Addison":0.85,"Drake Maye":1.18,"Spencer Rattler":0.76,"Kool-Aid McKinstry":0.9,"Jaxson Dart":0.51,"Tyrone Tracy Jr.":0.76,"Braelon Allen":1.16,"Cooper DeJean":1.25,"Quinyon Mitchell":1.15,"Payton Wilson":1.15,"Kaleb Johnson":0.56,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.14,"AJ Barner":0.79,"Bucky Irving":1.35,"Emeka Egbuka":1.01,"Cam Ward":0.86,"Tyjae Spears":0.58,"Jer'Zhan Newton":0.76,"Ben Sinnott":0.52,"Michael Wilson":1.21,"Kyle Pitts":1.05,"Isaiah Likely":1.41,"Ray Davis":0.58,"Xavier Legette":0.5,"Gervon Dexter":1.06,"Andrei Iosivas":0.52,"Shedeur Sanders":0.76,"Luke Schoonmaker":0.59,"Marvin Mims Jr.":0.6,"Sam LaPorta":1.18,"Luke Musgrave":1.0,"Tank Dell":0.77,"Anthony Richardson":0.76,"Tank Bigsby":0.55,"Leo Chenal":0.54,"Michael Mayer":1.0,"Joe Alt":0.83,"Kyren Williams":1.33,"Jaylen Waddle":1.01,"Jalen Nailor":0.67,"TreVeyon Henderson":0.5,"Abdul Carter":0.76,"Breece Hall":0.6,"Jalen Carter":1.23,"Brock Purdy":1.2,"Kenneth Walker III":1.41,"Rachaad White":0.89,"Will Levis":1.0,"Brian Robinson Jr.":0.69,"Colston Loveland":1.03,"Luther Burden III":1.45,"Tyler Warren":0.92,"Matthew Golden":1.41,"Mason Taylor":0.81,"Mykel Williams":0.66,"Tyler Shough":1.03,"Dillon Gabriel":1.0,"Jalen Milroe":0.76,"Cam Skattebo":0.95,"RJ Harvey":0.87,"Jayden Higgins":1.0,"Tre Harris":0.77,"Harold Fannin Jr.":1.13,"Carson Schwesinger":1.18,"Malaki Starks":1.25,"Jahdae Barron":0.93,"Will Johnson":0.52,"Walter Nolen":0.77,"Shemar Stewart":0.55,"Nick Emmanwori":1.02,"Luke McCaffrey":0.76,"Mike Sainristil":0.67,"Dallas Turner":0.82,"Theo Johnson":0.58,"Cole Bishop":1.29,"Tyler Nubin":0.77,"Jalen McMillan":0.76,"Brenton Strange":1.02,"Jack Campbell":0.96,"Josh Downs":0.96,"Christian Watson":1.5,"Brian Branch":0.79,"Jaylen Warren":1.21,"Zach Charbonnet":0.73,"Dontayvion Wicks":0.75,"Fernando Mendoza":0.59,"David Bailey":1.02,"Jeremiyah Love":0.56,"Carnell Tate":1.02,"Arvell Reese":1.18,"Mansoor Delane":1.05,"Sonny Styles":1.16,"Jordyn Tyson":0.76,"Caleb Downs":1.29,"Ty Simpson":1.0,"Rueben Bain Jr.":0.73,"Kenyon Sadiq":0.71,"Makai Lemon":0.9,"Peter Woods":0.69,"Keldric Faulk":0.58,"Jadarian Price":0.56,"Kyler Murray":0.85,"Trey McBride":1.46,"Bijan Robinson":1.39,"Drake London":1.22,"Lamar Jackson":0.65,"Derrick Henry":1.27,"Josh Allen":1.33,"James Cook":1.38,"Derrick Brown":1.05,"Chuba Hubbard":1.36,"DJ Moore":0.85,"Montez Sweat":0.68,"Joe Burrow":1.42,"Ja'Marr Chase":1.38,"Myles Garrett":0.76,"Denzel Ward":1.21,"Dak Prescott":1.14,"CeeDee Lamb":1.36,"Bo Nix":1.0,"Patrick Surtain II":0.8,"Jahmyr Gibbs":1.36,"Amon-Ra St. Brown":1.58,"Jordan Love":1.23,"Micah Parsons":0.76,"C.J. Stroud":1.23,"Nico Collins":1.2,"Jonathan Taylor":1.34,"DeForest Buckner":1.29,"Trevor Lawrence":1.2,"Josh Hines-Allen":1.19,"Patrick Mahomes":1.1,"Travis Kelce":1.14,"Maxx Crosby":1.17,"Brock Bowers":1.4,"Justin Herbert":0.84,"Derwin James":0.6,"Matthew Stafford":1.06,"Puka Nacua":1.11,"Jameson Williams":1.42,"De'Von Achane":0.53,"Justin Jefferson":1.18,"Aaron Jones":1.07,"Stefon Diggs":1.15,"Christian Gonzalez":0.81,"Alvin Kamara":0.97,"Chris Olave":1.44,"Malik Nabers":1.57,"Dexter Lawrence":1.4,"Garrett Wilson":1.23,"Sauce Gardner":0.69,"Jalen Hurts":0.68,"Saquon Barkley":0.83,"T.J. Watt":0.89,"DK Metcalf":1.05,"Christian McCaffrey":1.32,"Nick Bosa":0.52,"Jaxon Smith-Njigba":1.47,"Devon Witherspoon":1.21,"Baker Mayfield":0.64,"Mike Evans":1.21,"Jeffery Simmons":1.33,"Calvin Ridley":0.73,"Jayden Daniels":1.03,"Terry McLaurin":0.8,"Budda Baker":1.43,"A.J. Terrell":0.59,"Roquan Smith":1.1,"Khalil Shakir":1.09,"Jaycee Horn":0.5,"Tremaine Edmunds":0.95,"Trey Hendrickson":0.59,"Jerry Jeudy":0.73,"Trevon Diggs":0.66,"Courtland Sutton":0.9,"Aidan Hutchinson":1.17,"Josh Jacobs":0.84,"Will Anderson Jr.":1.44,"Michael Pittman Jr.":0.54,"Travon Walker":1.04,"Chris Jones":0.95,"Jakobi Meyers":1.07,"Rashawn Slater":0.83,"Davante Adams":0.92,"Zach Sieler":1.06,"Harrison Smith":0.87,"Hunter Henry":1.05,"Demario Davis":0.98,"Brian Burns":0.52,"Quinnen Williams":1.45,"A.J. Brown":0.5,"Cameron Heyward":1.27,"George Kittle":1.31,"Sam Darnold":0.84,"Antoine Winfield Jr.":0.85,"Tony Pollard":1.12,"Zaire Franklin":0.7,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.17,"Kirk Cousins":1.19,"Geno Smith":1.02,"Jameis Winston":0.86,"Daniel Jones":0.59,"Justin Fields":0.76,"Cooper Kupp":0.85,"Brandon Aiyuk":0.75,"George Pickens":1.15,"Chris Godwin":0.8,"Tee Higgins":1.4,"DeVonta Smith":0.93,"Deebo Samuel":0.86,"Jauan Jennings":0.7,"Mark Andrews":0.74,"T.J. Hockenson":1.1,"Jake Ferguson":0.72,"David Njoku":0.51,"David Montgomery":0.63,"Javonte Williams":1.34,"James Conner":1.0,"Isiah Pacheco":0.76,"Travis Etienne Jr.":0.53,"D'Andre Swift":1.39,"Penei Sewell":0.99,"Lane Johnson":0.7,"Tristan Wirfs":1.08,"Trent Williams":1.17,"Tyler Smith":1.11,"Danielle Hunter":1.13,"Fred Warner":1.23,"Kyle Hamilton":1.42,"Minkah Fitzpatrick":1.26,"Jalen Ramsey":1.34,"Marlon Humphrey":1.03,"Trent McDuffie":0.96,"Kayvon Thibodeaux":0.86,"Rashan Gary":0.86,"Foyesade Oluokun":1.08,"Patrick Queen":1.09,"Vita Vea":0.8,"Leonard Williams":1.06,"Xavier McKinney":1.25,"Jonathan Greenard":0.58,"Nik Bonitto":1.05,"Pat Freiermuth":1.1,"Evan Engram":0.64,"Jordan Mailata":0.82,"Keenan Allen":0.97,"Derek Stingley Jr.":0.85,"Dallas Goedert":0.94,"Rhamondre Stevenson":1.11,"Romeo Doubs":0.88,"Jessie Bates III":1.29,"Jaelan Phillips":0.73,"Christian Darrisaw":0.91,"Alex Highsmith":0.93,"Nick Bolton":1.16,"Wan'Dale Robinson":1.03}},{"asOf":"2026-11-17","week":10,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.71,"Trey Benson":1.0,"Michael Penix Jr.":0.88,"Jalon Walker":1.0,"Zay Flowers":1.31,"Nate Wiggins":0.79,"Dalton Kincaid":1.05,"Keon Coleman":0.99,"Bryce Young":1.11,"Tetairoa McMillan":1.34,"Caleb Williams":0.91,"Rome Odunze":1.12,"Chase Brown":1.11,"Mason Graham":0.96,"Quinshon Judkins":1.05,"James Pearce Jr.":0.74,"Troy Franklin":0.61,"Jonah Elliss":0.55,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.58,"Jayden Reed":0.51,"Edgerrin Cooper":0.59,"Kamari Lassiter":1.35,"Calen Bullock":1.14,"Adonai Mitchell":0.65,"Laiatu Latu":0.95,"Brian Thomas Jr.":0.69,"Travis Hunter":0.61,"Xavier Worthy":0.92,"Rashee Rice":0.94,"Ashton Jeanty":1.2,"Jack Bech":0.51,"Ladd McConkey":0.77,"Omarion Hampton":0.92,"Jared Verse":0.68,"Blake Corum":1.16,"Chop Robinson":0.7,"Jaylen Wright":0.61,"J.J. McCarthy":0.69,"Jordan Addison":0.8,"Drake Maye":1.14,"Spencer Rattler":0.74,"Kool-Aid McKinstry":0.93,"Jaxson Dart":0.51,"Tyrone Tracy Jr.":0.7,"Braelon Allen":1.12,"Cooper DeJean":1.24,"Quinyon Mitchell":1.15,"Payton Wilson":1.18,"Kaleb Johnson":0.54,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.2,"AJ Barner":0.81,"Bucky Irving":1.39,"Emeka Egbuka":0.97,"Cam Ward":0.92,"Tyjae Spears":0.56,"Jer'Zhan Newton":0.71,"Ben Sinnott":0.51,"Michael Wilson":1.22,"Kyle Pitts":0.99,"Isaiah Likely":1.45,"Ray Davis":0.54,"Xavier Legette":0.5,"Gervon Dexter":1.05,"Andrei Iosivas":0.51,"Shedeur Sanders":0.74,"Luke Schoonmaker":0.57,"Marvin Mims Jr.":0.58,"Sam LaPorta":1.09,"Luke Musgrave":1.0,"Tank Dell":0.77,"Anthony Richardson":0.71,"Tank Bigsby":0.53,"Leo Chenal":0.52,"Michael Mayer":0.96,"Joe Alt":0.84,"Kyren Williams":1.26,"Jaylen Waddle":0.99,"Jalen Nailor":0.65,"TreVeyon Henderson":0.5,"Abdul Carter":0.74,"Breece Hall":0.64,"Jalen Carter":1.31,"Brock Purdy":1.26,"Kenneth Walker III":1.42,"Rachaad White":0.9,"Will Levis":1.0,"Brian Robinson Jr.":0.6,"Colston Loveland":1.06,"Luther Burden III":1.49,"Tyler Warren":0.89,"Matthew Golden":1.45,"Mason Taylor":0.84,"Mykel Williams":0.67,"Tyler Shough":1.06,"Dillon Gabriel":1.0,"Jalen Milroe":0.74,"Cam Skattebo":0.98,"RJ Harvey":0.82,"Jayden Higgins":1.0,"Tre Harris":0.79,"Harold Fannin Jr.":1.24,"Carson Schwesinger":1.24,"Malaki Starks":1.23,"Jahdae Barron":0.94,"Will Johnson":0.51,"Walter Nolen":0.81,"Shemar Stewart":0.52,"Nick Emmanwori":1.04,"Luke McCaffrey":0.74,"Mike Sainristil":0.59,"Dallas Turner":0.86,"Theo Johnson":0.54,"Cole Bishop":1.26,"Tyler Nubin":0.71,"Jalen McMillan":0.74,"Brenton Strange":1.02,"Jack Campbell":0.87,"Josh Downs":0.99,"Christian Watson":1.54,"Brian Branch":0.85,"Jaylen Warren":1.24,"Zach Charbonnet":0.65,"Dontayvion Wicks":0.69,"Fernando Mendoza":0.57,"David Bailey":1.01,"Jeremiyah Love":0.5,"Carnell Tate":0.99,"Arvell Reese":1.24,"Mansoor Delane":1.02,"Sonny Styles":1.18,"Jordyn Tyson":0.71,"Caleb Downs":1.34,"Ty Simpson":1.0,"Rueben Bain Jr.":0.76,"Kenyon Sadiq":0.71,"Makai Lemon":0.97,"Peter Woods":0.59,"Keldric Faulk":0.57,"Jadarian Price":0.61,"Kyler Murray":0.79,"Trey McBride":1.49,"Bijan Robinson":1.4,"Drake London":1.26,"Lamar Jackson":0.6,"Derrick Henry":1.24,"Josh Allen":1.35,"James Cook":1.42,"Derrick Brown":1.08,"Chuba Hubbard":1.4,"DJ Moore":0.88,"Montez Sweat":0.73,"Joe Burrow":1.49,"Ja'Marr Chase":1.54,"Myles Garrett":0.75,"Denzel Ward":1.25,"Dak Prescott":1.22,"CeeDee Lamb":1.4,"Bo Nix":1.03,"Patrick Surtain II":0.82,"Jahmyr Gibbs":1.4,"Amon-Ra St. Brown":1.62,"Jordan Love":1.24,"Micah Parsons":0.74,"C.J. Stroud":1.27,"Nico Collins":1.26,"Jonathan Taylor":1.28,"DeForest Buckner":1.24,"Trevor Lawrence":1.24,"Josh Hines-Allen":1.16,"Patrick Mahomes":1.14,"Travis Kelce":1.18,"Maxx Crosby":1.31,"Brock Bowers":1.44,"Justin Herbert":0.86,"Derwin James":0.55,"Matthew Stafford":1.07,"Puka Nacua":1.14,"Jameson Williams":1.39,"De'Von Achane":0.51,"Justin Jefferson":1.2,"Aaron Jones":1.03,"Stefon Diggs":1.19,"Christian Gonzalez":0.87,"Alvin Kamara":0.98,"Chris Olave":1.41,"Malik Nabers":1.48,"Dexter Lawrence":1.4,"Garrett Wilson":1.2,"Sauce Gardner":0.74,"Jalen Hurts":0.62,"Saquon Barkley":0.83,"T.J. Watt":0.87,"DK Metcalf":1.08,"Christian McCaffrey":1.36,"Nick Bosa":0.51,"Jaxon Smith-Njigba":1.52,"Devon Witherspoon":1.25,"Baker Mayfield":0.6,"Mike Evans":1.07,"Jeffery Simmons":1.37,"Calvin Ridley":0.71,"Jayden Daniels":1.07,"Terry McLaurin":0.69,"Budda Baker":1.4,"A.J. Terrell":0.64,"Roquan Smith":1.12,"Khalil Shakir":1.09,"Jaycee Horn":0.5,"Tremaine Edmunds":0.84,"Trey Hendrickson":0.57,"Jerry Jeudy":0.72,"Trevon Diggs":0.58,"Courtland Sutton":0.92,"Aidan Hutchinson":1.17,"Josh Jacobs":0.8,"Will Anderson Jr.":1.48,"Michael Pittman Jr.":0.52,"Travon Walker":1.04,"Chris Jones":0.97,"Jakobi Meyers":1.05,"Rashawn Slater":0.84,"Davante Adams":0.82,"Zach Sieler":1.04,"Harrison Smith":0.9,"Hunter Henry":1.01,"Demario Davis":0.98,"Brian Burns":0.51,"Quinnen Williams":1.61,"A.J. Brown":0.5,"Cameron Heyward":1.27,"George Kittle":1.35,"Sam Darnold":0.79,"Antoine Winfield Jr.":0.85,"Tony Pollard":1.26,"Zaire Franklin":0.61,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.15,"Kirk Cousins":1.2,"Geno Smith":1.01,"Jameis Winston":0.77,"Daniel Jones":0.57,"Justin Fields":0.74,"Cooper Kupp":0.88,"Brandon Aiyuk":0.75,"George Pickens":1.19,"Chris Godwin":0.78,"Tee Higgins":1.44,"DeVonta Smith":0.9,"Deebo Samuel":0.89,"Jauan Jennings":0.7,"Mark Andrews":0.76,"T.J. Hockenson":1.09,"Jake Ferguson":0.71,"David Njoku":0.5,"David Montgomery":0.56,"Javonte Williams":1.32,"James Conner":1.0,"Isiah Pacheco":0.74,"Travis Etienne Jr.":0.52,"D'Andre Swift":1.38,"Penei Sewell":0.99,"Lane Johnson":0.7,"Tristan Wirfs":1.1,"Trent Williams":1.22,"Tyler Smith":1.16,"Danielle Hunter":1.06,"Fred Warner":1.23,"Kyle Hamilton":1.4,"Minkah Fitzpatrick":1.24,"Jalen Ramsey":1.35,"Marlon Humphrey":1.1,"Trent McDuffie":0.97,"Kayvon Thibodeaux":0.99,"Rashan Gary":0.88,"Foyesade Oluokun":1.1,"Patrick Queen":1.16,"Vita Vea":0.81,"Leonard Williams":0.99,"Xavier McKinney":1.34,"Jonathan Greenard":0.57,"Nik Bonitto":1.08,"Pat Freiermuth":1.1,"Evan Engram":0.63,"Jordan Mailata":0.81,"Keenan Allen":0.99,"Derek Stingley Jr.":0.87,"Dallas Goedert":0.97,"Rhamondre Stevenson":1.08,"Romeo Doubs":0.75,"Jessie Bates III":1.29,"Jaelan Phillips":0.75,"Christian Darrisaw":0.91,"Alex Highsmith":0.93,"Nick Bolton":1.2,"Wan'Dale Robinson":1.0}},{"asOf":"2026-11-24","week":11,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.67,"Trey Benson":1.0,"Michael Penix Jr.":0.86,"Jalon Walker":1.0,"Zay Flowers":1.27,"Nate Wiggins":0.78,"Dalton Kincaid":1.07,"Keon Coleman":0.9,"Bryce Young":1.1,"Tetairoa McMillan":1.38,"Caleb Williams":0.94,"Rome Odunze":1.15,"Chase Brown":1.13,"Mason Graham":0.99,"Quinshon Judkins":1.06,"James Pearce Jr.":0.72,"Troy Franklin":0.6,"Jonah Elliss":0.53,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.54,"Jayden Reed":0.5,"Edgerrin Cooper":0.56,"Kamari Lassiter":1.35,"Calen Bullock":1.16,"Adonai Mitchell":0.67,"Laiatu Latu":0.97,"Brian Thomas Jr.":0.74,"Travis Hunter":0.6,"Xavier Worthy":0.93,"Rashee Rice":1.01,"Ashton Jeanty":1.2,"Jack Bech":0.52,"Ladd McConkey":0.79,"Omarion Hampton":0.95,"Jared Verse":0.67,"Blake Corum":1.18,"Chop Robinson":0.75,"Jaylen Wright":0.57,"J.J. McCarthy":0.72,"Jordan Addison":0.76,"Drake Maye":1.11,"Spencer Rattler":0.72,"Kool-Aid McKinstry":0.96,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.62,"Braelon Allen":1.08,"Cooper DeJean":1.21,"Quinyon Mitchell":1.1,"Payton Wilson":1.18,"Kaleb Johnson":0.54,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.25,"AJ Barner":0.84,"Bucky Irving":1.45,"Emeka Egbuka":0.9,"Cam Ward":1.0,"Tyjae Spears":0.54,"Jer'Zhan Newton":0.62,"Ben Sinnott":0.51,"Michael Wilson":1.19,"Kyle Pitts":0.97,"Isaiah Likely":1.46,"Ray Davis":0.52,"Xavier Legette":0.5,"Gervon Dexter":1.07,"Andrei Iosivas":0.5,"Shedeur Sanders":0.72,"Luke Schoonmaker":0.54,"Marvin Mims Jr.":0.6,"Sam LaPorta":1.08,"Luke Musgrave":1.0,"Tank Dell":0.81,"Anthony Richardson":0.69,"Tank Bigsby":0.51,"Leo Chenal":0.51,"Michael Mayer":0.91,"Joe Alt":0.88,"Kyren Williams":1.23,"Jaylen Waddle":1.02,"Jalen Nailor":0.65,"TreVeyon Henderson":0.5,"Abdul Carter":0.73,"Breece Hall":0.72,"Jalen Carter":1.34,"Brock Purdy":1.29,"Kenneth Walker III":1.38,"Rachaad White":0.85,"Will Levis":1.0,"Brian Robinson Jr.":0.55,"Colston Loveland":1.1,"Luther Burden III":1.48,"Tyler Warren":0.89,"Matthew Golden":1.49,"Mason Taylor":0.81,"Mykel Williams":0.66,"Tyler Shough":1.04,"Dillon Gabriel":1.0,"Jalen Milroe":0.72,"Cam Skattebo":1.01,"RJ Harvey":0.74,"Jayden Higgins":1.0,"Tre Harris":0.82,"Harold Fannin Jr.":1.32,"Carson Schwesinger":1.28,"Malaki Starks":1.24,"Jahdae Barron":0.92,"Will Johnson":0.5,"Walter Nolen":0.91,"Shemar Stewart":0.51,"Nick Emmanwori":1.05,"Luke McCaffrey":0.69,"Mike Sainristil":0.57,"Dallas Turner":0.87,"Theo Johnson":0.53,"Cole Bishop":1.23,"Tyler Nubin":0.7,"Jalen McMillan":0.72,"Brenton Strange":1.0,"Jack Campbell":0.75,"Josh Downs":1.06,"Christian Watson":1.58,"Brian Branch":0.95,"Jaylen Warren":1.22,"Zach Charbonnet":0.61,"Dontayvion Wicks":0.64,"Fernando Mendoza":0.58,"David Bailey":1.04,"Jeremiyah Love":0.5,"Carnell Tate":0.99,"Arvell Reese":1.25,"Mansoor Delane":0.99,"Sonny Styles":1.16,"Jordyn Tyson":0.69,"Caleb Downs":1.37,"Ty Simpson":1.0,"Rueben Bain Jr.":0.73,"Kenyon Sadiq":0.73,"Makai Lemon":1.0,"Peter Woods":0.55,"Keldric Faulk":0.58,"Jadarian Price":0.64,"Kyler Murray":0.7,"Trey McBride":1.48,"Bijan Robinson":1.41,"Drake London":1.3,"Lamar Jackson":0.55,"Derrick Henry":1.26,"Josh Allen":1.32,"James Cook":1.44,"Derrick Brown":1.16,"Chuba Hubbard":1.49,"DJ Moore":0.94,"Montez Sweat":0.82,"Joe Burrow":1.49,"Ja'Marr Chase":1.59,"Myles Garrett":0.76,"Denzel Ward":1.28,"Dak Prescott":1.3,"CeeDee Lamb":1.44,"Bo Nix":1.04,"Patrick Surtain II":0.85,"Jahmyr Gibbs":1.44,"Amon-Ra St. Brown":1.65,"Jordan Love":1.24,"Micah Parsons":0.72,"C.J. Stroud":1.28,"Nico Collins":1.33,"Jonathan Taylor":1.19,"DeForest Buckner":1.23,"Trevor Lawrence":1.21,"Josh Hines-Allen":1.19,"Patrick Mahomes":1.22,"Travis Kelce":1.21,"Maxx Crosby":1.35,"Brock Bowers":1.43,"Justin Herbert":0.91,"Derwin James":0.52,"Matthew Stafford":1.06,"Puka Nacua":1.17,"Jameson Williams":1.39,"De'Von Achane":0.51,"Justin Jefferson":1.24,"Aaron Jones":1.0,"Stefon Diggs":1.22,"Christian Gonzalez":0.93,"Alvin Kamara":0.97,"Chris Olave":1.43,"Malik Nabers":1.44,"Dexter Lawrence":1.37,"Garrett Wilson":1.2,"Sauce Gardner":0.75,"Jalen Hurts":0.57,"Saquon Barkley":0.9,"T.J. Watt":0.87,"DK Metcalf":1.05,"Christian McCaffrey":1.4,"Nick Bosa":0.51,"Jaxon Smith-Njigba":1.56,"Devon Witherspoon":1.27,"Baker Mayfield":0.62,"Mike Evans":1.08,"Jeffery Simmons":1.41,"Calvin Ridley":0.69,"Jayden Daniels":1.08,"Terry McLaurin":0.6,"Budda Baker":1.4,"A.J. Terrell":0.68,"Roquan Smith":1.14,"Khalil Shakir":1.12,"Jaycee Horn":0.5,"Tremaine Edmunds":0.72,"Trey Hendrickson":0.59,"Jerry Jeudy":0.73,"Trevon Diggs":0.54,"Courtland Sutton":0.92,"Aidan Hutchinson":1.12,"Josh Jacobs":0.79,"Will Anderson Jr.":1.53,"Michael Pittman Jr.":0.51,"Travon Walker":1.07,"Chris Jones":0.99,"Jakobi Meyers":1.06,"Rashawn Slater":0.88,"Davante Adams":0.78,"Zach Sieler":0.96,"Harrison Smith":0.88,"Hunter Henry":1.01,"Demario Davis":0.99,"Brian Burns":0.5,"Quinnen Williams":1.8,"A.J. Brown":0.5,"Cameron Heyward":1.31,"George Kittle":1.39,"Sam Darnold":0.76,"Antoine Winfield Jr.":0.84,"Tony Pollard":1.29,"Zaire Franklin":0.57,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.13,"Kirk Cousins":1.16,"Geno Smith":0.99,"Jameis Winston":0.71,"Daniel Jones":0.56,"Justin Fields":0.72,"Cooper Kupp":0.9,"Brandon Aiyuk":0.75,"George Pickens":1.27,"Chris Godwin":0.76,"Tee Higgins":1.55,"DeVonta Smith":0.87,"Deebo Samuel":0.92,"Jauan Jennings":0.7,"Mark Andrews":0.78,"T.J. Hockenson":1.09,"Jake Ferguson":0.69,"David Njoku":0.5,"David Montgomery":0.58,"Javonte Williams":1.33,"James Conner":1.0,"Isiah Pacheco":0.72,"Travis Etienne Jr.":0.53,"D'Andre Swift":1.35,"Penei Sewell":1.01,"Lane Johnson":0.7,"Tristan Wirfs":1.12,"Trent Williams":1.26,"Tyler Smith":1.22,"Danielle Hunter":1.0,"Fred Warner":1.24,"Kyle Hamilton":1.4,"Minkah Fitzpatrick":1.22,"Jalen Ramsey":1.26,"Marlon Humphrey":1.08,"Trent McDuffie":0.97,"Kayvon Thibodeaux":1.06,"Rashan Gary":0.9,"Foyesade Oluokun":1.13,"Patrick Queen":1.2,"Vita Vea":0.83,"Leonard Williams":0.98,"Xavier McKinney":1.39,"Jonathan Greenard":0.61,"Nik Bonitto":1.12,"Pat Freiermuth":1.13,"Evan Engram":0.67,"Jordan Mailata":0.82,"Keenan Allen":0.98,"Derek Stingley Jr.":0.92,"Dallas Goedert":0.98,"Rhamondre Stevenson":1.07,"Romeo Doubs":0.69,"Jessie Bates III":1.24,"Jaelan Phillips":0.78,"Christian Darrisaw":0.91,"Alex Highsmith":0.96,"Nick Bolton":1.19,"Wan'Dale Robinson":0.95}},{"asOf":"2026-12-01","week":12,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.69,"Trey Benson":1.0,"Michael Penix Jr.":0.84,"Jalon Walker":1.0,"Zay Flowers":1.31,"Nate Wiggins":0.75,"Dalton Kincaid":0.99,"Keon Coleman":0.83,"Bryce Young":1.11,"Tetairoa McMillan":1.38,"Caleb Williams":0.98,"Rome Odunze":1.19,"Chase Brown":1.1,"Mason Graham":1.02,"Quinshon Judkins":1.02,"James Pearce Jr.":0.69,"Troy Franklin":0.55,"Jonah Elliss":0.51,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.52,"Jayden Reed":0.5,"Edgerrin Cooper":0.54,"Kamari Lassiter":1.33,"Calen Bullock":1.17,"Adonai Mitchell":0.69,"Laiatu Latu":1.0,"Brian Thomas Jr.":0.72,"Travis Hunter":0.58,"Xavier Worthy":0.9,"Rashee Rice":1.01,"Ashton Jeanty":1.22,"Jack Bech":0.54,"Ladd McConkey":0.82,"Omarion Hampton":0.97,"Jared Verse":0.69,"Blake Corum":1.24,"Chop Robinson":0.79,"Jaylen Wright":0.55,"J.J. McCarthy":0.75,"Jordan Addison":0.67,"Drake Maye":1.03,"Spencer Rattler":0.69,"Kool-Aid McKinstry":1.0,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.56,"Braelon Allen":1.01,"Cooper DeJean":1.14,"Quinyon Mitchell":1.04,"Payton Wilson":1.17,"Kaleb Johnson":0.56,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.3,"AJ Barner":0.87,"Bucky Irving":1.49,"Emeka Egbuka":0.92,"Cam Ward":1.08,"Tyjae Spears":0.52,"Jer'Zhan Newton":0.62,"Ben Sinnott":0.5,"Michael Wilson":1.05,"Kyle Pitts":0.91,"Isaiah Likely":1.43,"Ray Davis":0.51,"Xavier Legette":0.5,"Gervon Dexter":1.04,"Andrei Iosivas":0.5,"Shedeur Sanders":0.67,"Luke Schoonmaker":0.52,"Marvin Mims Jr.":0.58,"Sam LaPorta":1.1,"Luke Musgrave":1.0,"Tank Dell":0.85,"Anthony Richardson":0.67,"Tank Bigsby":0.51,"Leo Chenal":0.5,"Michael Mayer":0.94,"Joe Alt":0.91,"Kyren Williams":1.21,"Jaylen Waddle":1.03,"Jalen Nailor":0.57,"TreVeyon Henderson":0.5,"Abdul Carter":0.72,"Breece Hall":0.74,"Jalen Carter":1.36,"Brock Purdy":1.26,"Kenneth Walker III":1.31,"Rachaad White":0.77,"Will Levis":1.0,"Brian Robinson Jr.":0.53,"Colston Loveland":1.06,"Luther Burden III":1.39,"Tyler Warren":0.91,"Matthew Golden":1.51,"Mason Taylor":0.79,"Mykel Williams":0.69,"Tyler Shough":1.02,"Dillon Gabriel":1.0,"Jalen Milroe":0.69,"Cam Skattebo":1.0,"RJ Harvey":0.62,"Jayden Higgins":1.0,"Tre Harris":0.84,"Harold Fannin Jr.":1.32,"Carson Schwesinger":1.31,"Malaki Starks":1.23,"Jahdae Barron":0.86,"Will Johnson":0.5,"Walter Nolen":0.94,"Shemar Stewart":0.51,"Nick Emmanwori":1.03,"Luke McCaffrey":0.6,"Mike Sainristil":0.55,"Dallas Turner":0.86,"Theo Johnson":0.51,"Cole Bishop":1.19,"Tyler Nubin":0.68,"Jalen McMillan":0.69,"Brenton Strange":0.99,"Jack Campbell":0.66,"Josh Downs":1.03,"Christian Watson":1.6,"Brian Branch":1.03,"Jaylen Warren":1.18,"Zach Charbonnet":0.64,"Dontayvion Wicks":0.58,"Fernando Mendoza":0.63,"David Bailey":1.1,"Jeremiyah Love":0.5,"Carnell Tate":1.04,"Arvell Reese":1.25,"Mansoor Delane":0.96,"Sonny Styles":1.14,"Jordyn Tyson":0.68,"Caleb Downs":1.38,"Ty Simpson":1.0,"Rueben Bain Jr.":0.68,"Kenyon Sadiq":0.73,"Makai Lemon":1.01,"Peter Woods":0.54,"Keldric Faulk":0.58,"Jadarian Price":0.66,"Kyler Murray":0.6,"Trey McBride":1.45,"Bijan Robinson":1.45,"Drake London":1.3,"Lamar Jackson":0.52,"Derrick Henry":1.26,"Josh Allen":1.24,"James Cook":1.47,"Derrick Brown":1.18,"Chuba Hubbard":1.61,"DJ Moore":0.97,"Montez Sweat":0.84,"Joe Burrow":1.45,"Ja'Marr Chase":1.61,"Myles Garrett":0.79,"Denzel Ward":1.24,"Dak Prescott":1.34,"CeeDee Lamb":1.48,"Bo Nix":0.99,"Patrick Surtain II":0.87,"Jahmyr Gibbs":1.48,"Amon-Ra St. Brown":1.67,"Jordan Love":1.21,"Micah Parsons":0.69,"C.J. Stroud":1.31,"Nico Collins":1.39,"Jonathan Taylor":1.23,"DeForest Buckner":1.27,"Trevor Lawrence":1.19,"Josh Hines-Allen":1.27,"Patrick Mahomes":1.23,"Travis Kelce":1.25,"Maxx Crosby":1.38,"Brock Bowers":1.29,"Justin Herbert":0.9,"Derwin James":0.51,"Matthew Stafford":1.03,"Puka Nacua":1.19,"Jameson Williams":1.36,"De'Von Achane":0.5,"Justin Jefferson":1.25,"Aaron Jones":1.01,"Stefon Diggs":1.24,"Christian Gonzalez":1.02,"Alvin Kamara":0.92,"Chris Olave":1.45,"Malik Nabers":1.4,"Dexter Lawrence":1.22,"Garrett Wilson":1.17,"Sauce Gardner":0.73,"Jalen Hurts":0.54,"Saquon Barkley":0.88,"T.J. Watt":0.88,"DK Metcalf":1.04,"Christian McCaffrey":1.49,"Nick Bosa":0.52,"Jaxon Smith-Njigba":1.61,"Devon Witherspoon":1.25,"Baker Mayfield":0.66,"Mike Evans":1.08,"Jeffery Simmons":1.45,"Calvin Ridley":0.67,"Jayden Daniels":1.06,"Terry McLaurin":0.55,"Budda Baker":1.4,"A.J. Terrell":0.76,"Roquan Smith":1.13,"Khalil Shakir":1.1,"Jaycee Horn":0.5,"Tremaine Edmunds":0.65,"Trey Hendrickson":0.63,"Jerry Jeudy":0.79,"Trevon Diggs":0.52,"Courtland Sutton":0.87,"Aidan Hutchinson":1.02,"Josh Jacobs":0.7,"Will Anderson Jr.":1.55,"Michael Pittman Jr.":0.5,"Travon Walker":1.09,"Chris Jones":1.02,"Jakobi Meyers":1.08,"Rashawn Slater":0.91,"Davante Adams":0.73,"Zach Sieler":0.84,"Harrison Smith":0.84,"Hunter Henry":0.97,"Demario Davis":0.99,"Brian Burns":0.5,"Quinnen Williams":1.83,"A.J. Brown":0.5,"Cameron Heyward":1.35,"George Kittle":1.41,"Sam Darnold":0.75,"Antoine Winfield Jr.":0.81,"Tony Pollard":1.32,"Zaire Franklin":0.53,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.13,"Kirk Cousins":1.09,"Geno Smith":0.98,"Jameis Winston":0.68,"Daniel Jones":0.53,"Justin Fields":0.69,"Cooper Kupp":0.96,"Brandon Aiyuk":0.75,"George Pickens":1.31,"Chris Godwin":0.75,"Tee Higgins":1.48,"DeVonta Smith":0.89,"Deebo Samuel":0.94,"Jauan Jennings":0.7,"Mark Andrews":0.82,"T.J. Hockenson":1.1,"Jake Ferguson":0.67,"David Njoku":0.5,"David Montgomery":0.62,"Javonte Williams":1.42,"James Conner":1.0,"Isiah Pacheco":0.69,"Travis Etienne Jr.":0.59,"D'Andre Swift":1.37,"Penei Sewell":1.04,"Lane Johnson":0.7,"Tristan Wirfs":1.1,"Trent Williams":1.27,"Tyler Smith":1.26,"Danielle Hunter":0.89,"Fred Warner":1.22,"Kyle Hamilton":1.41,"Minkah Fitzpatrick":1.24,"Jalen Ramsey":1.26,"Marlon Humphrey":1.04,"Trent McDuffie":0.98,"Kayvon Thibodeaux":1.1,"Rashan Gary":0.93,"Foyesade Oluokun":1.12,"Patrick Queen":1.19,"Vita Vea":0.82,"Leonard Williams":0.92,"Xavier McKinney":1.39,"Jonathan Greenard":0.69,"Nik Bonitto":1.15,"Pat Freiermuth":1.09,"Evan Engram":0.69,"Jordan Mailata":0.85,"Keenan Allen":0.94,"Derek Stingley Jr.":0.95,"Dallas Goedert":0.92,"Rhamondre Stevenson":1.1,"Romeo Doubs":0.64,"Jessie Bates III":1.22,"Jaelan Phillips":0.8,"Christian Darrisaw":0.93,"Alex Highsmith":0.99,"Nick Bolton":1.23,"Wan'Dale Robinson":0.89}},{"asOf":"2026-12-08","week":13,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.73,"Trey Benson":1.0,"Michael Penix Jr.":0.81,"Jalon Walker":1.0,"Zay Flowers":1.33,"Nate Wiggins":0.75,"Dalton Kincaid":1.01,"Keon Coleman":0.75,"Bryce Young":1.12,"Tetairoa McMillan":1.39,"Caleb Williams":1.02,"Rome Odunze":1.27,"Chase Brown":1.08,"Mason Graham":1.09,"Quinshon Judkins":1.01,"James Pearce Jr.":0.67,"Troy Franklin":0.54,"Jonah Elliss":0.51,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.51,"Jayden Reed":0.5,"Edgerrin Cooper":0.52,"Kamari Lassiter":1.35,"Calen Bullock":1.17,"Adonai Mitchell":0.71,"Laiatu Latu":1.02,"Brian Thomas Jr.":0.69,"Travis Hunter":0.56,"Xavier Worthy":0.87,"Rashee Rice":1.0,"Ashton Jeanty":1.22,"Jack Bech":0.56,"Ladd McConkey":0.84,"Omarion Hampton":1.0,"Jared Verse":0.74,"Blake Corum":1.27,"Chop Robinson":0.83,"Jaylen Wright":0.54,"J.J. McCarthy":0.79,"Jordan Addison":0.65,"Drake Maye":0.92,"Spencer Rattler":0.67,"Kool-Aid McKinstry":1.0,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.53,"Braelon Allen":0.98,"Cooper DeJean":1.17,"Quinyon Mitchell":1.04,"Payton Wilson":1.18,"Kaleb Johnson":0.57,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.38,"AJ Barner":0.9,"Bucky Irving":1.53,"Emeka Egbuka":0.99,"Cam Ward":1.14,"Tyjae Spears":0.51,"Jer'Zhan Newton":0.62,"Ben Sinnott":0.52,"Michael Wilson":0.89,"Kyle Pitts":0.91,"Isaiah Likely":1.45,"Ray Davis":0.51,"Xavier Legette":0.5,"Gervon Dexter":1.03,"Andrei Iosivas":0.5,"Shedeur Sanders":0.66,"Luke Schoonmaker":0.51,"Marvin Mims Jr.":0.56,"Sam LaPorta":1.11,"Luke Musgrave":1.0,"Tank Dell":0.79,"Anthony Richardson":0.65,"Tank Bigsby":0.5,"Leo Chenal":0.5,"Michael Mayer":0.97,"Joe Alt":0.91,"Kyren Williams":1.17,"Jaylen Waddle":1.0,"Jalen Nailor":0.54,"TreVeyon Henderson":0.5,"Abdul Carter":0.7,"Breece Hall":0.77,"Jalen Carter":1.4,"Brock Purdy":1.26,"Kenneth Walker III":1.27,"Rachaad White":0.69,"Will Levis":1.0,"Brian Robinson Jr.":0.51,"Colston Loveland":0.99,"Luther Burden III":1.28,"Tyler Warren":0.93,"Matthew Golden":1.53,"Mason Taylor":0.78,"Mykel Williams":0.74,"Tyler Shough":0.96,"Dillon Gabriel":1.0,"Jalen Milroe":0.67,"Cam Skattebo":0.98,"RJ Harvey":0.64,"Jayden Higgins":1.0,"Tre Harris":0.85,"Harold Fannin Jr.":1.31,"Carson Schwesinger":1.34,"Malaki Starks":1.23,"Jahdae Barron":0.81,"Will Johnson":0.5,"Walter Nolen":0.97,"Shemar Stewart":0.5,"Nick Emmanwori":1.02,"Luke McCaffrey":0.55,"Mike Sainristil":0.54,"Dallas Turner":0.81,"Theo Johnson":0.51,"Cole Bishop":1.18,"Tyler Nubin":0.7,"Jalen McMillan":0.67,"Brenton Strange":0.96,"Jack Campbell":0.61,"Josh Downs":1.04,"Christian Watson":1.61,"Brian Branch":1.1,"Jaylen Warren":1.12,"Zach Charbonnet":0.75,"Dontayvion Wicks":0.54,"Fernando Mendoza":0.66,"David Bailey":1.13,"Jeremiyah Love":0.5,"Carnell Tate":1.17,"Arvell Reese":1.21,"Mansoor Delane":0.93,"Sonny Styles":1.14,"Jordyn Tyson":0.69,"Caleb Downs":1.36,"Ty Simpson":1.0,"Rueben Bain Jr.":0.68,"Kenyon Sadiq":0.75,"Makai Lemon":0.98,"Peter Woods":0.52,"Keldric Faulk":0.6,"Jadarian Price":0.65,"Kyler Murray":0.55,"Trey McBride":1.47,"Bijan Robinson":1.48,"Drake London":1.36,"Lamar Jackson":0.51,"Derrick Henry":1.26,"Josh Allen":1.22,"James Cook":1.46,"Derrick Brown":1.2,"Chuba Hubbard":1.66,"DJ Moore":1.04,"Montez Sweat":0.87,"Joe Burrow":1.39,"Ja'Marr Chase":1.6,"Myles Garrett":0.84,"Denzel Ward":1.28,"Dak Prescott":1.34,"CeeDee Lamb":1.53,"Bo Nix":0.99,"Patrick Surtain II":0.81,"Jahmyr Gibbs":1.53,"Amon-Ra St. Brown":1.64,"Jordan Love":1.21,"Micah Parsons":0.67,"C.J. Stroud":1.27,"Nico Collins":1.35,"Jonathan Taylor":1.27,"DeForest Buckner":1.31,"Trevor Lawrence":1.17,"Josh Hines-Allen":1.31,"Patrick Mahomes":1.22,"Travis Kelce":1.28,"Maxx Crosby":1.4,"Brock Bowers":1.24,"Justin Herbert":0.88,"Derwin James":0.51,"Matthew Stafford":1.0,"Puka Nacua":1.1,"Jameson Williams":1.31,"De'Von Achane":0.5,"Justin Jefferson":1.29,"Aaron Jones":1.07,"Stefon Diggs":1.21,"Christian Gonzalez":1.06,"Alvin Kamara":0.87,"Chris Olave":1.4,"Malik Nabers":1.32,"Dexter Lawrence":1.13,"Garrett Wilson":1.14,"Sauce Gardner":0.73,"Jalen Hurts":0.52,"Saquon Barkley":0.9,"T.J. Watt":0.88,"DK Metcalf":1.05,"Christian McCaffrey":1.54,"Nick Bosa":0.56,"Jaxon Smith-Njigba":1.66,"Devon Witherspoon":1.27,"Baker Mayfield":0.74,"Mike Evans":1.09,"Jeffery Simmons":1.55,"Calvin Ridley":0.64,"Jayden Daniels":1.0,"Terry McLaurin":0.53,"Budda Baker":1.35,"A.J. Terrell":0.84,"Roquan Smith":1.13,"Khalil Shakir":1.13,"Jaycee Horn":0.5,"Tremaine Edmunds":0.6,"Trey Hendrickson":0.66,"Jerry Jeudy":0.87,"Trevon Diggs":0.51,"Courtland Sutton":0.79,"Aidan Hutchinson":0.93,"Josh Jacobs":0.68,"Will Anderson Jr.":1.52,"Michael Pittman Jr.":0.5,"Travon Walker":1.09,"Chris Jones":1.05,"Jakobi Meyers":1.1,"Rashawn Slater":0.91,"Davante Adams":0.68,"Zach Sieler":0.75,"Harrison Smith":0.81,"Hunter Henry":1.0,"Demario Davis":0.99,"Brian Burns":0.5,"Quinnen Williams":1.88,"A.J. Brown":0.5,"Cameron Heyward":1.31,"George Kittle":1.45,"Sam Darnold":0.73,"Antoine Winfield Jr.":0.73,"Tony Pollard":1.28,"Zaire Franklin":0.55,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.15,"Kirk Cousins":1.08,"Geno Smith":0.97,"Jameis Winston":0.66,"Daniel Jones":0.5,"Justin Fields":0.67,"Cooper Kupp":0.94,"Brandon Aiyuk":0.75,"George Pickens":1.4,"Chris Godwin":0.75,"Tee Higgins":1.34,"DeVonta Smith":0.96,"Deebo Samuel":0.97,"Jauan Jennings":0.7,"Mark Andrews":0.85,"T.J. Hockenson":1.14,"Jake Ferguson":0.59,"David Njoku":0.5,"David Montgomery":0.64,"Javonte Williams":1.42,"James Conner":1.0,"Isiah Pacheco":0.67,"Travis Etienne Jr.":0.66,"D'Andre Swift":1.33,"Penei Sewell":1.05,"Lane Johnson":0.7,"Tristan Wirfs":1.08,"Trent Williams":1.27,"Tyler Smith":1.25,"Danielle Hunter":0.79,"Fred Warner":1.19,"Kyle Hamilton":1.42,"Minkah Fitzpatrick":1.27,"Jalen Ramsey":1.25,"Marlon Humphrey":1.02,"Trent McDuffie":0.95,"Kayvon Thibodeaux":1.11,"Rashan Gary":0.96,"Foyesade Oluokun":1.1,"Patrick Queen":1.12,"Vita Vea":0.82,"Leonard Williams":0.88,"Xavier McKinney":1.42,"Jonathan Greenard":0.71,"Nik Bonitto":1.18,"Pat Freiermuth":1.1,"Evan Engram":0.71,"Jordan Mailata":0.91,"Keenan Allen":0.97,"Derek Stingley Jr.":0.95,"Dallas Goedert":0.87,"Rhamondre Stevenson":1.18,"Romeo Doubs":0.62,"Jessie Bates III":1.24,"Jaelan Phillips":0.86,"Christian Darrisaw":0.98,"Alex Highsmith":0.98,"Nick Bolton":1.24,"Wan'Dale Robinson":0.76}},{"asOf":"2026-12-15","week":14,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.8,"Trey Benson":1.0,"Michael Penix Jr.":0.75,"Jalon Walker":1.0,"Zay Flowers":1.4,"Nate Wiggins":0.73,"Dalton Kincaid":1.02,"Keon Coleman":0.7,"Bryce Young":1.15,"Tetairoa McMillan":1.44,"Caleb Williams":1.06,"Rome Odunze":1.31,"Chase Brown":1.1,"Mason Graham":1.11,"Quinshon Judkins":1.0,"James Pearce Jr.":0.63,"Troy Franklin":0.52,"Jonah Elliss":0.5,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.51,"Jayden Reed":0.5,"Edgerrin Cooper":0.51,"Kamari Lassiter":1.34,"Calen Bullock":1.13,"Adonai Mitchell":0.76,"Laiatu Latu":1.05,"Brian Thomas Jr.":0.65,"Travis Hunter":0.53,"Xavier Worthy":0.85,"Rashee Rice":0.97,"Ashton Jeanty":1.28,"Jack Bech":0.57,"Ladd McConkey":0.9,"Omarion Hampton":1.03,"Jared Verse":0.76,"Blake Corum":1.31,"Chop Robinson":0.85,"Jaylen Wright":0.52,"J.J. McCarthy":0.8,"Jordan Addison":0.67,"Drake Maye":0.81,"Spencer Rattler":0.65,"Kool-Aid McKinstry":1.03,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.51,"Braelon Allen":1.0,"Cooper DeJean":1.22,"Quinyon Mitchell":1.04,"Payton Wilson":1.15,"Kaleb Johnson":0.53,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.42,"AJ Barner":0.92,"Bucky Irving":1.54,"Emeka Egbuka":1.02,"Cam Ward":1.18,"Tyjae Spears":0.51,"Jer'Zhan Newton":0.68,"Ben Sinnott":0.51,"Michael Wilson":0.83,"Kyle Pitts":0.93,"Isaiah Likely":1.47,"Ray Davis":0.5,"Xavier Legette":0.5,"Gervon Dexter":1.06,"Andrei Iosivas":0.5,"Shedeur Sanders":0.66,"Luke Schoonmaker":0.51,"Marvin Mims Jr.":0.55,"Sam LaPorta":1.14,"Luke Musgrave":1.0,"Tank Dell":0.77,"Anthony Richardson":0.64,"Tank Bigsby":0.5,"Leo Chenal":0.5,"Michael Mayer":1.0,"Joe Alt":0.93,"Kyren Williams":1.14,"Jaylen Waddle":1.02,"Jalen Nailor":0.52,"TreVeyon Henderson":0.5,"Abdul Carter":0.69,"Breece Hall":0.79,"Jalen Carter":1.5,"Brock Purdy":1.24,"Kenneth Walker III":1.26,"Rachaad White":0.66,"Will Levis":1.0,"Brian Robinson Jr.":0.51,"Colston Loveland":0.91,"Luther Burden III":1.25,"Tyler Warren":0.95,"Matthew Golden":1.56,"Mason Taylor":0.83,"Mykel Williams":0.74,"Tyler Shough":0.89,"Dillon Gabriel":1.0,"Jalen Milroe":0.65,"Cam Skattebo":0.92,"RJ Harvey":0.68,"Jayden Higgins":1.0,"Tre Harris":0.8,"Harold Fannin Jr.":1.34,"Carson Schwesinger":1.26,"Malaki Starks":1.22,"Jahdae Barron":0.71,"Will Johnson":0.5,"Walter Nolen":1.0,"Shemar Stewart":0.5,"Nick Emmanwori":1.01,"Luke McCaffrey":0.53,"Mike Sainristil":0.52,"Dallas Turner":0.75,"Theo Johnson":0.5,"Cole Bishop":1.17,"Tyler Nubin":0.69,"Jalen McMillan":0.65,"Brenton Strange":0.91,"Jack Campbell":0.57,"Josh Downs":1.01,"Christian Watson":1.58,"Brian Branch":1.14,"Jaylen Warren":1.12,"Zach Charbonnet":0.89,"Dontayvion Wicks":0.52,"Fernando Mendoza":0.71,"David Bailey":1.11,"Jeremiyah Love":0.5,"Carnell Tate":1.35,"Arvell Reese":1.19,"Mansoor Delane":0.87,"Sonny Styles":1.16,"Jordyn Tyson":0.7,"Caleb Downs":1.33,"Ty Simpson":1.0,"Rueben Bain Jr.":0.66,"Kenyon Sadiq":0.74,"Makai Lemon":0.95,"Peter Woods":0.51,"Keldric Faulk":0.62,"Jadarian Price":0.61,"Kyler Murray":0.52,"Trey McBride":1.51,"Bijan Robinson":1.51,"Drake London":1.46,"Lamar Jackson":0.51,"Derrick Henry":1.3,"Josh Allen":1.25,"James Cook":1.51,"Derrick Brown":1.22,"Chuba Hubbard":1.71,"DJ Moore":1.07,"Montez Sweat":0.89,"Joe Burrow":1.32,"Ja'Marr Chase":1.55,"Myles Garrett":0.82,"Denzel Ward":1.27,"Dak Prescott":1.34,"CeeDee Lamb":1.57,"Bo Nix":0.99,"Patrick Surtain II":0.76,"Jahmyr Gibbs":1.63,"Amon-Ra St. Brown":1.63,"Jordan Love":1.21,"Micah Parsons":0.74,"C.J. Stroud":1.23,"Nico Collins":1.31,"Jonathan Taylor":1.35,"DeForest Buckner":1.35,"Trevor Lawrence":1.11,"Josh Hines-Allen":1.35,"Patrick Mahomes":1.17,"Travis Kelce":1.32,"Maxx Crosby":1.34,"Brock Bowers":1.17,"Justin Herbert":0.9,"Derwin James":0.5,"Matthew Stafford":0.96,"Puka Nacua":0.96,"Jameson Williams":1.35,"De'Von Achane":0.5,"Justin Jefferson":1.33,"Aaron Jones":1.1,"Stefon Diggs":1.16,"Christian Gonzalez":1.09,"Alvin Kamara":0.8,"Chris Olave":1.44,"Malik Nabers":1.3,"Dexter Lawrence":1.15,"Garrett Wilson":1.16,"Sauce Gardner":0.69,"Jalen Hurts":0.51,"Saquon Barkley":0.93,"T.J. Watt":0.89,"DK Metcalf":1.06,"Christian McCaffrey":1.56,"Nick Bosa":0.62,"Jaxon Smith-Njigba":1.71,"Devon Witherspoon":1.25,"Baker Mayfield":0.87,"Mike Evans":1.11,"Jeffery Simmons":1.62,"Calvin Ridley":0.62,"Jayden Daniels":0.97,"Terry McLaurin":0.51,"Budda Baker":1.31,"A.J. Terrell":0.91,"Roquan Smith":1.1,"Khalil Shakir":1.21,"Jaycee Horn":0.5,"Tremaine Edmunds":0.56,"Trey Hendrickson":0.66,"Jerry Jeudy":0.9,"Trevon Diggs":0.51,"Courtland Sutton":0.69,"Aidan Hutchinson":0.84,"Josh Jacobs":0.73,"Will Anderson Jr.":1.44,"Michael Pittman Jr.":0.5,"Travon Walker":1.12,"Chris Jones":1.09,"Jakobi Meyers":1.18,"Rashawn Slater":0.93,"Davante Adams":0.64,"Zach Sieler":0.68,"Harrison Smith":0.78,"Hunter Henry":1.03,"Demario Davis":0.97,"Brian Burns":0.5,"Quinnen Williams":1.91,"A.J. Brown":0.5,"Cameron Heyward":1.35,"George Kittle":1.5,"Sam Darnold":0.75,"Antoine Winfield Jr.":0.63,"Tony Pollard":1.32,"Zaire Franklin":0.59,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.18,"Kirk Cousins":1.05,"Geno Smith":0.98,"Jameis Winston":0.63,"Daniel Jones":0.5,"Justin Fields":0.65,"Cooper Kupp":0.95,"Brandon Aiyuk":0.75,"George Pickens":1.47,"Chris Godwin":0.72,"Tee Higgins":1.26,"DeVonta Smith":0.99,"Deebo Samuel":1.0,"Jauan Jennings":0.7,"Mark Andrews":0.86,"T.J. Hockenson":1.17,"Jake Ferguson":0.56,"David Njoku":0.53,"David Montgomery":0.66,"Javonte Williams":1.46,"James Conner":1.0,"Isiah Pacheco":0.65,"Travis Etienne Jr.":0.78,"D'Andre Swift":1.29,"Penei Sewell":1.05,"Lane Johnson":0.7,"Tristan Wirfs":1.07,"Trent Williams":1.25,"Tyler Smith":1.25,"Danielle Hunter":0.82,"Fred Warner":1.18,"Kyle Hamilton":1.44,"Minkah Fitzpatrick":1.23,"Jalen Ramsey":1.23,"Marlon Humphrey":0.99,"Trent McDuffie":0.94,"Kayvon Thibodeaux":1.12,"Rashan Gary":0.97,"Foyesade Oluokun":1.09,"Patrick Queen":1.09,"Vita Vea":0.81,"Leonard Williams":0.91,"Xavier McKinney":1.41,"Jonathan Greenard":0.73,"Nik Bonitto":1.21,"Pat Freiermuth":1.11,"Evan Engram":0.73,"Jordan Mailata":0.92,"Keenan Allen":1.0,"Derek Stingley Jr.":0.96,"Dallas Goedert":0.8,"Rhamondre Stevenson":1.21,"Romeo Doubs":0.64,"Jessie Bates III":1.24,"Jaelan Phillips":0.95,"Christian Darrisaw":0.99,"Alex Highsmith":1.01,"Nick Bolton":1.24,"Wan'Dale Robinson":0.67}},{"asOf":"2026-12-22","week":15,"model":"2.60.00","players":{"Marvin Harrison Jr.":0.93,"Trey Benson":1.0,"Michael Penix Jr.":0.67,"Jalon Walker":1.0,"Zay Flowers":1.44,"Nate Wiggins":0.68,"Dalton Kincaid":1.01,"Keon Coleman":0.73,"Bryce Young":1.23,"Tetairoa McMillan":1.57,"Caleb Williams":1.13,"Rome Odunze":1.35,"Chase Brown":1.12,"Mason Graham":1.13,"Quinshon Judkins":0.93,"James Pearce Jr.":0.56,"Troy Franklin":0.56,"Jonah Elliss":0.5,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.5,"Jayden Reed":0.5,"Edgerrin Cooper":0.5,"Kamari Lassiter":1.32,"Calen Bullock":1.15,"Adonai Mitchell":0.85,"Laiatu Latu":1.14,"Brian Thomas Jr.":0.58,"Travis Hunter":0.52,"Xavier Worthy":0.79,"Rashee Rice":0.93,"Ashton Jeanty":1.32,"Jack Bech":0.59,"Ladd McConkey":0.93,"Omarion Hampton":1.06,"Jared Verse":0.81,"Blake Corum":1.35,"Chop Robinson":0.88,"Jaylen Wright":0.53,"J.J. McCarthy":0.81,"Jordan Addison":0.72,"Drake Maye":0.74,"Spencer Rattler":0.69,"Kool-Aid McKinstry":1.05,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.53,"Braelon Allen":1.03,"Cooper DeJean":1.24,"Quinyon Mitchell":1.07,"Payton Wilson":1.16,"Kaleb Johnson":0.52,"Ricky Pearsall":1.0,"Isaac Guerendo":1.0,"Byron Murphy II":1.48,"AJ Barner":0.95,"Bucky Irving":1.47,"Emeka Egbuka":1.06,"Cam Ward":1.2,"Tyjae Spears":0.5,"Jer'Zhan Newton":0.72,"Ben Sinnott":0.5,"Michael Wilson":0.79,"Kyle Pitts":0.96,"Isaiah Likely":1.43,"Ray Davis":0.5,"Xavier Legette":0.5,"Gervon Dexter":1.03,"Andrei Iosivas":0.5,"Shedeur Sanders":0.68,"Luke Schoonmaker":0.5,"Marvin Mims Jr.":0.52,"Sam LaPorta":1.11,"Luke Musgrave":1.0,"Tank Dell":0.82,"Anthony Richardson":0.7,"Tank Bigsby":0.5,"Leo Chenal":0.5,"Michael Mayer":0.99,"Joe Alt":0.93,"Kyren Williams":1.15,"Jaylen Waddle":1.05,"Jalen Nailor":0.51,"TreVeyon Henderson":0.5,"Abdul Carter":0.71,"Breece Hall":0.81,"Jalen Carter":1.55,"Brock Purdy":1.25,"Kenneth Walker III":1.3,"Rachaad White":0.66,"Will Levis":1.0,"Brian Robinson Jr.":0.52,"Colston Loveland":0.78,"Luther Burden III":1.3,"Tyler Warren":0.98,"Matthew Golden":1.57,"Mason Taylor":0.89,"Mykel Williams":0.74,"Tyler Shough":0.82,"Dillon Gabriel":1.0,"Jalen Milroe":0.63,"Cam Skattebo":0.95,"RJ Harvey":0.76,"Jayden Higgins":1.0,"Tre Harris":0.76,"Harold Fannin Jr.":1.35,"Carson Schwesinger":1.16,"Malaki Starks":1.23,"Jahdae Barron":0.64,"Will Johnson":0.5,"Walter Nolen":1.01,"Shemar Stewart":0.5,"Nick Emmanwori":1.01,"Luke McCaffrey":0.51,"Mike Sainristil":0.51,"Dallas Turner":0.74,"Theo Johnson":0.5,"Cole Bishop":1.16,"Tyler Nubin":0.69,"Jalen McMillan":0.61,"Brenton Strange":0.86,"Jack Campbell":0.53,"Josh Downs":0.97,"Christian Watson":1.62,"Brian Branch":1.17,"Jaylen Warren":1.1,"Zach Charbonnet":0.97,"Dontayvion Wicks":0.51,"Fernando Mendoza":0.8,"David Bailey":1.08,"Jeremiyah Love":0.5,"Carnell Tate":1.39,"Arvell Reese":1.2,"Mansoor Delane":0.87,"Sonny Styles":1.25,"Jordyn Tyson":0.75,"Caleb Downs":1.31,"Ty Simpson":1.0,"Rueben Bain Jr.":0.66,"Kenyon Sadiq":0.76,"Makai Lemon":0.99,"Peter Woods":0.51,"Keldric Faulk":0.64,"Jadarian Price":0.56,"Kyler Murray":0.51,"Trey McBride":1.51,"Bijan Robinson":1.49,"Drake London":1.47,"Lamar Jackson":0.5,"Derrick Henry":1.3,"Josh Allen":1.31,"James Cook":1.53,"Derrick Brown":1.19,"Chuba Hubbard":1.8,"DJ Moore":1.14,"Montez Sweat":0.92,"Joe Burrow":1.29,"Ja'Marr Chase":1.6,"Myles Garrett":0.84,"Denzel Ward":1.23,"Dak Prescott":1.36,"CeeDee Lamb":1.62,"Bo Nix":1.02,"Patrick Surtain II":0.75,"Jahmyr Gibbs":1.68,"Amon-Ra St. Brown":1.62,"Jordan Love":1.25,"Micah Parsons":0.75,"C.J. Stroud":1.2,"Nico Collins":1.28,"Jonathan Taylor":1.39,"DeForest Buckner":1.37,"Trevor Lawrence":1.05,"Josh Hines-Allen":1.45,"Patrick Mahomes":1.11,"Travis Kelce":1.33,"Maxx Crosby":1.3,"Brock Bowers":1.18,"Justin Herbert":0.95,"Derwin James":0.5,"Matthew Stafford":0.94,"Puka Nacua":0.88,"Jameson Williams":1.4,"De'Von Achane":0.5,"Justin Jefferson":1.37,"Aaron Jones":1.11,"Stefon Diggs":1.17,"Christian Gonzalez":1.05,"Alvin Kamara":0.73,"Chris Olave":1.51,"Malik Nabers":1.34,"Dexter Lawrence":1.14,"Garrett Wilson":1.2,"Sauce Gardner":0.62,"Jalen Hurts":0.5,"Saquon Barkley":0.95,"T.J. Watt":0.91,"DK Metcalf":1.12,"Christian McCaffrey":1.6,"Nick Bosa":0.74,"Jaxon Smith-Njigba":1.76,"Devon Witherspoon":1.23,"Baker Mayfield":0.9,"Mike Evans":1.11,"Jeffery Simmons":1.57,"Calvin Ridley":0.56,"Jayden Daniels":0.94,"Terry McLaurin":0.51,"Budda Baker":1.31,"A.J. Terrell":0.91,"Roquan Smith":1.09,"Khalil Shakir":1.33,"Jaycee Horn":0.5,"Tremaine Edmunds":0.53,"Trey Hendrickson":0.63,"Jerry Jeudy":0.9,"Trevon Diggs":0.5,"Courtland Sutton":0.66,"Aidan Hutchinson":0.76,"Josh Jacobs":0.81,"Will Anderson Jr.":1.33,"Michael Pittman Jr.":0.5,"Travon Walker":1.16,"Chris Jones":1.12,"Jakobi Meyers":1.2,"Rashawn Slater":0.93,"Davante Adams":0.62,"Zach Sieler":0.63,"Harrison Smith":0.76,"Hunter Henry":1.06,"Demario Davis":0.98,"Brian Burns":0.5,"Quinnen Williams":1.85,"A.J. Brown":0.5,"Cameron Heyward":1.34,"George Kittle":1.48,"Sam Darnold":0.81,"Antoine Winfield Jr.":0.56,"Tony Pollard":1.36,"Zaire Franklin":0.66,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.17,"Kirk Cousins":1.06,"Geno Smith":1.01,"Jameis Winston":0.59,"Daniel Jones":0.5,"Justin Fields":0.63,"Cooper Kupp":0.98,"Brandon Aiyuk":0.75,"George Pickens":1.44,"Chris Godwin":0.7,"Tee Higgins":1.28,"DeVonta Smith":1.02,"Deebo Samuel":1.03,"Jauan Jennings":0.7,"Mark Andrews":0.8,"T.J. Hockenson":1.21,"Jake Ferguson":0.53,"David Njoku":0.58,"David Montgomery":0.65,"Javonte Williams":1.47,"James Conner":1.0,"Isiah Pacheco":0.63,"Travis Etienne Jr.":0.89,"D'Andre Swift":1.28,"Penei Sewell":1.03,"Lane Johnson":0.7,"Tristan Wirfs":1.05,"Trent Williams":1.23,"Tyler Smith":1.21,"Danielle Hunter":0.88,"Fred Warner":1.14,"Kyle Hamilton":1.42,"Minkah Fitzpatrick":1.27,"Jalen Ramsey":1.22,"Marlon Humphrey":1.0,"Trent McDuffie":0.97,"Kayvon Thibodeaux":1.14,"Rashan Gary":0.97,"Foyesade Oluokun":1.07,"Patrick Queen":1.08,"Vita Vea":0.83,"Leonard Williams":0.97,"Xavier McKinney":1.37,"Jonathan Greenard":0.71,"Nik Bonitto":1.22,"Pat Freiermuth":1.1,"Evan Engram":0.73,"Jordan Mailata":0.92,"Keenan Allen":1.01,"Derek Stingley Jr.":0.99,"Dallas Goedert":0.71,"Rhamondre Stevenson":1.25,"Romeo Doubs":0.66,"Jessie Bates III":1.22,"Jaelan Phillips":0.98,"Christian Darrisaw":0.98,"Alex Highsmith":1.01,"Nick Bolton":1.26,"Wan'Dale Robinson":0.63}},{"asOf":"2026-12-29","week":16,"model":"2.60.00","players":{"Marvin Harrison Jr.":1.03,"Trey Benson":1.0,"Michael Penix Jr.":0.51,"Jalon Walker":1.0,"Zay Flowers":1.46,"Nate Wiggins":0.6,"Dalton Kincaid":1.04,"Keon Coleman":0.75,"Bryce Young":1.26,"Tetairoa McMillan":1.68,"Caleb Williams":1.14,"Rome Odunze":1.39,"Chase Brown":1.12,"Mason Graham":1.16,"Quinshon Judkins":0.88,"James Pearce Jr.":0.55,"Troy Franklin":0.62,"Jonah Elliss":0.5,"Terrion Arnold":1.0,"Ennis Rakestraw Jr.":0.5,"Jayden Reed":0.5,"Edgerrin Cooper":0.5,"Kamari Lassiter":1.32,"Calen Bullock":1.13,"Adonai Mitchell":0.88,"Laiatu Latu":1.17,"Brian Thomas Jr.":0.57,"Travis Hunter":0.51,"Xavier Worthy":0.75,"Rashee Rice":0.96,"Ashton Jeanty":1.38,"Jack Bech":0.57,"Ladd McConkey":0.96,"Omarion Hampton":1.06,"Jared Verse":0.84,"Blake Corum":1.36,"Chop Robinson":0.87,"Jaylen Wright":0.54,"J.J. McCarthy":0.81,"Jordan Addison":0.74,"Drake Maye":0.69,"Spencer Rattler":0.8,"Kool-Aid McKinstry":1.08,"Jaxson Dart":0.5,"Tyrone Tracy Jr.":0.57,"Braelon Allen":1.1,"Cooper DeJean":1.28,"Quinyon Mitchell":1.06,"Payton Wilson":1.18,"Kaleb Johnson":0.51,"Ricky Pearsall":1.0,"Isaac Guerendo":0.92,"Byron Murphy II":1.46,"AJ Barner":1.02,"Bucky Irving":1.24,"Emeka Egbuka":1.09,"Cam Ward":1.18,"Tyjae Spears":0.5,"Jer'Zhan Newton":0.7,"Ben Sinnott":0.5,"Michael Wilson":0.76,"Kyle Pitts":0.99,"Isaiah Likely":1.47,"Ray Davis":0.5,"Xavier Legette":0.5,"Gervon Dexter":1.0,"Andrei Iosivas":0.5,"Shedeur Sanders":0.75,"Luke Schoonmaker":0.5,"Marvin Mims Jr.":0.51,"Sam LaPorta":1.06,"Luke Musgrave":1.0,"Tank Dell":0.8,"Anthony Richardson":0.8,"Tank Bigsby":0.5,"Leo Chenal":0.5,"Michael Mayer":0.98,"Joe Alt":0.99,"Kyren Williams":1.14,"Jaylen Waddle":1.08,"Jalen Nailor":0.5,"TreVeyon Henderson":0.5,"Abdul Carter":0.76,"Breece Hall":0.83,"Jalen Carter":1.58,"Brock Purdy":1.26,"Kenneth Walker III":1.34,"Rachaad White":0.66,"Will Levis":1.0,"Brian Robinson Jr.":0.54,"Colston Loveland":0.75,"Luther Burden III":1.32,"Tyler Warren":1.05,"Matthew Golden":1.63,"Mason Taylor":0.92,"Mykel Williams":0.7,"Tyler Shough":0.74,"Dillon Gabriel":1.0,"Jalen Milroe":0.61,"Cam Skattebo":0.96,"RJ Harvey":0.9,"Jayden Higgins":1.0,"Tre Harris":0.67,"Harold Fannin Jr.":1.37,"Carson Schwesinger":1.02,"Malaki Starks":1.23,"Jahdae Barron":0.58,"Will Johnson":0.5,"Walter Nolen":0.98,"Shemar Stewart":0.5,"Nick Emmanwori":1.03,"Luke McCaffrey":0.51,"Mike Sainristil":0.5,"Dallas Turner":0.75,"Theo Johnson":0.5,"Cole Bishop":1.15,"Tyler Nubin":0.69,"Jalen McMillan":0.59,"Brenton Strange":0.84,"Jack Campbell":0.52,"Josh Downs":0.96,"Christian Watson":1.63,"Brian Branch":1.2,"Jaylen Warren":1.09,"Zach Charbonnet":0.98,"Dontayvion Wicks":0.51,"Fernando Mendoza":0.82,"David Bailey":1.01,"Jeremiyah Love":0.52,"Carnell Tate":1.38,"Arvell Reese":1.23,"Mansoor Delane":0.88,"Sonny Styles":1.29,"Jordyn Tyson":0.83,"Caleb Downs":1.31,"Ty Simpson":1.0,"Rueben Bain Jr.":0.71,"Kenyon Sadiq":0.79,"Makai Lemon":0.98,"Peter Woods":0.5,"Keldric Faulk":0.66,"Jadarian Price":0.53,"Kyler Murray":0.51,"Trey McBride":1.48,"Bijan Robinson":1.41,"Drake London":1.42,"Lamar Jackson":0.5,"Derrick Henry":1.24,"Josh Allen":1.39,"James Cook":1.52,"Derrick Brown":1.13,"Chuba Hubbard":1.8,"DJ Moore":1.28,"Montez Sweat":0.95,"Joe Burrow":1.28,"Ja'Marr Chase":1.65,"Myles Garrett":0.89,"Denzel Ward":1.22,"Dak Prescott":1.34,"CeeDee Lamb":1.63,"Bo Nix":1.07,"Patrick Surtain II":0.77,"Jahmyr Gibbs":1.73,"Amon-Ra St. Brown":1.6,"Jordan Love":1.29,"Micah Parsons":0.77,"C.J. Stroud":1.16,"Nico Collins":1.22,"Jonathan Taylor":1.46,"DeForest Buckner":1.33,"Trevor Lawrence":1.01,"Josh Hines-Allen":1.51,"Patrick Mahomes":1.09,"Travis Kelce":1.35,"Maxx Crosby":1.26,"Brock Bowers":1.27,"Justin Herbert":1.03,"Derwin James":0.54,"Matthew Stafford":0.92,"Puka Nacua":0.97,"Jameson Williams":1.44,"De'Von Achane":0.5,"Justin Jefferson":1.41,"Aaron Jones":1.13,"Stefon Diggs":1.14,"Christian Gonzalez":1.02,"Alvin Kamara":0.75,"Chris Olave":1.56,"Malik Nabers":1.34,"Dexter Lawrence":1.17,"Garrett Wilson":1.28,"Sauce Gardner":0.67,"Jalen Hurts":0.5,"Saquon Barkley":0.96,"T.J. Watt":0.98,"DK Metcalf":1.14,"Christian McCaffrey":1.6,"Nick Bosa":0.76,"Jaxon Smith-Njigba":1.81,"Devon Witherspoon":1.25,"Baker Mayfield":0.93,"Mike Evans":1.09,"Jeffery Simmons":1.58,"Calvin Ridley":0.58,"Jayden Daniels":0.95,"Terry McLaurin":0.5,"Budda Baker":1.31,"A.J. Terrell":0.91,"Roquan Smith":1.11,"Khalil Shakir":1.47,"Jaycee Horn":0.5,"Tremaine Edmunds":0.52,"Trey Hendrickson":0.69,"Jerry Jeudy":0.83,"Trevon Diggs":0.5,"Courtland Sutton":0.65,"Aidan Hutchinson":0.71,"Josh Jacobs":0.84,"Will Anderson Jr.":1.32,"Michael Pittman Jr.":0.5,"Travon Walker":1.13,"Chris Jones":1.15,"Jakobi Meyers":1.24,"Rashawn Slater":0.99,"Davante Adams":0.61,"Zach Sieler":0.59,"Harrison Smith":0.77,"Hunter Henry":1.09,"Demario Davis":0.95,"Brian Burns":0.5,"Quinnen Williams":1.8,"A.J. Brown":0.5,"Cameron Heyward":1.29,"George Kittle":1.44,"Sam Darnold":0.83,"Antoine Winfield Jr.":0.53,"Tony Pollard":1.41,"Zaire Franklin":0.77,"Aaron Rodgers":0.7,"Tua Tagovailoa":0.7,"Jared Goff":1.16,"Kirk Cousins":1.08,"Geno Smith":1.0,"Jameis Winston":0.55,"Daniel Jones":0.5,"Justin Fields":0.61,"Cooper Kupp":0.97,"Brandon Aiyuk":0.75,"George Pickens":1.48,"Chris Godwin":0.7,"Tee Higgins":1.32,"DeVonta Smith":1.05,"Deebo Samuel":1.02,"Jauan Jennings":0.5,"Mark Andrews":0.8,"T.J. Hockenson":1.22,"Jake Ferguson":0.5,"David Njoku":0.63,"David Montgomery":0.61,"Javonte Williams":1.44,"James Conner":1.0,"Isiah Pacheco":0.59,"Travis Etienne Jr.":0.92,"D'Andre Swift":1.29,"Penei Sewell":1.05,"Lane Johnson":0.95,"Tristan Wirfs":0.95,"Trent Williams":1.26,"Tyler Smith":1.22,"Danielle Hunter":0.9,"Fred Warner":1.15,"Kyle Hamilton":1.4,"Minkah Fitzpatrick":1.26,"Jalen Ramsey":1.19,"Marlon Humphrey":1.01,"Trent McDuffie":1.01,"Kayvon Thibodeaux":1.15,"Rashan Gary":1.0,"Foyesade Oluokun":1.05,"Patrick Queen":1.11,"Vita Vea":0.69,"Leonard Williams":1.0,"Xavier McKinney":1.3,"Jonathan Greenard":0.66,"Nik Bonitto":1.19,"Pat Freiermuth":1.09,"Evan Engram":0.73,"Jordan Mailata":0.95,"Keenan Allen":1.04,"Derek Stingley Jr.":0.99,"Dallas Goedert":0.7,"Rhamondre Stevenson":1.23,"Romeo Doubs":0.7,"Jessie Bates III":1.18,"Jaelan Phillips":0.98,"Christian Darrisaw":1.01,"Alex Highsmith":1.04,"Nick Bolton":1.27,"Wan'Dale Robinson":0.51}}]};
// MARKET-HISTORY-END
let liveHistory: MarketHistory = HISTORY_BUNDLED;
const isMarketHistory = (v: unknown): v is MarketHistory => !!v && typeof v === "object" && Array.isArray((v as { snapshots?: unknown }).snapshots);
function setLiveHistory(h: MarketHistory): boolean {
  const snaps = h.snapshots.filter((s) => s && typeof s.asOf === "string" && s.players && typeof s.players === "object").map((s) => ({ asOf: s.asOf, week: Number(s.week) || 0, players: s.players }));
  if (snaps.length < liveHistory.snapshots.length) return false;
  liveHistory = { snapshots: snaps.sort((a, b) => a.asOf.localeCompare(b.asOf)) };
  return true;
}
interface TrendPoint { label: string; day: number; mult: number; value: number }
const isoDay = (iso: string): number => Math.floor(Date.parse(iso + "T00:00:00Z") / 86400000);
const dayLabel = (day: number): string => { const d = new Date(day * 86400000); return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); };
// Each historical market keeps its own distribution caches so viewing trends never changes current prices.
interface ValuationCache {
  technoDistribution: { id: string; value: number }[];
  technoRanks: Map<string, number>;
  technoMarket: MarketData | null;
  technoDay: number;
  holoSpreads: Map<string, number[]>;
  holoSpreadMarket: MarketData | null;
  holoSpreadDay: number;
}
interface TrendMarket { label: string; day: number; market: MarketData; cache: ValuationCache; current: boolean }
const emptyValuationCache = (): ValuationCache => ({ technoDistribution: [], technoRanks: new Map(), technoMarket: null, technoDay: -1, holoSpreads: new Map(), holoSpreadMarket: null, holoSpreadDay: -1 });
const captureValuationCache = (): ValuationCache => ({ technoDistribution, technoRanks, technoMarket, technoDay, holoSpreads, holoSpreadMarket, holoSpreadDay });
const restoreValuationCache = (c: ValuationCache): void => {
  technoDistribution = c.technoDistribution; technoRanks = c.technoRanks; technoMarket = c.technoMarket; technoDay = c.technoDay;
  holoSpreads = c.holoSpreads; holoSpreadMarket = c.holoSpreadMarket; holoSpreadDay = c.holoSpreadDay;
};
interface TrendState { market: MarketData; history: MarketHistory; day: number; weekly: TrendMarket[]; legends: Map<number, TrendMarket> }
let trendState: TrendState | null = null;
function trendMarkets(): TrendState {
  const day = marketDay();
  if (trendState && trendState.market === liveMarket && trendState.history === liveHistory && trendState.day === day) return trendState;
  const snaps = liveHistory.snapshots;
  const weekly: TrendMarket[] = snaps.map((snap) => {
    const players: Record<string, [number, number]> = {};
    for (const [name, raw] of Object.entries(snap.players)) {
      const m = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.max(0.5, Math.min(2, raw)) : 1;
      players[name] = [m, m];
    }
    return { label: fmtMarketDate(snap.asOf), day: isoDay(snap.asOf), market: { asOf: snap.asOf, week: snap.week, source: "", players }, cache: emptyValuationCache(), current: false };
  });
  const live: TrendMarket = { label: fmtMarketDate(liveMarket.asOf), day: isoDay(liveMarket.asOf), market: liveMarket, cache: emptyValuationCache(), current: true };
  const last = snaps[snaps.length - 1];
  if (last && liveMarket.asOf === last.asOf) weekly[weekly.length - 1] = live;
  else weekly.push(live);
  trendState = { market: liveMarket, history: liveHistory, day, weekly, legends: new Map() };
  return trendState;
}
function sellInTrendMarket(card: Card, point: TrendMarket): number {
  if (point.current) return sellVal(card);
  const savedMarket = liveMarket, savedDay = historicalMarketDay, savedCache = captureValuationCache();
  try {
    liveMarket = point.market;
    historicalMarketDay = point.day;
    restoreValuationCache(point.cache);
    return sellVal(card);
  } finally {
    point.cache = captureValuationCache();
    liveMarket = savedMarket;
    historicalMarketDay = savedDay;
    restoreValuationCache(savedCache);
  }
}
function legendTrendMarkets(card: Card): TrendMarket[] {
  const pl = playerOf(card.playerId), state = trendMarkets(), today = marketDay();
  const out: TrendMarket[] = [];
  let prev = -1;
  for (let d = LEGEND_EPOCH; d <= today; d++) {
    const m = legendWalk(pl.name, d).m;
    if (m !== prev || d === today) {
      let point = state.legends.get(d);
      if (!point) {
        if (d === today) point = { label: dayLabel(d), day: d, market: liveMarket, current: true, cache: emptyValuationCache() };
        else {
          let chosen: TrendMarket | undefined;
          for (const w of state.weekly) if (w.day <= d && (!chosen || w.day >= chosen.day)) chosen = w;
          if (!chosen) chosen = state.weekly[0];
          const iso = new Date(d * 86400000).toISOString().slice(0, 10);
          point = { label: dayLabel(d), day: d, current: false, market: { asOf: iso, week: chosen?.market.week ?? 0, source: "", players: chosen?.market.players ?? {} }, cache: emptyValuationCache() };
        }
        state.legends.set(d, point);
      }
      out.push(point);
    }
    prev = m;
  }
  return out;
}
const trendChange = (previous: number | undefined, value: number): number => previous !== undefined && previous > 0 ? Math.round((value / previous - 1) * 100) : 0;
// Trend of this card's actual selling value, using each recorded week's market.
function trendOf(card: Card): { points: TrendPoint[]; legend: boolean } {
  const pl = playerOf(card.playerId), legend = LEGEND_NAMES.has(pl.name);
  const markets = legend ? legendTrendMarkets(card) : trendMarkets().weekly;
  const points = markets.map((point) => {
    const m = legend ? legendWalk(pl.name, point.day).m : point.current ? marketMult(pl.name) : (point.market.players[pl.name]?.[0] ?? 1);
    return { label: point.label, day: point.day, mult: m, value: sellInTrendMarket(card, point) };
  });
  if (points.length) (points[points.length - 1] as TrendPoint).value = sellVal(card);
  return { points, legend };
}
// Card labels show the change between the last two chart points.
let cardChanges = new Map<string, number>();
let cardChangeState: TrendState | null = null;
let cardChangeBoost = false, cardChangeRebirth = -1;
function cardMarketChange(card: Card): number {
  const state = trendMarkets(), boost = liveBoosts.coinSells > 0;
  if (cardChangeState !== state || cardChangeBoost !== boost || cardChangeRebirth !== liveRebirth) {
    cardChanges = new Map(); cardChangeState = state; cardChangeBoost = boost; cardChangeRebirth = liveRebirth;
  }
  const key = [card.playerId, card.rarity, card.packId, card.via ?? "", card.dyn ?? "", card.pc ?? ""].join("|");
  const hit = cardChanges.get(key);
  if (hit !== undefined) return hit;
  const markets = LEGEND_NAMES.has(playerOf(card.playerId).name) ? legendTrendMarkets(card) : state.weekly;
  const previous = markets.length >= 2 ? markets[markets.length - 2] : undefined;
  const change = previous ? trendChange(sellInTrendMarket(card, previous), sellVal(card)) : 0;
  if (cardChanges.size >= 20000) cardChanges.clear();
  cardChanges.set(key, change);
  return change;
}
const cardMarketTag = (card: Card): string => { const ch = cardMarketChange(card); return ch > 0 ? "▲" + ch + "%" : ch < 0 ? "▼" + Math.abs(ch) + "%" : ""; };

type TrendPointer = {
  pointerId: number; pointerType: string; button: number; clientX: number;
  currentTarget: HTMLDivElement;
  preventDefault: () => void; stopPropagation: () => void;
};
function PriceTrend(p: { card: Card }): ReactNode {
  const [scrub, setScrub] = useState<number | null>(null);
  const activePointer = useRef<number | null>(null);
  const { points, legend } = trendOf(p.card);
  const cur = sellVal(p.card);
  const first = points[0], last = points[points.length - 1];
  const up = points.length >= 2 && last ? last.value >= (points[points.length - 2] as TrendPoint).value : marketChange(playerOf(p.card.playerId).name) >= 0;
  const color = up ? "#34d27b" : "#f05a5a";
  const chg = points.length >= 2 && last ? trendChange((points[points.length - 2] as TrendPoint).value, last.value) : 0;
  const W = 300, H = 120, padL = 8, padR = 8, padT = 10, padB = 20;
  const vals = points.map((x) => x.value);
  let lo = Math.min(...vals, cur), hi = Math.max(...vals, cur);
  if (hi === lo) { hi += 1; lo -= 1; }
  const span = hi - lo; lo -= span * 0.12; hi += span * 0.12;
  const x = (i: number): number => points.length <= 1 ? W / 2 : padL + (i * (W - padL - padR)) / (points.length - 1);
  const y = (v: number): number => padT + ((hi - v) * (H - padT - padB)) / (hi - lo);
  const path = points.map((pt, i) => (i === 0 ? "M" : "L") + x(i).toFixed(1) + " " + y(pt.value).toFixed(1)).join(" ");
  const area = points.length >= 2 ? path + " L" + x(points.length - 1).toFixed(1) + " " + (H - padB) + " L" + x(0).toFixed(1) + " " + (H - padB) + " Z" : "";
  const few = !legend && points.length < 3;
  const selected = scrub !== null && scrub < points.length ? points[scrub] : undefined;
  const previous = scrub !== null && scrub > 0 ? points[scrub - 1] : undefined;
  const selectedChg = selected && previous && previous.value > 0 ? Math.round((selected.value / previous.value - 1) * 100) : null;
  const shownValue = selected ? selected.value : cur;
  const shownChg = selected ? selectedChg : chg;
  const shownColor = selected && selectedChg !== null ? (selectedChg >= 0 ? "#34d27b" : "#f05a5a") : color;
  const scrubTo = (e: TrendPointer): void => {
    const svg = e.currentTarget.querySelector("svg");
    if (!svg || points.length === 0) return;
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const scale = Math.min(r.width / W, r.height / H);
    const px = (e.clientX - (r.left + (r.width - W * scale) / 2)) / scale;
    const index = points.length <= 1 ? 0 : Math.max(0, Math.min(points.length - 1, Math.round((px - padL) / ((W - padL - padR) / (points.length - 1)))));
    setScrub(index);
  };
  const endScrub = (e: TrendPointer): void => {
    if (activePointer.current !== null && activePointer.current !== e.pointerId) return;
    activePointer.current = null;
    setScrub(null);
  };
  return (
    <div data-gl-trend="1" style={{ marginTop: 12, padding: "10px 10px 8px", borderRadius: 12, background: "rgba(10,8,4,0.92)", border: "1px solid rgba(246,209,96,0.4)", color: "#eef7fb", fontSize: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <div style={{ fontWeight: 800, color: "#ffe27a", letterSpacing: 0.4, textTransform: "uppercase", fontSize: 11 }}>📈 Price trend</div>
        <div data-gl-trend-readout="1" style={{ fontWeight: 800 }}>{money(shownValue)}{selected && shownChg === null ? <span style={{ marginLeft: 6 }}>First price</span> : points.length >= 2 || selected ? <span style={{ color: shownColor, marginLeft: 6 }}>{(shownChg ?? 0) > 0 ? "▲" + shownChg + "%" : (shownChg ?? 0) < 0 ? "▼" + Math.abs(shownChg ?? 0) + "%" : "▬ 0%"}</span> : null}</div>
      </div>
      <div data-gl-trend-scrub="1"
        style={{ touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", cursor: "crosshair" }}
        onPointerDown={(e: TrendPointer) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          if (activePointer.current !== null) return;
          e.preventDefault(); e.stopPropagation();
          activePointer.current = e.pointerId;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
          scrubTo(e);
        }}
        onPointerMove={(e: TrendPointer) => {
          if (activePointer.current === e.pointerId) { e.preventDefault(); e.stopPropagation(); scrubTo(e); }
          else if (activePointer.current === null && e.pointerType === "mouse") scrubTo(e);
        }}
        onPointerUp={endScrub}
        onPointerCancel={endScrub}
        onLostPointerCapture={(e: TrendPointer) => { if (activePointer.current === e.pointerId) endScrub(e); }}
        onPointerLeave={() => { if (activePointer.current === null) setScrub(null); }}
        onTouchMove={(e: { stopPropagation: () => void }) => e.stopPropagation()}
        onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}>
      <svg viewBox={"0 0 " + W + " " + H} width="100%" height={H} role="img" aria-label={"Price trend for " + playerOf(p.card.playerId).name} style={{ display: "block", marginTop: 6 }}>
        <line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} stroke="rgba(246,209,96,0.25)" strokeWidth={1} />
        {area ? <path d={area} fill={color} opacity={0.14} /> : null}
        {points.length >= 2 ? <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" /> : null}
        {selected && scrub !== null ? <line data-gl-trend-crosshair="1" x1={x(scrub)} x2={x(scrub)} y1={padT} y2={H - padB} stroke="rgba(247,243,232,0.72)" strokeWidth={1} pointerEvents="none" /> : null}
        {points.map((pt, i) => <circle key={i} cx={x(i)} cy={y(pt.value)} r={scrub === i ? 5.2 : i === points.length - 1 ? 4.5 : 3} fill={scrub === i ? shownColor : i === points.length - 1 ? color : "#0a0804"} stroke={scrub === i ? "#f7f3e8" : color} strokeWidth={2} data-active={scrub === i ? "true" : undefined} />)}
        {points.length > 0 && first ? <text x={padL} y={H - 6} fill="rgba(238,247,251,0.7)" fontSize={10}>{first.label}</text> : null}
        {points.length > 1 && last ? <text x={W - padR} y={H - 6} fill="rgba(238,247,251,0.7)" fontSize={10} textAnchor="end">{last.label}</text> : null}
      </svg>
      </div>
      <div data-gl-trend-detail="1" style={{ fontSize: 10, opacity: selected ? 1 : 0.75, lineHeight: 1.35, marginTop: 2 }}>
        {selected ? <span>{selected.label} · {money(selected.value)} · {selectedChg === null ? "First price" : (selectedChg > 0 ? "+" : "") + selectedChg + "% vs previous point"}</span> : <>
          {legend ? "Legends move every few days. Points mark each change." : points.length + (points.length === 1 ? " recorded weekly update" : " recorded weekly updates") + (points.length >= 2 ? " · change vs previous point" : "")} {few ? " · The chart fills in as weekly updates happen." : ""} </>}
      </div>
    </div>
  );
}
// ---- 2.62.00: one-time refund of holdings from the removed player shares feature ----
// Same price as a full sell before removal: the player's base-card value (tier) x live market multiplier, rounded down per holding.
const MARKET_LIST: Player[] = PLAYERS.filter((p) => p.packId !== "legends" && !LEGEND_NAMES.has(p.name));
const MARKET_BY_NAME: Record<string, Player> = Object.fromEntries(MARKET_LIST.map((p) => [p.name, p]));
const HOLDING_BY_NAME: Record<string, Player> = { ...RETIRED_OL_BY_NAME, ...MARKET_BY_NAME };
const shareBaseOf = (p: Player): number => Math.max(1, valueOf(p, "base"));
const sharePriceOf = (p: Player): number => shareBaseOf(p) * marketMult(p.name);
const cashOutOf = (shares: number, price: number): number => Math.max(0, Math.floor(shares * price + 1e-7));
function portfolioRefund(pf: Portfolio): number {
  let total = 0;
  for (const [name, h] of Object.entries(pf)) {
    const pl = HOLDING_BY_NAME[name];
    total += pl ? cashOutOf(h.shares, sharePriceOf(pl)) : Math.floor(h.cost);
  }
  return total;
}
function migratedOverStale(a: Save, b: Save): boolean {
  return a.stockRefund !== undefined && b.stockRefund === undefined && Object.keys(b.portfolio ?? {}).length > 0;
}

// Top Movers: the biggest market risers and biggest drops since the last update (current players only), up to five.
function topMovers(limit = 5): { player: Player; pct: number; m: number }[] {
  const out: { player: Player; pct: number; m: number }[] = [];
  for (const [name, v] of Object.entries(liveMarket.players)) {
    if (LEGEND_NAMES.has(name)) continue;
    const pct = v[1] > 0 ? Math.round((v[0] / v[1] - 1) * 100) : 0;
    if (pct <= 0) continue;
    const player = PLAYERS.find((x) => x.name === name);
    if (player) out.push({ player, pct, m: v[0] });
  }
  out.sort((a, b) => b.pct - a.pct || b.m - a.m || b.player.tier - a.player.tier || a.player.name.localeCompare(b.player.name));
  return out.slice(0, limit);
}
function topFallers(limit = 5): { player: Player; pct: number; m: number }[] {
  const out: { player: Player; pct: number; m: number }[] = [];
  for (const [name, v] of Object.entries(liveMarket.players)) {
    if (LEGEND_NAMES.has(name)) continue;
    const pct = v[1] > 0 ? Math.round((v[0] / v[1] - 1) * 100) : 0;
    if (pct >= 0) continue;
    const player = PLAYERS.find((x) => x.name === name);
    if (player) out.push({ player, pct, m: v[0] });
  }
  out.sort((a, b) => a.pct - b.pct || a.m - b.m || b.player.tier - a.player.tier || a.player.name.localeCompare(b.player.name));
  return out.slice(0, limit);
}
const playerInitials = (name: string): string => {
  const parts = name.replace(/\./g, "").trim().split(/\s+/).filter((w) => !/^(Jr|Sr|II|III|IV|V)$/i.test(w));
  if (parts.length === 0) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return ((parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "")).toUpperCase();
};
function PlayerPhoto(p: { player: Player; size?: number }): ReactNode {
  const sz = p.size ?? 78;
  const espnId = liveMarket.ids?.[p.player.name] ?? RETIRED_OL_IDS[p.player.name];
  const [stage, setStage] = useState<number>(espnId ? 0 : 2);
  useEffect(() => { setStage(espnId ? 0 : 2); }, [espnId, p.player.name]);
  const src = espnId ? (stage === 0 ? "./headshots/" + espnId + ".png" : "https://a.espncdn.com/combiner/i?img=/i/headshots/nfl/players/full/" + espnId + ".png&w=160&h=116") : "";
  const frame: CSSProperties = {
    width: sz, height: sz, borderRadius: "50%", overflow: "hidden", flexShrink: 0,
    background: "radial-gradient(circle at 50% 35%, " + p.player.team.secondary + "55, " + p.player.team.primary + " 85%)",
    border: "2px solid " + p.player.team.secondary,
    boxShadow: "0 3px 10px rgba(0,0,0,0.45)",
    display: "flex", alignItems: "center", justifyContent: "center",
  };
  if (stage < 2 && src) {
    return (
      <div style={frame}>
        <img src={src} alt={p.player.name} width={sz} height={sz} onError={() => setStage((s) => s + 1)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />
      </div>
    );
  }
  return <div style={frame} aria-label={p.player.name}><span style={{ color: "#ffffff", fontWeight: 900, fontSize: Math.round(sz * 0.34), letterSpacing: 1, textShadow: "0 1px 4px rgba(0,0,0,0.65)" }}>{playerInitials(p.player.name)}</span></div>;
}

// ---- Card upgrades (2.54.00): combine duplicates into the next rarity, up to Black Gold /10 ----
const UPGRADE_STEP: Partial<Record<RarityId, { to: RarityId; need: number }>> = {
  base: { to: "silver", need: 2 },
  silver: { to: "holo", need: 2 },
  holo: { to: "gold", need: 2 },
  gold: { to: "mosaic", need: 2 },
  mosaic: { to: "auto", need: 2 },
  auto: { to: "patch", need: 2 },
  patch: { to: "black", need: 2 },
};
const ASCENSION_PATH = "Base → Silver → Holo/Prizm → Gold → Mosaic → Autograph → Patch Auto → Black Gold /10";
function upgradeInfoOf(c: Card): { to: RarityId; need: number; fee: number; curVal: number; nextVal: number } | null {
  if (isChaseCard(c) || c.rarity === "super") return null;
  const step = UPGRADE_STEP[c.rarity];
  if (!step) return null;
  const curVal = cardVal(c);
  const nextVal = cardVal({ ...c, rarity: step.to });
  // Coin fee guarantees total value spent >= 110% of the upgraded card's market value (no coin-printing exploit).
  const fee = Math.max(0, Math.ceil(nextVal * 1.1 - step.need * curVal));
  return { to: step.to, need: step.need, fee, curVal, nextVal };
}

interface UpgradePlan { sample: Card; used: Card[]; count: number; need: number; to: RarityId; fee: number; result: Card; blocked?: string; }
// One plan is used for every upgrade preview and for the upgrade itself.
function upgradePlan(c: Card, cards: Card[], supers: readonly string[] = []): UpgradePlan | null {
  const info = upgradeInfoOf(c);
  if (!info) return null;
  const copies = cards.filter((x) => x.playerId === c.playerId && x.rarity === c.rarity && sourceOf(x) === sourceOf(c) && x.rarity !== "super" && !isChaseCard(x));
  // Use the lowest-value copies first; equal values keep their original order.
  const used = copies.slice().sort((a, b) => cardVal(a) - cardVal(b)).slice(0, info.need);
  const sample = used[0] ?? c;
  const result: Card = { ...sample, rarity: info.to };
  delete result.sn;
  if (info.to === "black") result.sn = 1 + Math.floor(Math.random() * 10);
  if (isRebirthPack(sourceOf(c))) {
    const marked = used.find((x) => x.dyn !== undefined)?.dyn;
    if (marked === undefined) delete result.dyn;
    else result.dyn = marked;
  }
  const spent = copies.length >= info.need ? used.reduce((n, x) => n + cardVal(x), 0) : cardVal(c) * info.need;
  const target = cardVal(result);
  // Keep the existing fee: copies used plus the fee are worth at least 110% of the upgraded card.
  const fee = Math.max(0, Math.ceil(target * 1.1 - spent), sellVal(result) - spent);
  let blocked = "";
  if (info.to === "super") {
    const name = playerOf(c.playerId).name;
    // Same uniqueness rules as pack pulls: a held 1/1 blocks another, and regular 1/1s stay unique after being sold.
    if (cards.some((x) => x.playerId === c.playerId && x.rarity === "super")) {
      blocked = "You already have " + name + "'s 1/1. You can't ascend another one. Your Black Gold /10 cards will stay in your binder.";
    } else if (!CHASE_IDS.has(c.playerId) && supers.includes(c.playerId) && !isRebirthChaseCard(result)) {
      blocked = "You already obtained " + name + "'s 1/1 in this save. You can't create another one, even after selling the first. Your Black Gold /10 cards will stay in your binder.";
    }
  }
  return { sample, used, count: copies.length, need: info.need, to: info.to, fee, result, ...(blocked ? { blocked } : {}) };
}
function upgradeGroups(c: Card, cards: Card[], supers: readonly string[] = []): UpgradePlan[] {
  if (!upgradeInfoOf(c)) return [];
  const seen = new Set<PackId>();
  const out: UpgradePlan[] = [];
  for (const x of cards) {
    if (x.playerId !== c.playerId || x.rarity !== c.rarity || isChaseCard(x) || seen.has(sourceOf(x))) continue;
    seen.add(sourceOf(x));
    const plan = upgradePlan(x, cards, supers);
    if (plan) out.push(plan);
  }
  return out.sort((a, b) => b.count - a.count);
}
function upgradeBlockedText(c: Card): string {
  if (isChaseCard(c)) return "Chase cards can't ascend.";
  if (c.rarity === "super") return "This legacy card can\'t ascend.";
  if (c.rarity === "black") return "Black Gold /10 is the highest Ascension rarity.";
  return (c.rarity === "techno" ? "Techno inserts can't ascend. " : c.rarity === "downtown" ? "Downtown inserts can't ascend. " : c.rarity === "rauto" ? "Rookie Autos can't ascend. " : "Special insert cards can't ascend. ") + "The Ascension path is " + ASCENSION_PATH + ".";
}

// ---- Trading with the Collector (2.54.00): fair market-value swaps, strictly value-capped to prevent exploits ----
const TRADE_RARS: RarityId[] = ["base", "silver", "gold", "auto"];
function collectorOffers(offered: Card, ownedIds: Set<string>, rebirth: number, seed: number): Card[] {
  if (offered.rarity === "super" || isChaseCard(offered)) return [];
  const vGive = cardVal(offered);
  const lo = Math.max(1, Math.round(vGive * 0.8));
  const packs: PackId[] = (["standard", "rookie", "stars", "legends"] as PackId[]).filter((id) => isPackUnlocked(id, rebirth));
  const fair: Card[] = [];
  const fallback: Card[] = [];
  for (const pk of packs) {
    const pool = pk === "standard" ? PLAYERS : PLAYERS.filter((pl) => pl.packId === pk);
    for (const pl of pool) {
      if (pl.id === offered.playerId) continue;
      for (const r of TRADE_RARS) {
        const cand: Card = { uid: "tr-" + pl.id + "-" + r + "-" + pk, playerId: pl.id, rarity: r, packId: pk, seq: 0 };
        const v = cardVal(cand);
        if (v > vGive) continue;
        if (v >= lo) fair.push(cand);
        else fallback.push(cand);
      }
    }
  }
  const src = fair.length >= 3 ? fair : fair.concat(fallback.sort((a, b) => cardVal(b) - cardVal(a)).slice(0, 60));
  const scored = src.map((c) => {
    const unowned = ownedIds.has(c.playerId) ? 0 : 1;
    const h = hashStr("tr|" + offered.playerId + "|" + offered.rarity + "|" + sourceOf(offered) + "|" + seed + "|" + c.playerId + "|" + c.rarity + "|" + c.packId);
    return { c, unowned, v: cardVal(c), h };
  });
  scored.sort((a, b) => b.unowned - a.unowned || (a.h % 997) - (b.h % 997));
  const out: Card[] = [];
  const seen = new Set<string>();
  for (const it of scored) {
    if (seen.has(it.c.playerId)) continue;
    seen.add(it.c.playerId);
    out.push(it.c);
    if (out.length >= 3) break;
  }
  return out;
}

// ---- Better trade deals (2.58.00) ----
// Projection: momentum from real recorded prices only. Current players: the change across the recorded weekly
// market snapshots (market-history.json, kept in step with market.json). Legends: the change across their dated
// price walk since Dec 1. Nothing is invented; with fewer than two recorded points the projection is flat.
// Rule: the Collector wants players whose price is projected to rise, so it pays more for them. Among the 2-4 players
// it lists today, the ones projected up are better-deal candidates; at most half of the listed players (rounded down,
// at least 1 when any is projected up) get better deals, strongest projection first. Listed players projected flat or
// down keep ordinary offers worth 80%-100% of the card you give.
const DEAL_MAX_MULT = 2; // a better-deal offer is worth at most 2x the card you give
const BETTER_DEALS_PER_DAY = 1; // one completed better deal per local day, so better deals cannot chain
function projectedPct(name: string): number {
  if (LEGEND_NAMES.has(name)) {
    const today = marketDay();
    const first = legendWalk(name, LEGEND_EPOCH).m, last = legendWalk(name, today).m;
    return first > 0 && today > LEGEND_EPOCH ? (last / first - 1) * 100 : 0;
  }
  const pts: number[] = [];
  for (const s of liveHistory.snapshots) {
    const raw = s.players[name];
    pts.push(typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : 1);
  }
  const live = liveMarket.players[name];
  const lastSnap = liveHistory.snapshots[liveHistory.snapshots.length - 1];
  if (live) {
    if (!lastSnap || liveMarket.asOf > lastSnap.asOf) pts.push(live[0]);
    else if (liveMarket.asOf === lastSnap.asOf && pts.length > 0) pts[pts.length - 1] = live[0];
    if (pts.length < 2 && live[1] > 0) pts.unshift(live[1]);
  }
  if (pts.length < 2) return 0;
  const first = pts[0] as number, last = pts[pts.length - 1] as number;
  return first > 0 ? (last / first - 1) * 100 : 0;
}
// Upper end of the better-deal range for a player: stronger projected rise -> better possible deals. 1.10x to 2.00x.
function dealCapMult(proj: number): number {
  return Math.min(DEAL_MAX_MULT, 1.1 + Math.max(0, proj) / 25);
}
interface TradeStack { key: string; card: Card; count: number; copies: Card[] }
// 2.63.00: a duplicate is the same card as in Collection: same player card and same rarity, whichever pack each copy came from.
const tradeCardKey = (c: Card): string => c.playerId + "|" + c.rarity;
const isTradeable = (c: Card): boolean => c.rarity !== "super" && !isChaseCard(c);
function tradeDailyPicks(collection: Card[], mode: "dup" | "all"): { daily: TradeStack[]; rest: TradeStack[] } {
  const map = new Map<string, TradeStack>();
  for (const c of collection) {
    if (!isTradeable(c)) continue;
    const key = tradeCardKey(c);
    const prev = map.get(key);
    if (prev) {
      prev.count += 1;
      prev.copies.push(c);
      // Offer the lowest-valued copy by default so more valuable copies stay in the Collection.
      if (cardVal(c) < cardVal(prev.card)) prev.card = c;
    } else map.set(key, { key, card: c, count: 1, copies: [c] });
  }
  const allStacks = Array.from(map.values()).sort((a, b) => b.count - a.count || cardVal(b.card) - cardVal(a.card));
  const modeList = mode === "dup" ? allStacks.filter((x) => x.count >= 2) : allStacks;
  const byPlayer = new Map<string, TradeStack>();
  for (const x of modeList) if (!byPlayer.has(x.card.playerId)) byPlayer.set(x.card.playerId, x);
  const playerStacks = Array.from(byPlayer.values());
  const daySeed = localDay() + "|" + mode;
  const want = 2 + (hashStr("trade-count|" + daySeed) % 3);
  const daily = playerStacks.length <= 2 ? playerStacks : playerStacks
    .slice()
    .sort((a, b) => hashStr(daySeed + "|" + a.card.playerId) - hashStr(daySeed + "|" + b.card.playerId) || (a.key < b.key ? -1 : 1))
    .slice(0, Math.min(4, want, playerStacks.length))
    .sort((a, b) => b.count - a.count || cardVal(b.card) - cardVal(a.card));
  const picked = new Set(daily.map((x) => x.key));
  return { daily, rest: mode === "dup" ? modeList.filter((x) => !picked.has(x.key)) : [] };
}
function tradeStacks(collection: Card[], mode: "dup" | "all"): TradeStack[] {
  const { daily, rest } = tradeDailyPicks(collection, mode);
  return daily.concat(rest);
}
const tradeListedCards = (collection: Card[], mode: "dup" | "all"): Card[] => tradeDailyPicks(collection, mode).daily.map((x) => x.card);
function excludedDuplicateNames(collection: Card[]): string[] {
  const map = new Map<string, Card[]>();
  for (const c of collection) {
    if (isTradeable(c)) continue;
    const key = (isChaseCard(c) ? "chase|" : "one|") + tradeCardKey(c);
    map.set(key, (map.get(key) ?? []).concat([c]));
  }
  return Array.from(map.values()).filter((cs) => cs.length >= 2).map((cs) => playerOf((cs[0] as Card).playerId).name);
}

function betterDealIds(listed: Card[], day: string, mode: string): Set<string> {
  const up = listed.map((c) => ({ id: c.playerId, proj: projectedPct(playerOf(c.playerId).name) })).filter((x) => x.proj > 0.5);
  up.sort((a, b) => b.proj - a.proj || hashStr(day + "|" + mode + "|deal|" + a.id) - hashStr(day + "|" + mode + "|deal|" + b.id));
  const maxBetter = listed.length <= 1 ? (up.length ? 1 : 0) : Math.max(1, Math.floor(listed.length / 2));
  return new Set(up.slice(0, Math.min(maxBetter, up.length)).map((x) => x.id));
}
// Offers for a better-deal player: up to 3 offers spread across a wide range. Each slot has its own band:
// ordinary (80%-100%), a little better (just over 100% up to the middle), and much better (middle up to the cap).
// "New offers" rotates which band each slot uses, but never adds bands above the cap.
function betterOffers(offered: Card, ownedIds: Set<string>, rebirth: number, seed: number, capMult: number): Card[] {
  if (offered.rarity === "super" || isChaseCard(offered)) return [];
  const vGive = cardVal(offered);
  const packs: PackId[] = (["standard", "rookie", "stars", "legends"] as PackId[]).filter((id) => isPackUnlocked(id, rebirth));
  const mid = 1 + (capMult - 1) / 2;
  const bands: [number, number][] = [[0.8, 1], [1.0, mid], [mid, capMult]];
  const rot = ((seed % 3) + 3) % 3;
  const all: { c: Card; v: number; h: number; unowned: number }[] = [];
  for (const pk of packs) {
    const pool = pk === "standard" ? PLAYERS : PLAYERS.filter((pl) => pl.packId === pk);
    for (const pl of pool) {
      if (pl.id === offered.playerId) continue;
      for (const r of TRADE_RARS) {
        const cand: Card = { uid: "tr-" + pl.id + "-" + r + "-" + pk, playerId: pl.id, rarity: r, packId: pk, seq: 0 };
        all.push({ c: cand, v: cardVal(cand), unowned: ownedIds.has(pl.id) ? 0 : 1, h: hashStr("bd|" + offered.playerId + "|" + offered.rarity + "|" + sourceOf(offered) + "|" + seed + "|" + pl.id + "|" + r + "|" + pk) });
      }
    }
  }
  const out: Card[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const band = bands[(i + rot) % 3] as [number, number];
    const lo = band[0] * vGive, hi = band[1] * vGive;
    const better = band[1] > 1;
    const pick = all
      .filter((x) => !seen.has(x.c.playerId) && x.v <= hi && (better ? x.v > vGive && x.v >= lo : x.v >= Math.max(1, Math.round(lo)) && x.v <= vGive))
      .sort((a, b) => b.unowned - a.unowned || (a.h % 997) - (b.h % 997))[0];
    if (!pick) continue;
    seen.add(pick.c.playerId);
    out.push(pick.c);
  }
  if (out.length === 0) return collectorOffers(offered, ownedIds, rebirth, seed);
  return out;
}
// Daily better-deal counter. Kept in meta (additive save fields dealDay/dealN) and in a side-channel stamp so a
// backup restore, collection reset, or clock rollback cannot bring today's better deal back.
const DEAL_KEY = "gl-legends-2026-deal-day";
let memDeal: { day: string; n: number } = { day: "", n: 0 };
function readDealStamp(): { day: string; n: number } {
  let best = memDeal;
  if (typeof window === "undefined") return best;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = store.getItem(DEAL_KEY);
      if (!raw) continue;
      const [day = "", nRaw = "0"] = raw.split("|");
      const n = Math.max(0, Math.floor(Number(nRaw) || 0));
      if (day > best.day || (day === best.day && n > best.n)) best = { day, n };
    } catch { /* blocked */ }
  }
  return best;
}
function writeDealStamp(day: string, n: number): void {
  const cur = readDealStamp();
  if (cur.day > day || (cur.day === day && cur.n >= n)) { memDeal = cur; return; }
  memDeal = { day, n };
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { store.setItem(DEAL_KEY, day + "|" + n); } catch { /* blocked */ }
  }
}
function betterDealsUsedToday(meta: Meta, today = localDay()): number {
  const st = readDealStamp();
  // A stamp or save dated after today means the clock went back: treat today's better deal as used.
  if (st.day > today || (meta.dealDay || "") > today) return BETTER_DEALS_PER_DAY;
  return Math.max(st.day === today ? st.n : 0, meta.dealDay === today ? meta.dealN || 0 : 0);
}

// ---- Daily challenges (2.54.00): 3 deterministic goals per local day, each claimable once per day ----
interface DailyChallenge { id: string; name: string; desc: string; target: number; reward: number; value: (d: DailyState) => number }
const DC_PACKS: DailyChallenge[] = [
  { id: "dc_packs3", name: "Pack Warmup", desc: "Open 3 packs today.", target: 3, reward: 150, value: (d) => d.packs },
  { id: "dc_packs8", name: "Rip Session", desc: "Open 8 packs today.", target: 8, reward: 300, value: (d) => d.packs },
];
const DC_ACTIONS: DailyChallenge[] = [
  { id: "dc_soldup", name: "Sell High Today", desc: "Sell a card while its price is up (▲).", target: 1, reward: 250, value: (d) => d.soldUp },
  { id: "dc_rare", name: "Hit Hunter", desc: "Pull 2 Gold or rarer cards today.", target: 2, reward: 250, value: (d) => d.rares },
  { id: "dc_trade", name: "Deal Maker", desc: "Complete a trade with the Collector.", target: 1, reward: 200, value: (d) => d.trades },
  { id: "dc_upgrade", name: "Ascension", desc: "Ascend a card using duplicates.", target: 1, reward: 200, value: (d) => d.upgrades },
];
function dailyChallengesOf(day: string): DailyChallenge[] {
  const h = hashStr("dc|" + day);
  const p = DC_PACKS[h % DC_PACKS.length] as DailyChallenge;
  const i1 = Math.floor(h / 7) % DC_ACTIONS.length;
  const i2 = (i1 + 1 + (Math.floor(h / 53) % (DC_ACTIONS.length - 1))) % DC_ACTIONS.length;
  return [p, DC_ACTIONS[i1] as DailyChallenge, DC_ACTIONS[i2] as DailyChallenge];
}
const fmtMarketDate = (iso: string): string => {
  const [y, mo, d] = iso.split("-").map((x) => Number(x));
  if (!y || !mo || !d) return iso;
  return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mo - 1] + " " + d + ", " + y;
};
// The Free Pack rolls its own odds, then picks a (player, source pack) among every pack that can actually produce that rarity except Boom or Bust, so values stay consistent with the source pack.
type FreePull = { player: Player; via: PackId };
const sourcePacksOf = (r: RarityId): PackId[] => r === "techno" ? SOURCE_PIDS.filter((id) => id !== "boom") : SOURCE_PIDS.filter((id) => id !== "boom" && (RB[r].tenths[id] ?? 0) > 0);
function drawsForFree(r: RarityId): FreePull[] {
  const pulls: FreePull[] = [];
  if (r === "potw") {
    for (const via of sourcePacksOf("potw")) { for (const p of POTW_PLAYERS) pulls.push({ player: p, via }); }
    return pulls;
  }
  if (r === "phenom") return rpool("rookie", "phenom").map((p) => ({ player: p, via: "rookie" as PackId }));
  for (const via of sourcePacksOf(r)) { for (const p of rpool(via, r)) pulls.push({ player: p, via }); }
  return pulls;
}
function freeSuperPools(taken: Set<string>): { chase: FreePull[]; reg: FreePull[] } {
  const chaseMap = new Map<string, FreePull>();
  for (const via of sourcePacksOf("super")) {
    for (const p of baseChaseDraw(via)) {
      if (taken.has(p.id) || chaseMap.has(p.id)) continue;
      const native: PackId = (p.packId === "season" || p.season) ? "season" : p.packId;
      chaseMap.set(p.id, { player: p, via: via === "boom" ? native : via });
    }
  }
  const reg: FreePull[] = [];
  for (const via of sourcePacksOf("super")) {
    for (const p of poolOf(via)) { if (!taken.has(p.id) && !CHASE_IDS.has(p.id) && !LEGACY_HOME_CHASE_IDS.has(p.id)) reg.push({ player: p, via }); }
  }
  return { chase: Array.from(chaseMap.values()), reg };
}
function evOf(id: PackId): number {
  if (id === "free") {
    let ev = 0;
    for (const r of RARITIES) {
      if (r.tenths.free === 0) continue;
      if (r.id === "super") {
        const { chase } = freeSuperPools(new Set());
        const a = chase.length ? chase.reduce((n, x) => n + valueOf(x.player, "super", x.via), 0) / chase.length : weightedAverage(drawsForFree("base"), (x) => potwWeight(x.player), (x) => valueOf(x.player, "base", x.via));
        ev += (packTenths("free", r.id) / 1000) * a;
      } else {
        const pulls = drawsForFree(r.id);
        ev += (packTenths("free", r.id) / 1000) * weightedAverage(pulls, (x) => potwWeight(x.player), (x) => valueOf(x.player, r.id, x.via));
      }
    }
    return ev;
  }
  const pl = poolOf(id);
  const ch = chaseDraw(id);
  const avg = (a: Player[], r: RarityId): number => weightedAverage(r === "rauto" && directRookieAuto(id) ? directRookiePlayers() : a, (p) => playerDrawWeight(p, id, r), (p) => previewSell(p, r, id));
  let ev = 0;
  for (const r of RARITIES) {
    const chance = packTenths(id, r.id);
    if (chance === 0) continue;
    if (r.id === "potw" && id !== "potw") {
      const original = originalPackTenths(id, "potw");
      ev += (original / 1000) * POTW_PLAYERS.reduce((n, p) => n + valueOf(p, "potw", id), 0) / POTW_PLAYERS.length;
      if (chance > original) {
        const eligible = eligiblePotwPlayers(id);
        ev += ((chance - original) / 1000) * eligible.reduce((n, p) => n + valueOf(p, "potw", id), 0) / eligible.length;
      }
      continue;
    }
    const a = r.id === "super" ? (ch.length > 0 ? ch.reduce((n, p) => n + valueOf(p, r.id, id), 0) / ch.length : avg(rpool(id, technoCommon(id)), technoCommon(id))) : INSERT_POOL[r.id] && rpool(id, r.id).length === 0 ? avg(pl, "base") : avg(rpool(id, r.id), r.id);
    ev += (chance / 1000) * a;
  }
  return ev;
}

function previewSell(p: Player, r: RarityId, packId: PackId): number {
  const c: Card = { uid: "preview", playerId: p.id, rarity: r, packId, seq: 0 };
  if (isRebirthPack(packId)) c.dyn = Math.min(10, dynastyTier());
  return sellVal(c);
}
function previewFreeSell(p: Player, r: RarityId, via: PackId): number {
  return sellVal({ uid: "preview", playerId: p.id, rarity: r, packId: "free", seq: 0, ...(via !== "free" ? { via } : {}) });
}

// Average selling value of a newly opened card, using current market prices and Coin Boost.
const packSellCache = new Map<string, { key: unknown[]; value: number }>();
function packSellAvg(id: PackId): number {
  const key: unknown[] = [liveMarket, liveRebirth, liveBoosts.coinSells > 0, seasonOf(), marketDay()];
  const hit = packSellCache.get(id);
  if (hit && hit.key.every((v, i) => v === key[i])) return hit.value;
  const value = computePackSellAvg(id);
  packSellCache.set(id, { key, value });
  return value;
}
function computePackSellAvg(id: PackId): number {
  if (id === "free") {
    let ev = 0;
    for (const r of RARITIES) {
      if (r.tenths.free === 0) continue;
      if (r.id === "super") {
        const { chase } = freeSuperPools(new Set());
        const a = chase.length ? chase.reduce((n, x) => n + previewFreeSell(x.player, "super", x.via), 0) / chase.length : weightedAverage(drawsForFree("base"), (x) => potwWeight(x.player), (x) => previewFreeSell(x.player, "base", x.via));
        ev += (packTenths("free", r.id) / 1000) * a;
      } else {
        const pulls = drawsForFree(r.id);
        ev += (packTenths("free", r.id) / 1000) * weightedAverage(pulls, (x) => potwWeight(x.player), (x) => previewFreeSell(x.player, r.id, x.via));
      }
    }
    return ev;
  }
  const pl = poolOf(id);
  const ch = chaseDraw(id);
  const avg = (a: Player[], r: RarityId): number => weightedAverage(r === "rauto" && directRookieAuto(id) ? directRookiePlayers() : a, (p) => playerDrawWeight(p, id, r), (p) => previewSell(p, r, id));
  let ev = 0;
  for (const r of RARITIES) {
    const chance = packTenths(id, r.id);
    if (chance === 0) continue;
    if (r.id === "potw" && id !== "potw") {
      const original = originalPackTenths(id, "potw");
      ev += (original / 1000) * POTW_PLAYERS.reduce((n, p) => n + previewSell(p, "potw", id), 0) / POTW_PLAYERS.length;
      if (chance > original) {
        const eligible = eligiblePotwPlayers(id);
        ev += ((chance - original) / 1000) * eligible.reduce((n, p) => n + previewSell(p, "potw", id), 0) / eligible.length;
      }
      continue;
    }
    if (r.id === "auto") {
      const k = rookieAutoRate(id);
      const auto = weightedAverage(rpool(id, "auto"), (p) => playerDrawWeight(p, id, "auto"), (p) => CLASS_2026_IDS.rookie.has(p.id) ? (1 - k) * previewSell(p, "auto", id) + k * previewSell(p, "rauto", id) : previewSell(p, "auto", id));
      ev += (chance / 1000) * auto;
      continue;
    }
    if (r.id === "techno") {
      const techno = weightedAverage(rpool(id, "techno"), (p) => playerDrawWeight(p, id, "techno"), (p) => ([0, 1, 2] as TechnoStyle[]).reduce((n, ts) => {
        const c: Card = { uid: "preview", playerId: p.id, rarity: "techno", packId: id, seq: 0, ts };
        if (isRebirthPack(id)) c.dyn = Math.min(10, dynastyTier());
        return n + sellVal(c) / 3;
      }, 0));
      ev += (chance / 1000) * techno;
      continue;
    }
    const a = r.id === "super" ? (ch.length > 0 ? ch.reduce((n, p) => n + previewSell(p, r.id, id), 0) / ch.length : avg(rpool(id, technoCommon(id)), technoCommon(id))) : INSERT_POOL[r.id] && rpool(id, r.id).length === 0 ? avg(pl, "base") : avg(rpool(id, r.id), r.id);
    ev += (chance / 1000) * a;
  }
  return ev;
}

// ---- set completion ----
interface SetDef { id: string; name: string; group: string; players: string[]; need?: RarityId; reward: number }
// Keep existing set-completion rewards unchanged by the 2.84.00 pack price changes.
const setRewardPrice = (id: PackId): number => id === "rookie" || id === "stars" ? 75 : id === "legends" ? 375 : PB[id].price;
const SETS: SetDef[] = (() => {
  const out: SetDef[] = [];
  const ids = (l: Player[]): string[] => l.map((p) => p.id);
  const chase = HOME.flatMap((h) => CHASE[h]);
  out.push({ id: "full", name: "Complete Set (every player)", group: "master", players: ids(PLAYERS), reward: 3000 });
  for (const h of HOME) { const l = PLAYERS.filter((p) => p.packId === h); out.push({ id: "roster-" + h, name: PB[h].name + " full roster", group: "master", players: ids(l), reward: Math.round(l.length * setRewardPrice(h) * 0.25) }); }
  out.push({ id: "potw", name: "Players of the Week (POTW card of each)", group: "master", players: ids(POTW_PLAYERS), need: "potw", reward: POTW_PLAYERS.length * 125 });
  out.push({ id: "chase", name: "Chase 1/1s (every home chase card)", group: "master", players: ids(chase), need: "super", reward: chase.length * 400 });
  out.push({ id: "potw-chase", name: "POTW chase 1/1s", group: "master", players: ids(POTW_CHASE), need: "super", reward: 450 });
  if (RB_CHASE.length > 0) out.push({ id: "rb-chase", name: "Rebirth chase 1/1s", group: "master", players: ids(RB_CHASE), need: "super", reward: 900 });
  for (const sid of SEASON_IDS) {
    const ch = SEASON_CHASE[sid];
    out.push({ id: "szn-chase-" + sid, name: SEASON_THEME[sid].name + " chase 1/1s", group: "master", players: ids(ch), need: "super", reward: 450 });
  }
  // One set per NFL team: every player on the team from any pack. The reward adds up 35% of each player's own pack price. Older saves may hold retired per-pack ids ("team-rookie-DAL"); those stay in the claim list so nothing is clawed back, but they match no set here.
  for (const t of TEAMS) {
    const l = PLAYERS.filter((p) => p.team.abbr === t.abbr);
    if (l.length > 0) out.push({ id: "team-" + t.abbr, name: t.name, group: "teams", players: ids(l), reward: Math.round(l.reduce((s, p) => s + setRewardPrice(p.packId) * 0.35, 0)) });
  }
  return out;
})();

function applyPotwData(d: unknown): boolean {
  if (!d || typeof d !== "object" || Array.isArray(d)) return false;
  const o = d as Record<string, unknown>;
  if (!Array.isArray(o.players) || !Array.isArray(o.chase)) return false;
  const players = resolvePotwList(o.players);
  const chase = resolvePotwList(o.chase).filter((p) => !otherFixedChase(p.id)).slice(0, 3);
  const past = Array.isArray(o.pastChase) ? resolvePotwList(o.pastChase) : [];
  if (players.length === 0) return false;
  for (const p of past.concat(chase)) rememberPotwChase(p.id);
  POTW_PLAYERS.splice(0, POTW_PLAYERS.length, ...players);
  POTW_BOOST_NAMES.clear();
  for (const p of players) POTW_BOOST_NAMES.add(p.name);
  if (chase.length > 0) POTW_CHASE.splice(0, POTW_CHASE.length, ...chase);
  if (o.chaseAnchors && typeof o.chaseAnchors === "object" && !Array.isArray(o.chaseAnchors)) {
    for (const k of Object.keys(o.chaseAnchors)) {
      const p = resolvePotwEntry(k), v = (o.chaseAnchors as Record<string, unknown>)[k];
      if (p && validPotwAnchor(v) && POTW_CHASE_IDS.has(p.id)) potwAnchors.set(p.id, v);
    }
  }
  const reasons: Record<string, string> = Object.create(null) as Record<string, string>;
  if (o.reasons && typeof o.reasons === "object" && !Array.isArray(o.reasons)) {
    for (const k of Object.keys(o.reasons)) {
      const v = (o.reasons as Record<string, unknown>)[k];
      const p = resolvePotwEntry(k);
      if (p && typeof v === "string") reasons[p.id] = v;
    }
  }
  livePotw = {
    week: typeof o.week === "string" || typeof o.week === "number" ? o.week : "",
    asOf: typeof o.asOf === "string" ? o.asOf : "",
    players: players.map((p) => p.id),
    chase: POTW_CHASE.map((p) => p.id),
    pastChase: Array.from(POTW_CHASE_IDS),
    reasons
  };
  for (const s of SETS) {
    if (s.id === "potw") { s.players = players.map((p) => p.id); s.reward = players.length * 125; }
    if (s.id === "potw-chase") s.players = POTW_CHASE.map((p) => p.id);
  }
  playerWeightCache.clear();
  eligiblePotwCache.clear();
  cumulativePlayerCache.clear();
  packSellCache.clear();
  cardChanges.clear();
  potwRevisionGlobal += 1;
  return true;
}

// ---- achievements ----
const CLASS_2026: Record<HomeId, string[]> = {
  rookie: ["Fernando Mendoza", "David Bailey", "Jeremiyah Love", "Carnell Tate", "Arvell Reese", "Mansoor Delane", "Sonny Styles", "Jordyn Tyson", "Caleb Downs", "Ty Simpson", "Rueben Bain Jr.", "Kenyon Sadiq", "Makai Lemon", "Peter Woods", "Keldric Faulk", "Jadarian Price"],
  stars: ["Keenan Allen", "Derek Stingley Jr.", "Dallas Goedert", "Rhamondre Stevenson", "Romeo Doubs", "Jessie Bates III", "Jaelan Phillips", "Christian Darrisaw", "Alex Highsmith", "Nick Bolton", "Wan'Dale Robinson"],
  legends: ["Terrell Owens", "Ronnie Lott", "Roger Staubach", "Franco Harris", "Steve Smith Sr.", "Junior Seau", "Richard Sherman", "Warren Moon"],
};
const CLASS_2026_IDS: Record<HomeId, Set<string>> = {
  rookie: new Set(PLAYERS.filter((p) => p.packId === "rookie" && CLASS_2026.rookie.includes(p.name)).map((p) => p.id)),
  stars: new Set(PLAYERS.filter((p) => p.packId === "stars" && CLASS_2026.stars.includes(p.name)).map((p) => p.id)),
  legends: new Set(PLAYERS.filter((p) => p.packId === "legends" && CLASS_2026.legends.includes(p.name)).map((p) => p.id)),
};
const class2026Of = (cards: Card[], pack: HomeId): number => new Set(cards.filter((c) => CLASS_2026_IDS[pack].has(c.playerId)).map((c) => c.playerId)).size;
const newRbOwned = (cards: Card[]): number => new Set(cards.filter((c) => isRebirthChaseCard(c) && RB_CHASE_IDS.has(c.playerId)).map((c) => c.playerId)).size;
interface AchCtx { packs: number; opened: Record<PackId, number>; cards: Card[]; value: number; unique: number; sets: number; daily: number; rebirth: number; stats: LifeStats }
interface AchDef { id: string; name: string; desc: string; reward: number; ok: (x: AchCtx) => boolean; prog?: (x: AchCtx) => [number, number] }
const hasR = (x: AchCtx, r: RarityId): boolean => x.cards.some((c) => c.rarity === r);
const dalOwned = (x: AchCtx): number => new Set(x.cards.filter((c) => playerOf(c.playerId).team.abbr === "DAL").map((c) => c.playerId)).size;
const DAL_ALL = PLAYERS.filter((p) => p.team.abbr === "DAL").length;
const cnt = (name: string, id: string, desc: string, reward: number, n: number, f: (x: AchCtx) => number): AchDef => ({ id, name, desc, reward, ok: (x) => f(x) >= n, prog: (x) => [Math.min(n, f(x)), n] });
const ACH: AchDef[] = [
  cnt("Rip It", "pack1", "Open your first pack.", 75, 1, (x) => x.packs),
  cnt("Getting Started", "pack10", "Open 10 packs.", 150, 10, (x) => x.packs),
  cnt("Regular", "pack50", "Open 50 packs.", 400, 50, (x) => x.packs),
  cnt("Century Club", "pack100", "Open 100 packs.", 850, 100, (x) => x.packs),
  cnt("Pack Rat", "pack500", "Open 500 packs.", 3350, 500, (x) => x.packs),
  { id: "gold", name: "Gold Standard", desc: "Pull your first Gold card.", reward: 150, ok: (x) => hasR(x, "gold") },
  { id: "insert", name: "Special Delivery", desc: "Pull an insert (Kings, Walls or Phenoms).", reward: 250, ok: (x) => hasR(x, "kings") || hasR(x, "walls") || hasR(x, "phenom") },
  { id: "inserts", name: "Full Insert Set", desc: "Pull all three insert groups.", reward: 1000, ok: (x) => hasR(x, "kings") && hasR(x, "walls") && hasR(x, "phenom") },
  { id: "potw", name: "Player of the Week", desc: "Pull your first POTW card.", reward: 400, ok: (x) => hasR(x, "potw") },
  { id: "auto", name: "Signed, Sealed", desc: "Pull your first Autograph.", reward: 325, ok: (x) => hasR(x, "auto") },
  { id: "holo", name: "Refractor", desc: "Get your first Holo/Prizm card.", reward: 200, ok: (x) => hasR(x, "holo") },
  { id: "mosaic", name: "Stained Glass", desc: "Get your first Mosaic card.", reward: 450, ok: (x) => hasR(x, "mosaic") },
  { id: "rauto", name: "Rookie Ink", desc: "Get your first Rookie Auto.", reward: 500, ok: (x) => hasR(x, "rauto") },
  { id: "patch", name: "Patch Work", desc: "Get your first Patch Auto.", reward: 800, ok: (x) => hasR(x, "patch") },
  { id: "downtown", name: "City Lights", desc: "Pull your first Downtown insert.", reward: 900, ok: (x) => hasR(x, "downtown") },
  { id: "black", name: "Black Gold", desc: "Get your first Black Gold /10.", reward: 1200, ok: (x) => hasR(x, "black") },
  { id: "super", name: "One of One", desc: "Pull a ★ Chase 1/1 (previously owned 1/1s still count).", reward: 1650, ok: (x) => hasR(x, "super") },
  { id: "chase", name: "Chase Hunter ★", desc: "Pull a chase 1/1.", reward: 4150, ok: (x) => x.cards.some((c) => isChaseCard(c)) },
  cnt("Complete Rainbow", "rainbow", "Own at least one card of every active rarity.", 2500, RARITIES.length - 1, (x) => new Set(x.cards.filter((c) => c.rarity !== "super").map((c) => c.rarity)).size),
  cnt("Cowboys Fan", "dal5", "Own 5 different Cowboys.", 325, 5, dalOwned),
  cnt("America's Team", "dalall", "Own every Cowboy in the set.", 1650, DAL_ALL, dalOwned),
  cnt("Four Figures", "val1k", "Binder worth 1,000 coins.", 400, 1000, (x) => x.value),
  cnt("Five Figures", "val10k", "Binder worth 10,000 coins.", 2500, 10000, (x) => x.value),
  cnt("Collector", "uniq50", "Own 50 different players.", 400, 50, (x) => x.unique),
  cnt("Completionist", "uniq200", "Own 200 different players.", 1650, 200, (x) => x.unique),
  cnt("Free Pack Habit", "daily1", "Claim a free pack.", 75, 1, (x) => x.daily),
  cnt("Free Pack Regular", "daily7", "Claim 7 free packs.", 850, 7, (x) => x.daily),
  { id: "seasonpack", name: "Season Ticket", desc: "Open a Season pack.", reward: 150, ok: (x) => (x.opened.season ?? 0) > 0 },
  { id: "seasonchase", name: "Season Star ★", desc: "Pull a seasonal chase 1/1.", reward: 2200, ok: (x) => x.cards.some((c) => c.rarity === "super" && SEASON_CHASE_IDS.has(c.playerId)) },
  cnt("Pack Explorer", "allpacks", "Open every kind of pack.", 500, PIDS.filter((id) => id !== "potw").length, (x) => PIDS.filter((id) => id !== "potw" && x.opened[id] > 0).length),
  { id: "ovr99", name: "Maxed Out", desc: "Own a card rated 99.", reward: 250, ok: (x) => x.cards.some((c) => cardOvr(c) >= 99) },
  { id: "rebirth1", name: "Born Again", desc: "Complete your first Rebirth.", reward: 850, ok: (x) => x.rebirth >= 1 },
  { id: "rebirth3", name: "Third Life", desc: "Reach Rebirth 3.", reward: 2200, ok: (x) => x.rebirth >= 3 },
  { id: "rebirth5", name: "Five Lives", desc: "Reach Rebirth 5.", reward: 4450, ok: (x) => x.rebirth >= 5 },
  { id: "rbchase", name: "Rebirth Star ★", desc: "Pull an exclusive Rebirth chase 1/1.", reward: 5000, ok: (x) => x.cards.some(isRebirthChaseCard) },
  cnt("Window Shopper", "shop1", "Buy something from the Coin Shop.", 150, 1, (x) => x.stats.shopBuys),
  { id: "shopLuck", name: "Lucky Ticket", desc: "Buy a Luck Boost.", reward: 250, ok: (x) => x.stats.shopBought.luck > 0 },
  { id: "shopChase", name: "Chase Shopper", desc: "Buy a Chase Boost.", reward: 400, ok: (x) => x.stats.shopBought.chase > 0 },
  { id: "shopCoin", name: "Cash Out", desc: "Buy a Coin Boost.", reward: 200, ok: (x) => x.stats.shopBought.coin > 0 },
  { id: "shopSkip", name: "Skip Ahead", desc: "Buy a Cooldown Skip.", reward: 200, ok: (x) => x.stats.shopBought.skip > 0 },
  { id: "shopSeason", name: "Extra Ticket", desc: "Buy Extra Season Opens.", reward: 250, ok: (x) => x.stats.shopBought.season > 0 },
  { id: "shopAll", name: "Fully Stocked", desc: "Buy every Coin Shop boost at least once.", reward: 1650, ok: (x) => SHOP_IDS.every((id) => x.stats.shopBought[id] > 0), prog: (x) => [SHOP_IDS.filter((id) => x.stats.shopBought[id] > 0).length, SHOP_IDS.length] },
  cnt("Coin Shop Regular", "shopSpent1k", "Spend 1,000 coins in the Coin Shop.", 400, 1000, (x) => x.stats.shopSpent),
  cnt("Coin Shop High Roller", "shopSpent5k", "Spend 5,000 coins in the Coin Shop.", 1650, 5000, (x) => x.stats.shopSpent),
  cnt("Coin Shop Whale", "shopSpent15k", "Spend 15,000 coins in the Coin Shop.", 3350, 15000, (x) => x.stats.shopSpent),
  cnt("Boosted", "boostUse1", "Use a Coin Shop boost.", 150, 1, (x) => usedBoostsOf(x.stats)),
  { id: "boostUseLuck", name: "Hot Streak", desc: "Use a Luck Boost on a pack.", reward: 200, ok: (x) => x.stats.boostUsed.luck > 0 },
  { id: "boostUseChase", name: "Chasing Odds", desc: "Use a Chase Boost on a pack.", reward: 325, ok: (x) => x.stats.boostUsed.chase > 0 },
  { id: "boostUseCoin", name: "Markup", desc: "Use a Coin Boost on a sale.", reward: 200, ok: (x) => x.stats.boostUsed.coin > 0 },
  { id: "boostUseSkip", name: "No Waiting", desc: "Use a Cooldown Skip on a Free Pack.", reward: 200, ok: (x) => x.stats.boostUsed.skip > 0 },
  { id: "boostUseSeason", name: "Overtime", desc: "Use an Extra Season open.", reward: 250, ok: (x) => x.stats.boostUsed.season > 0 },
  cnt("Boost Addict", "boostUse10", "Use 10 Coin Shop boosts.", 1000, 10, (x) => usedBoostsOf(x.stats)),
  cnt("Boost Legend", "boostUse25", "Use 25 Coin Shop boosts.", 2500, 25, (x) => usedBoostsOf(x.stats)),
  cnt("Bulk Order", "multiUnlock", "Unlock opening multiple packs at once (500 lifetime packs).", 1000, 500, (x) => x.packs),
  cnt("Twenty at Once", "multi20", "Open 20 packs in a single rip.", 3350, 1, (x) => x.stats.multi20),
  cnt("Sell High", "soldUp1", "Sell a card while its market price is up (▲).", 250, 1, (x) => x.stats.soldUp),
  cnt("Market Maker", "soldUp25", "Sell 25 cards while their market price is up (▲).", 1500, 25, (x) => x.stats.soldUp),
  ...TEAMS.filter((tm) => tm.abbr !== "DAL").map((tm) => {
    const ids = new Set(PLAYERS.filter((pl) => pl.team.abbr === tm.abbr).map((pl) => pl.id));
    const reward = Math.max(800, Math.round((ids.size * 100) / 50) * 50);
    return cnt(tm.name + " Binder", "team_" + tm.abbr.toLowerCase(), "Own every " + tm.name + " player in the set.", reward, ids.size, (x) => new Set(x.cards.filter((c) => ids.has(c.playerId)).map((c) => c.playerId)).size);
  }),
  cnt("Hall Call", "legends1", "Open a Legends pack.", 250, 1, (x) => x.opened.legends ?? 0),
  cnt("Canton Regular", "legends10", "Open 10 Legends packs.", 850, 10, (x) => x.opened.legends ?? 0),
  cnt("Canton Favorite", "legends25", "Open 25 Legends packs.", 2200, 25, (x) => x.opened.legends ?? 0),
  cnt("Class of 2026", "classRs1", "Pull a new 2026 Rising Stars player.", 150, 1, (x) => class2026Of(x.cards, "rookie")),
  cnt("First-Round Haul", "classRs5", "Pull 5 different 2026 Rising Stars.", 850, 5, (x) => class2026Of(x.cards, "rookie")),
  cnt("Draft Board", "classRsAll", "Pull all " + CLASS_2026.rookie.length + " of the 2026 Rising Stars class.", 3350, CLASS_2026.rookie.length, (x) => class2026Of(x.cards, "rookie")),
  cnt("New Star", "classSt1", "Pull a new Stars class player.", 150, 1, (x) => class2026Of(x.cards, "stars")),
  cnt("Star Recruits", "classSt5", "Pull 5 different new Stars additions.", 850, 5, (x) => class2026Of(x.cards, "stars")),
  cnt("Star Class", "classStAll", "Pull all " + CLASS_2026.stars.length + " of the new Stars additions.", 2500, CLASS_2026.stars.length, (x) => class2026Of(x.cards, "stars")),
  cnt("New Legend", "classLg1", "Pull a new Legends addition.", 250, 1, (x) => class2026Of(x.cards, "legends")),
  cnt("Legend Class", "classLgAll", "Pull all 8 of the new Legends additions.", 3350, CLASS_2026.legends.length, (x) => class2026Of(x.cards, "legends")),
  cnt("New Rebirth ★", "newRb1", "Pull one of the new Rebirth chase 1/1s.", 2500, 1, (x) => newRbOwned(x.cards)),
  cnt("Rebirth Six ★", "newRbAll", "Pull all 6 of the new Rebirth chase 1/1s.", 5000, 6, (x) => newRbOwned(x.cards)),
];

const ATTRS: Record<string, string> = {
  QB: "Throw Power,Accuracy,Awareness,Speed", WR: "Speed,Catching,Route Running,Release", RB: "Speed,Acceleration,Agility,Carrying",
  TE: "Catching,Run Block,Speed,Awareness", OT: "Pass Block,Run Block,Strength,Awareness", DT: "Strength,Block Shed,Pursuit,Awareness",
  DE: "Pass Rush,Block Shed,Strength,Speed", LB: "Tackling,Coverage,Speed,Awareness", CB: "Coverage,Speed,Man Cover,Awareness", S: "Coverage,Tackling,Speed,Awareness",
};
// Card-back attributes come from the player's real position ratings (QBs show throw power and accuracy, linemen block ratings and so on); rarer cards add a share of the card's overall bump.
function gameAttrs(p: Player, r: RarityId): { label: string; value: number }[] {
  const ovr = overallOf(p, r), real = RATINGS[p.name], lift = ovr - ratingOf(p);
  return (ATTRS[p.pos] ?? "Speed,Strength,Awareness,Agility").split(",").map((label, i) => {
    const b = real?.[i + 1];
    const v = b !== undefined ? b + Math.round(lift * 0.6) : ovr + (hashStr(p.id + ":" + label + ":" + r) % 13) - 6 + (i === 0 ? 3 : 0);
    return { label, value: Math.max(25, Math.min(99, v)) };
  });
}

// Autograph: the player's name in a script font stack (first initial + last name, slanted, with a pen swash under it), drawn in SVG so it scales to any tile.
const SIG_FONT = "'Snell Roundhand','Savoye LET','Zapfino','Segoe Script','Lucida Handwriting','Bradley Hand','Apple Chancery','Brush Script MT',cursive";
function sigText(name: string): string {
  const parts = name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i, "").trim().split(/\s+/);
  const first = parts[0] ?? name;
  return parts.length > 1 ? first.charAt(0) + ". " + parts.slice(1).join(" ") : first;
}
function Signature(p: { name: string; ink: string; compact: boolean; blueInk?: boolean }): ReactNode {
  const text = sigText(p.name), h = hashStr(p.name);
  const tl = Math.min(176, 15 * text.length);
  const x0 = (200 - tl) / 2 + 6;
  const y0 = 47 + (h % 3), dip = 4 + ((h >>> 3) % 6);
  const swash = "M " + (x0 - 2) + " " + y0 + " C " + (x0 + tl * 0.3) + " " + (y0 + dip + 3) + ", " + (x0 + tl * 0.62) + " " + (y0 - dip) + ", " + (x0 + tl + 4) + " " + (y0 - 3);
  return (
    <svg viewBox="0 0 200 58" width="100%" height={p.compact ? 24 : p.blueInk ? 48 : 38} preserveAspectRatio="xMidYMid meet" style={{ display: "block", overflow: "visible" }} aria-hidden="true">
      <text x={p.blueInk ? 20 : x0} y="36" textLength={p.blueInk ? 166 : tl} lengthAdjust="spacingAndGlyphs" fontFamily={SIG_FONT} fontSize="36" fontStyle="italic" fill={p.ink} stroke={p.ink} strokeWidth="0.7" transform="rotate(-4 100 30) skewX(-10)">{text}</text>
      <path d={swash} fill="none" stroke={p.ink} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Original team emblem (generic shield / circle / hexagon in the team's two colors with its abbreviation). Not an official logo.
function lum(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
function TeamBadge(p: { team: Team; size: number }): ReactNode {
  const t = p.team;
  const i = Math.max(0, TEAMS.findIndex((x) => x.abbr === t.abbr));
  const shape = i % 3, deco = Math.floor(i / 3) % 3;
  const txt = lum(t.primary) > 0.62 ? "#101418" : "#ffffff";
  const inner = "translate(20 20) scale(0.8) translate(-20 -20)";
  const ring = "rgba(0,0,0,0.4)";
  return (
    <svg viewBox="0 0 40 40" width={p.size} height={p.size} style={{ display: "block", flexShrink: 0 }} aria-label={t.name + " emblem"} role="img">
      {shape === 0 ? <><path d="M20 1.5 L36.5 7 V21 C36.5 30.5 29 36.5 20 39 C11 36.5 3.5 30.5 3.5 21 V7 Z" fill={t.secondary} stroke={ring} strokeWidth="1" /><path d="M20 1.5 L36.5 7 V21 C36.5 30.5 29 36.5 20 39 C11 36.5 3.5 30.5 3.5 21 V7 Z" fill={t.primary} transform={inner} /></> : null}
      {shape === 1 ? <><circle cx="20" cy="20" r="18.5" fill={t.secondary} stroke={ring} strokeWidth="1" /><circle cx="20" cy="20" r="14.8" fill={t.primary} /></> : null}
      {shape === 2 ? <><polygon points="20,1.5 36,10.5 36,29.5 20,38.5 4,29.5 4,10.5" fill={t.secondary} stroke={ring} strokeWidth="1" /><polygon points="20,1.5 36,10.5 36,29.5 20,38.5 4,29.5 4,10.5" fill={t.primary} transform={inner} /></> : null}
      {deco === 0 ? <rect x="11" y="28" width="18" height="2.6" rx="1.3" fill={t.secondary} /> : null}
      {deco === 1 ? <polygon points="13,9 20,14 27,9 27,12 20,17 13,12" fill={t.secondary} /> : null}
      {deco === 2 ? <><circle cx="14" cy="29.5" r="1.6" fill={t.secondary} /><circle cx="20" cy="29.5" r="1.6" fill={t.secondary} /><circle cx="26" cy="29.5" r="1.6" fill={t.secondary} /></> : null}
      <text x="20" y={deco === 1 ? 26 : 24} textAnchor="middle" fontSize={t.abbr.length > 2 ? 10.5 : 12.5} fontWeight="900" fontFamily="Arial, Helvetica, sans-serif" fill={txt} stroke={txt === "#ffffff" ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.25)"} strokeWidth="0.6" paintOrder="stroke">{t.abbr}</text>
    </svg>
  );
}

function formatOddsPct(n: number): string {
  if (n > 0 && n < 0.01) {
    const digits = Math.min(12, Math.ceil(-Math.log10(n)) + 1);
    return Number(n.toPrecision(2)).toFixed(digits).replace(/0+$/, "").replace(/[.]$/, "") + "%";
  }
  return formatPct(n);
}
function formatPct(n: number): string {
  if (n >= 10) { const r = Math.round(n * 10) / 10; return (Number.isInteger(r) ? String(r) : r.toFixed(1)) + "%"; }
  if (n > 0 && n < 0.01) return "<0.01%";
  const r = Math.round(n * 100) / 100;
  return (Number.isInteger(r) ? String(r) : String(r)) + "%";
}

let cardSeq = 0;
function pickOne<T>(a: T[]): T | undefined { return a.length ? a[Math.floor(Math.random() * a.length)] : undefined; }
function makeDrawn(player: Player, rarity: RarityId, packId: PackId, via?: PackId): Card {
  cardSeq += 1;
  const c: Card = { uid: "c" + cardSeq + "-" + Date.now().toString(36), playerId: player.id, rarity, packId, seq: cardSeq };
  if (via && via !== packId) c.via = via;
  if (isRebirthPack(sourceOf(c))) c.dyn = Math.min(10, dynastyTier());
  if (rarity === "black") c.sn = 1 + Math.floor(Math.random() * 10);
  if (rarity === "techno") c.ts = Math.floor(Math.random() * 3) as TechnoStyle;
  if (rarity === "super") {
    c.pc = isPotwChaseCard(c) ? 1 : 0;
    if (c.pc === 1 && !ORIGINAL_POTW_CHASE_IDS.has(c.playerId)) {
      let anchor = potwAnchors.get(c.playerId);
      if (anchor === undefined) { anchor = marketMult(player.name); potwAnchors.set(c.playerId, anchor); }
      c.pa = anchor;
    }
  }
  return c;
}
let cumulativePlayerCache = new Map<string, { pool: Player[]; cumulative: number[] }>();
let cumulativePlayerContext: unknown[] = [];
function cachedPaidPlayer(pool: Player[], id: PackId, r: RarityId): Player | undefined {
  if (pool.length === 0) return undefined;
  const day = marketDay(), coin = liveBoosts.coinSells > 0, season = seasonOf();
  if (cumulativePlayerContext[0] !== liveMarket || cumulativePlayerContext[1] !== day || cumulativePlayerContext[2] !== coin || cumulativePlayerContext[3] !== liveRebirth || cumulativePlayerContext[4] !== season) {
    cumulativePlayerCache = new Map();
    cumulativePlayerContext = [liveMarket, day, coin, liveRebirth, season];
  }
  const key = id + "|" + r;
  let entry = cumulativePlayerCache.get(key);
  // Some seasonal pools are rebuilt as new arrays; compare their members before rebuilding.
  if (!entry || entry.pool.length !== pool.length) {
    const cumulative: number[] = [];
    let total = 0;
    for (const p of pool) { total += playerDrawWeight(p, id, r); cumulative.push(total); }
    entry = { pool, cumulative };
    cumulativePlayerCache.set(key, entry);
  }
  const cumulative = entry.cumulative;
  const total = cumulative[cumulative.length - 1];
  const roll = Math.random() * total;
  let lo = 0, hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (roll < cumulative[mid]) hi = mid;
    else lo = mid + 1;
  }
  return pool[lo];
}

function chaseWindowTenths(id: PackId): number {
  const key = isRebirthPack(id) ? "dyn" + Math.min(10, dynastyTier()) : id === "season" ? (CHASE_WINDOW_TENTHS["season-" + seasonOf()] !== undefined ? "season-" + seasonOf() : "season") : id;
  return CHASE_WINDOW_TENTHS[key] ?? packTenthsBeforeTechno(id, "super");
}

function drawCard(packId: PackId, takenSuper: Set<string>, boost?: { luck?: boolean; chase?: boolean; suppressChase?: boolean }): Card {
  const roll = Math.pow(Math.random(), boost?.luck ? LUCK_ROLL : 1) * 1000;
  const normalChaseShare = previousChaseShareOf(packId);
  const chaseShare = boost?.chase ? Math.min(1, normalChaseShare * CHASE_BOOST_SHARE / CHASE_SHARE) : normalChaseShare;
  let acc = 0;
  let rarity: RarityId = "base";
  // Preserve the original chase interval under Luck Boost. Non-chase results become common cards.
  const common = technoCommon(packId), techno = technoTenths(packId);
  const removedSuper = Math.max(0, chaseWindowTenths(packId) - packTenthsBeforeTechno(packId, "super"));
  for (const r of RARITIES) {
    if (r.id === "techno") continue;
    acc += packTenthsBeforeTechno(packId, r.id) + (r.id === "super" ? removedSuper : r.id === common ? -removedSuper : 0);
    if (roll < acc) {
      rarity = r.id === common && roll >= acc - techno ? "techno" : r.id;
      break;
    }
  }
  if (packId === "free") {
    if (rarity === "super") {
      const { chase, reg } = freeSuperPools(takenSuper);
      let pull: FreePull | undefined;
      const chaseRoll = chase.length > 0 && (reg.length === 0 || Math.random() < chaseShare);
      if (chaseRoll && (!boost?.suppressChase || Math.random() < 0.02)) pull = pickOne(chase);
      if (pull) { takenSuper.add(pull.player.id); return makeDrawn(pull.player, "super", "free", pull.via); }
      rarity = common;
    }
    let pulls = drawsForFree(rarity);
    if (pulls.length === 0) { rarity = "base"; pulls = drawsForFree("base"); }
    const pull = weightedPick(pulls, (x) => potwWeight(x.player)) ?? { player: PLAYERS[0] as Player, via: "standard" as PackId };
    return makeDrawn(pull.player, rookieAutoOf(pull.player, rarity, "free"), "free", pull.via);
  }
  const all = poolOf(packId);
  let pool = all;
  let greenWeighted = packId === "potw";
  let unweightedChase = false;
  if (rarity === "potw") {
    pool = POTW_PLAYERS;
    const original = originalPackTenths(packId, "potw");
    const extra = packTenths(packId, "potw") - original;
    if (extra > 0 && Math.random() < extra / (original + extra)) pool = eligiblePotwPlayers(packId);
    greenWeighted = true;
  }
  else if (rarity === "rauto" && directRookieAuto(packId)) { pool = directRookiePlayers(); }
  else if (INSERT_POOL[rarity]) { pool = rpool(packId, rarity); if (pool.length === 0) { rarity = "base"; pool = all; } }
  if (rarity === "super") {
    // Only available ★ Chase 1/1s can drop in this slot. Other results become common cards.
    const chaseHeld = isRebirthPack(packId) ? liveHeldRebirthChase : takenSuper;
    const chase = chaseDraw(packId).filter((p) => !(chaseHeld.has(p.id) || (isRebirthPack(packId) && POTW_CHASE_IDS.has(p.id) && takenSuper.has(p.id))));
    const regAvailable = all.some((p) => !takenSuper.has(p.id) && !CHASE_IDS.has(p.id) && !LEGACY_HOME_CHASE_IDS.has(p.id) && !(isRebirthPack(packId) && (RB_CHASE_IDS.has(p.id) || LEGACY_RB_CHASE_IDS.has(p.id))));
    const chaseRoll = chase.length > 0 && (!regAvailable || Math.random() < chaseShare);
    if (chaseRoll && (!boost?.suppressChase || Math.random() < 0.02)) { pool = chase; unweightedChase = true; }
    else { rarity = common; pool = rpool(packId, common); }
  }
  const player = (((!greenWeighted || (packId === "potw" && rarity !== "potw")) && !unweightedChase && rarity !== "super" ? cachedPaidPlayer(pool, packId, rarity) : weightedPick(pool, (p) => greenWeighted || unweightedChase ? 1 : playerDrawWeight(p, packId, rarity))) ?? all[0]) as Player;
  if (rarity === "super") takenSuper.add(player.id);
  return makeDrawn(player, rookieAutoOf(player, rarity, packId), packId);
}

// ---- persistence (localStorage with in-memory fallback) ----
const SAVE_KEY = "gl-legends-2026-v2";
const zeroCounts = (): Record<PackId, number> => ({ rookie: 0, stars: 0, legends: 0, standard: 0, potw: 0, boom: 0, season: 0, free: 0, rb1: 0, rb2: 0, rb3: 0 });
const defaultMeta = (): Meta => ({ daily: "", dailyN: 0, sets: [], ach: [], seasonDay: "", seasonN: 0, dealDay: "", dealN: 0 });
const localDay = (d: Date = new Date()): string => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function shopHeld(id: ShopItem["id"], b: Boosts, now = Date.now()): number {
  if (id === "luck") return b.luckPacks;
  if (id === "chase") return b.chasePacks;
  if (id === "coin") return b.coinSells;
  if (id === "skip") return b.freeSkips;
  return b.seasonBonusDay === localDay(new Date(now)) ? b.seasonBonus : 0;
}
function applyShopBuy(id: ShopItem["id"], b: Boosts, now = Date.now()): Boosts {
  const next = { ...b };
  const today = localDay(new Date(now));
  if (id === "luck") next.luckPacks = Math.min(SHOP_CAP.luck, next.luckPacks + 8);
  else if (id === "chase") next.chasePacks = Math.min(SHOP_CAP.chase, next.chasePacks + 8);
  else if (id === "coin") next.coinSells = Math.min(SHOP_CAP.coin, next.coinSells + 20);
  else if (id === "skip") next.freeSkips = Math.min(SHOP_CAP.skip, next.freeSkips + 1);
  else {
    if (next.seasonBonusDay !== today) { next.seasonBonusDay = today; next.seasonBonus = 0; }
    next.seasonBonus = Math.min(SHOP_CAP.season, next.seasonBonus + 3);
  }
  return next;
}
// Legacy portfolio holdings. Missing or malformed entries (old saves, old backup codes) load as an empty portfolio.
function loadPortfolio(raw: unknown): Portfolio {
  const out: Portfolio = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const shares = Number(o.shares), cost = Number(o.cost);
    if (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(cost) || cost < 0) continue;
    if (k === "__proto__") continue;
    out[k] = { shares, cost: Math.round(cost) };
  }
  return out;
}
function loadLifeStats(raw: unknown, seedBoosts?: Boosts): LifeStats {
  const d = defaultLifeStats();
  const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const bag = (v: unknown): Record<ShopId, number> => {
    const o = v && typeof v === "object" ? v as Record<string, unknown> : {};
    const out = zeroShopN();
    for (const id of SHOP_IDS) out[id] = n(o[id]);
    return out;
  };
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    const rawDc = o.dc && typeof o.dc === "object" ? o.dc as Record<string, unknown> : {};
    const claimed = Array.isArray(rawDc.claimed) ? (rawDc.claimed as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 20) : [];
    const dc: DailyState = { day: typeof rawDc.day === "string" ? rawDc.day : "", packs: n(rawDc.packs), soldUp: n(rawDc.soldUp), sells: n(rawDc.sells), rares: n(rawDc.rares), trades: n(rawDc.trades), upgrades: n(rawDc.upgrades), claimed };
    return { shopBuys: n(o.shopBuys), shopSpent: n(o.shopSpent), shopBought: bag(o.shopBought), boostUsed: bag(o.boostUsed), multi20: n(o.multi20), soldUp: n(o.soldUp), trades: n(o.trades), upgrades: n(o.upgrades), dc };
  }
  if (seedBoosts) {
    for (const id of SHOP_IDS) if (shopHeld(id, seedBoosts) > 0) { d.shopBought[id] = 1; d.shopBuys += 1; }
  }
  return d;
}
function loadMeta(raw: unknown): Meta {
  const m = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  let daily = typeof m.daily === "string" ? m.daily : "";
  // Old daily-pack saves stored a YYYY-MM-DD claim date. Turn "claimed today" into a timestamp so the 5-minute cooldown can start; older dates are already expired.
  if (/^\d{4}-\d{2}-\d{2}$/.test(daily)) daily = daily === localDay() ? String(Date.now()) : "";
  const seasonDay = typeof m.seasonDay === "string" ? m.seasonDay : "";
  const seasonN = typeof m.seasonN === "number" && m.seasonN >= 0 ? Math.floor(m.seasonN) : 0;
  const dealDay = typeof m.dealDay === "string" ? m.dealDay : "";
  const dealN = typeof m.dealN === "number" && m.dealN >= 0 ? Math.floor(m.dealN) : 0;
  return { daily, dailyN: typeof m.dailyN === "number" && m.dailyN >= 0 ? Math.floor(m.dailyN) : 0, sets: strs(m.sets), ach: strs(m.ach), seasonDay, seasonN, dealDay, dealN };
}
const isPack = (v: unknown): v is PackId => v === "rookie" || v === "stars" || v === "legends" || v === "standard" || v === "potw" || v === "boom" || v === "season" || v === "free" || v === "rb1" || v === "rb2" || v === "rb3";
const isRarity = (v: unknown): v is RarityId => typeof v === "string" && v in RB;
const normKey = (v: string): string => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
function parsePackFilter(v: unknown): PackId | "ALL" {
  if (typeof v !== "string" || !v.trim()) return "ALL";
  const k = normKey(v);
  if (k === "all" || k === "allpacks") return "ALL";
  const aliases: Record<string, PackId> = {
    rookie: "rookie", rookiepack: "rookie", risingstars: "rookie", risingstarspack: "rookie", risingstar: "rookie",
    stars: "stars", starspack: "stars",
    legends: "legends", legendspack: "legends",
    standard: "standard", standardpack: "standard",
    season: "season", seasonpack: "season",
    potw: "potw", playeroftheweek: "potw", playeroftheweekpack: "potw",
    boom: "boom", boomorbust: "boom", boomorbustpack: "boom", bust: "boom",
    free: "free", freepack: "free", cooldown: "free", dailypack: "free",
    rb1: "rb1", awakening: "rb1", awakeningpack: "rb1", rebirth1: "rb1", rebirthone: "rb1",
    rb2: "rb2", dynasty: "rb2", dynastypack: "rb2", rebirth5: "rb2",
    rb3: "rb3", legacy: "rb3", legacydynasty: "rb3", legacydynastypack: "rb3", ascension: "rb3", ascensionpack: "rb3", rebirth6: "rb3",
  };
  return aliases[k] ?? (isPack(v) ? v : "ALL");
}
function parseTeamFilter(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) return "ALL";
  const k = normKey(v);
  if (k === "all" || k === "allteams") return "ALL";
  return TEAMS.some((t) => t.abbr === v) ? v : "ALL";
}
function parseRarityFilter(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) return "ALL";
  const k = normKey(v);
  if (k === "all" || k === "allrarities") return "ALL";
  return isRarity(v) ? v : "ALL";
}
function asPackId(v: unknown, fallback?: PackId): PackId | null {
  if (typeof v === "string") {
    const p = parsePackFilter(v);
    if (p !== "ALL") return p;
  }
  return fallback && isPack(fallback) ? fallback : null;
}
const defaultSave = (): Save => ({ v: 2, collection: [], openedCounts: zeroCounts(), soundOn: true, cardSeq: 0, readyPack: null, balance: START_BAL, pulls: {}, supers: [], locked: true, meta: defaultMeta(), rebirth: 0, bestPull: null, bestCollection: 0, boosts: defaultBoosts(), stats: defaultLifeStats(), portfolio: {} });
function saveScore(s: Save): number {
  let packs = 0, pullN = 0;
  for (const id of PIDS) packs += s.openedCounts[id] ?? 0;
  for (const k of Object.keys(s.pulls)) pullN += s.pulls[k] ?? 0;
  return packs * 1e7 + s.collection.length * 1e4 + pullN * 100 + s.cardSeq + s.meta.sets.length * 20 + s.meta.ach.length + s.meta.dailyN;
}
function markSavedCard(c: Card, stored?: unknown, anchor?: unknown): Card {
  if (c.rarity !== "super") { delete c.pc; return c; }
  if (stored === 1 && !otherFixedChase(c.playerId)) {
    c.pc = 1;
    rememberPotwChase(c.playerId);
    if (validPotwAnchor(anchor)) {
      c.pa = anchor;
      if (!potwAnchors.has(c.playerId)) potwAnchors.set(c.playerId, anchor);
    }
  } else if (stored === 0) {
    c.pc = ORIGINAL_POTW_CHASE_IDS.has(c.playerId) ? 1 : 0;
  } else {
    // Saves from before 2.82.00 used only the original POTW chase trio.
    c.pc = ORIGINAL_POTW_CHASE_IDS.has(c.playerId) ? 1 : 0;
  }
  return c;
}
function compactOf(s: Save): Record<string, unknown> {
  return { v: 2, c: s.collection.map((x) => {
    const extra: unknown[] = x.rarity === "techno" && validTechnoStyle(x.ts) ? [x.dyn ?? null, null, x.ts] : x.sn !== undefined ? [x.dyn ?? null, x.sn] : x.dyn !== undefined ? [x.dyn] : [];
    if (x.rarity === "super") {
      const marked = x.pc !== undefined ? x : { ...x };
      if (marked.pc === undefined) markSavedCard(marked);
      while (extra.length < 3) extra.push(null);
      extra.push(marked.pc);
      if (marked.pc === 1 && validPotwAnchor(marked.pa)) extra.push(marked.pa);
    }
    return [x.uid, x.playerId, x.rarity, x.packId, x.seq, x.via ?? null, ...extra];
  }), o: s.openedCounts, s: s.soundOn ? 1 : 0, q: s.cardSeq, b: s.balance, p: s.pulls, u: s.supers, l: s.locked ? 1 : 0, m: s.meta, rb: s.rebirth, bp: s.bestPull, bc: s.bestCollection, bo: s.boosts, st: s.stats, pf: s.portfolio ?? {}, ...(s.stockRefund !== undefined ? { sr: s.stockRefund } : {}) };
}
function inflateRow(raw: string): Record<string, unknown> | null {
  try {
    const json = decodeBackup(raw);
    return json ? JSON.parse(json) as Record<string, unknown> : null;
  } catch { return null; }
}
const RAY_LEGENDS = PLAYERS.find((p) => p.name === "Ray Lewis" && p.packId === "legends");
const retiredChaseNames = new Set(["Johnny Unitas", "Joe Montana"]);
const isRetiredLegendChase = (playerId: string, rarity: RarityId): boolean => {
  if (rarity !== "super") return false;
  const name = PBYID[playerId]?.name;
  return (name != null && retiredChaseNames.has(name)) || playerId.endsWith("-Johnny Unitas") || playerId.endsWith("-Joe Montana");
};
function remapRetiredChaseId(playerId: string, rarity: RarityId): string {
  return RAY_LEGENDS && isRetiredLegendChase(playerId, rarity) ? RAY_LEGENDS.id : playerId;
}
function remapRetiredChaseCard(c: Card): Card {
  if (!RAY_LEGENDS || !isRetiredLegendChase(c.playerId, c.rarity)) return c;
  return { ...c, playerId: RAY_LEGENDS.id };
}
function loadSave(override?: string): Save {
  try {
    if (override === undefined && typeof window === "undefined") return defaultSave();
    const raw = override ?? readSaved();
    if (!raw) return defaultSave();
    const row = inflateRow(raw);
    if (!row || (row.v !== 2 && row.v !== 1 && !Array.isArray(row.collection))) return defaultSave();
    const collection: Card[] = [];
    if (Array.isArray(row.collection)) {
      for (const it of row.collection as Record<string, unknown>[]) {
        if (!it || typeof it.uid !== "string" || typeof it.playerId !== "string" || !PBYID[it.playerId] || !isRarity(it.rarity)) continue;
        const packId = asPackId(it.packId, PBYID[it.playerId]?.packId === "season" ? "season" : PBYID[it.playerId]?.packId);
        if (!packId) continue;
        const via = asPackId(it.via);
        collection.push(markSavedCard(remapRetiredChaseCard({ uid: it.uid, playerId: it.playerId, rarity: it.rarity, packId, seq: typeof it.seq === "number" ? it.seq : collection.length + 1, ...(via && via !== packId ? { via } : {}), ...(validDynTier(it.dyn) ? { dyn: it.dyn } : {}), ...(typeof it.sn === "number" && it.sn >= 1 && it.sn <= 10 ? { sn: Math.floor(it.sn) } : {}), ...(it.rarity === "techno" && validTechnoStyle(it.ts) ? { ts: it.ts } : {}) }), it.pc, it.pa));
      }
    }
    const oc = zeroCounts();
    const rc = (row.openedCounts ?? {}) as Record<string, unknown>;
    for (const id of PIDS) { const n = rc[id]; if (typeof n === "number" && n >= 0) oc[id] = Math.floor(n); }
    const rp = row.readyPack as Record<string, unknown> | null;
    const seq = Math.max(typeof row.cardSeq === "number" ? row.cardSeq : 0, collection.reduce((m, c) => Math.max(m, c.seq), 0));
    if (seq > cardSeq) cardSeq = seq;
    const pulls: Record<string, number> = {};
    const rawPulls = row.pulls as Record<string, unknown> | undefined;
    if (rawPulls && typeof rawPulls === "object") { for (const k of Object.keys(rawPulls)) { const n = rawPulls[k]; if (typeof n === "number" && n >= 0) pulls[k] = Math.floor(n); } }
    else { for (const c of collection) { const k = c.packId + "|" + c.rarity; pulls[k] = (pulls[k] ?? 0) + 1; } }
    const sup = new Set<string>(collection.filter((c) => c.rarity === "super").map((c) => c.playerId));
    if (Array.isArray(row.supers)) { for (const s of row.supers as unknown[]) { if (typeof s === "string") { const id = remapRetiredChaseId(s, "super"); if (PBYID[id]) sup.add(id); } } }
    const balance = typeof row.balance === "number" && row.balance >= 0 ? Math.round(row.balance) : START_BAL;
    const readyPack = rp && isPack(rp.packId) && rp.packId !== "free" ? { packId: rp.packId } : null;
    const meta = mergeSeasonMeta(mergeFreeMeta(loadMeta(row.meta)));
    let rebirth: number;
    if (typeof row.rebirth === "number" && row.rebirth >= 0) rebirth = Math.floor(row.rebirth);
    else rebirth = inferRebirth(oc, collection, readyPack);
    setLiveRebirth(rebirth);
    const colVal = collection.reduce((n, c) => n + cardVal(c), 0);
    let bestCollection = typeof row.bestCollection === "number" && row.bestCollection >= 0 ? Math.round(row.bestCollection) : 0;
    if (bestCollection < colVal) bestCollection = colVal;
    let bestPull = parseBestPull(row.bestPull);
    if (bestPull && isRetiredLegendChase(bestPull.playerId, bestPull.rarity) && RAY_LEGENDS) {
      bestPull = { ...bestPull, name: RAY_LEGENDS.name, playerId: RAY_LEGENDS.id };
    }
    if (bestPull && bestPull.playerId && PBYID[bestPull.playerId] && isRarity(bestPull.rarity)) {
      const held: Card = { uid: "bp", playerId: bestPull.playerId, rarity: bestPull.rarity, packId: bestPull.packId, seq: 0 };
      if (isChaseCard(held)) bestPull = { ...bestPull, value: cardVal(held) };
    }
    if (collection.length > 0) {
      const top = collection.reduce((a, b) => cardVal(b) > cardVal(a) ? b : a);
      const topVal = cardVal(top);
      if (!bestPull) bestPull = { name: playerOf(top.playerId).name, value: topVal, packId: top.packId, date: "", rarity: top.rarity, playerId: top.playerId };
      else if (topVal > bestPull.value) {
        bestPull = bestPull.playerId === top.playerId && bestPull.rarity === top.rarity
          ? { ...bestPull, value: topVal }
          : { name: playerOf(top.playerId).name, value: topVal, packId: top.packId, date: "", rarity: top.rarity, playerId: top.playerId };
      }
    }
    setLiveHeldRebirthChase(collection.filter(isRebirthChaseCard).map((c) => c.playerId));
    const boosts = loadBoosts(row.boosts);
    setLiveBoosts(boosts);
    const stats = loadLifeStats(row.stats, boosts);
    const refunded = typeof row.stockRefund === "number" && Number.isFinite(row.stockRefund) && row.stockRefund >= 0;
    const portfolio = refunded ? {} : loadPortfolio(row.portfolio);
    return { v: 2, collection, openedCounts: oc, soundOn: row.soundOn !== false, cardSeq: seq, readyPack: readyPack?.packId === "potw" ? null : readyPack, balance, pulls, supers: Array.from(sup), locked: row.locked !== false, meta, rebirth, bestPull, bestCollection, boosts, stats, portfolio, ...(refunded ? { stockRefund: Math.floor(row.stockRefund as number) } : {}) };
  } catch { return defaultSave(); }
}
function parseBestPull(raw: unknown): BestPull | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.name !== "string" || typeof o.value !== "number" || !isPack(o.packId) || typeof o.rarity !== "string" || !isRarity(o.rarity)) return null;
  return { name: o.name, value: Math.round(o.value), packId: o.packId, date: typeof o.date === "string" ? o.date : "", rarity: o.rarity, playerId: typeof o.playerId === "string" ? o.playerId : "" };
}
function nextBests(prev: { bestPull: BestPull | null; bestCollection: number }, cards: Card[], nextCol: Card[], at: Date = new Date()): { bestPull: BestPull | null; bestCollection: number } {
  let bp = prev.bestPull;
  for (const c of cards) {
    const v = cardVal(c);
    if (!bp || v > bp.value) bp = { name: playerOf(c.playerId).name, value: v, packId: c.packId, date: formatLongDate(at), rarity: c.rarity, playerId: c.playerId };
  }
  const bv = nextCol.reduce((n, c) => n + cardVal(c), 0);
  return { bestPull: bp, bestCollection: Math.max(prev.bestCollection, bv) };
}
// ---- persistence chain: localStorage, sessionStorage, IndexedDB, small cookie, window.name ----
// The canvas kit has no storage hook, so this probes each browser mechanism at runtime and writes to every one that works.
type StoreName = "local" | "session" | "idb" | "cookie" | "name";
let lastStores: StoreName[] = [];
let lastErr = "";
let idbOk = false;
const errName = (e: unknown): string => (e instanceof Error ? e.name : "error");
const toUrl = (c: string): string => c.slice(4).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromUrl = (u: string): string => { let b = u.replace(/-/g, "+").replace(/_/g, "/"); while (b.length % 4) b += "="; return "GL2:" + b; };

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open("gl-legends", 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore("s"); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => rej(new Error("blocked"));
    } catch (e) { rej(e); }
  });
}
// IndexedDB is read before the first allowed autosave. idbPut also refuses to overwrite a richer save unless force is set.
let idbBoot: Promise<string | null> | null = null;
function idbBootRead(): Promise<string | null> { if (!idbBoot) idbBoot = idbGet(); return idbBoot; }
function idbPut(json: string, force = false): Promise<boolean> {
  return idbBootRead().then((existing) => {
    if (!force && existing) {
      const incoming = loadSave(json), held = loadSave(existing);
      if (saveScore(incoming) < saveScore(held)) { idbOk = true; return true; }
    }
    return idbOpen().then((db) => new Promise<boolean>((res) => {
      const tx = db.transaction("s", "readwrite");
      tx.objectStore("s").put(json, SAVE_KEY);
      tx.oncomplete = () => { idbOk = true; db.close(); res(true); };
      tx.onerror = () => { idbOk = false; db.close(); res(false); };
    }));
  }).catch(() => { idbOk = false; return false; });
}
function idbGet(): Promise<string | null> {
  return idbOpen().then((db) => new Promise<string | null>((res) => {
    const rq = db.transaction("s", "readonly").objectStore("s").get(SAVE_KEY);
    rq.onsuccess = () => { db.close(); res(typeof rq.result === "string" ? rq.result : null); };
    rq.onerror = () => { db.close(); res(null); };
  })).catch(() => null);
}
// Cookies ride along on requests, so only a small save (4 KB or less) goes in one.
function cookieRead(): string | null {
  try {
    const jar = document.cookie;
    const m = jar.match(/(?:^|; )gl2n=(\d+)/);
    if (!m) return null;
    let out = "";
    for (let i = 0; i < Number(m[1]); i++) { const mm = jar.match(new RegExp("(?:^|; )gl2c" + i + "=([^;]*)")); if (!mm) return null; out += mm[1] ?? ""; }
    return out ? fromUrl(out) : null;
  } catch { return null; }
}
function cookieClear(): void {
  try {
    const attrs = "; path=/; max-age=0";
    document.cookie = "gl2n=" + attrs;
    for (let i = 0; i < 3; i++) document.cookie = "gl2c" + i + "=" + attrs;
  } catch { /* ignore */ }
}
function cookieWrite(code: string): boolean {
  try {
    const u = toUrl(code);
    // A too-big write must clear any older, smaller cookie so a stale empty save can't shadow IndexedDB or localStorage on the next load.
    if (u.length > 4000) { cookieClear(); return false; }
    const attrs = "; path=/; max-age=31536000; SameSite=Lax";
    const n = Math.ceil(u.length / 2000);
    for (let i = 0; i < n; i++) document.cookie = "gl2c" + i + "=" + u.slice(i * 2000, (i + 1) * 2000) + attrs;
    document.cookie = "gl2n=" + n + attrs;
    for (let i = n; i < 3; i++) document.cookie = "gl2c" + i + "=; path=/; max-age=0";
    return cookieRead() === code;
  } catch { return false; }
}
let memRaw: string | null = null;
let memSave: Save | null = null;
let lastIdbWrite: Promise<boolean> = Promise.resolve(false);
function readSaved(): string | null {
  const raws: string[] = [];
  const add = (v: string | null | undefined): void => { if (v) raws.push(v); };
  try { add(window.localStorage.getItem(SAVE_KEY)); } catch { /* blocked */ }
  try { add(window.sessionStorage.getItem(SAVE_KEY)); } catch { /* blocked */ }
  add(cookieRead());
  try { if (window.name.startsWith("GLN:")) add(window.name.slice(4)); } catch { /* ignore */ }
  add(memRaw);
  if (raws.length === 0) return null;
  let best: Save | null = null;
  for (const raw of raws) {
    const s = loadSave(raw);
    if (!best || saveScore(s) > saveScore(best) || (saveScore(s) === saveScore(best) && migratedOverStale(s, best))) best = s;
  }
  return best ? JSON.stringify(best) : null;
}
/** Writes to every mechanism that works. True when at least one durable one (local, IndexedDB, cookie) took it. Pass force to allow an explicit reset to overwrite a richer save. */
function writeSave(s: Save, force = false): boolean {
  persistFreeAt(lastFreeAt(s.meta.daily));
  if (!force && memSave && saveScore(s) < saveScore(memSave)) return lastStores.some((x) => x === "local" || x === "idb" || x === "cookie") || idbOk;
  const ok: StoreName[] = [];
  lastErr = "";
  let compact = "";
  let code = "";
  try { compact = JSON.stringify(compactOf(s)); code = encodeBackup(s); memRaw = JSON.stringify(s); memSave = s; } catch { return false; }
  const put = (store: Storage, name: StoreName): void => {
    try { store.setItem(SAVE_KEY, compact); ok.push(name); } catch (e) {
      try { store.setItem(SAVE_KEY, memRaw ?? compact); ok.push(name); } catch (e2) { if (!lastErr) lastErr = errName(e2); }
    }
  };
  try { put(window.localStorage, "local"); } catch (e) { lastErr = errName(e); }
  try { put(window.sessionStorage, "session"); } catch (e) { if (!lastErr) lastErr = errName(e); }
  lastIdbWrite = idbPut(compact, force);
  if (idbOk) ok.push("idb");
  if (cookieWrite(code)) ok.push("cookie");
  try { window.name = "GLN:" + code; if (window.name === "GLN:" + code) ok.push("name"); } catch { /* ignore */ }
  lastStores = ok;
  return ok.some((x) => x === "local" || x === "idb" || x === "cookie") || idbOk;
}
function idbDelete(): Promise<boolean> {
  return idbOpen().then((db) => new Promise<boolean>((res) => {
    const tx = db.transaction("s", "readwrite");
    tx.objectStore("s").delete(SAVE_KEY);
    tx.oncomplete = () => { db.close(); res(true); };
    tx.onerror = () => { db.close(); res(false); };
  })).catch(() => false);
}
/** Drops every in-memory and durable copy of the save, plus free/season side stamps, so a richer leftover cannot win on the next load. */
function clearProgressStores(): void {
  memFreeAt = 0;
  freeClaimArmed = false;
  memSeasonDay = "";
  memSeasonN = 0;
  memSeasonAt = 0;
  seasonClaimArmed = 0;
  memRaw = null;
  memSave = null;
  idbBoot = Promise.resolve(null);
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { store.removeItem(SAVE_KEY); store.removeItem(FREE_AT_KEY); store.removeItem(SEASON_DAY_KEY); } catch { /* blocked */ }
  }
  cookieClear();
  try { if (window.name.startsWith("GLN:")) window.name = ""; } catch { /* ignore */ }
}
function forgetMemorySaves(): void {
  memRaw = null;
  memSave = null;
  idbBoot = Promise.resolve(null);
}
function wipeAllProgress(fresh: Save = defaultSave()): Promise<boolean> {
  clearProgressStores();
  return idbDelete().then(() => {
    idbBoot = Promise.resolve(null);
    const ok = writeSave(fresh, true);
    return lastIdbWrite.then((idb) => ok || idb);
  });
}
function legacyCopy(text: string): boolean {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch { return false; }
}
function askStorageAccess(): Promise<boolean> {
  try {
    const d = document as Document & { requestStorageAccess?: () => Promise<void> };
    if (typeof d.requestStorageAccess !== "function") return Promise.resolve(false);
    return d.requestStorageAccess().then(() => true).catch(() => false);
  } catch { return Promise.resolve(false); }
}

// ---- backup code: compact base64 of the save ----
function scrubBackup(code: string): string {
  let t = code.replace(/[\u200B-\u200D\uFEFF\u00AD\u2060\u180E]/g, "").replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u201F\u2033]/g, "\"").trim();
  while ((t.startsWith("\"") && t.endsWith("\"")) || (t.startsWith("'") && t.endsWith("'"))) t = t.slice(1, -1).trim();
  return t;
}
function fromB64(s: string): string | null {
  try {
    let b = s.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    const bin = atob(b);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch { return null; }
}
function fullFromRow(c: Record<string, unknown>): string | null {
  if (!c || typeof c !== "object") return null;
  if ((c.v === 2 || c.v === 1) && Array.isArray(c.c) && !Array.isArray(c.collection)) {
    const rows = (c.c as unknown[][]).map((a) => ({ uid: a[0], playerId: a[1], rarity: a[2], packId: a[3], seq: a[4], via: a[5], ...(a[6] !== undefined && a[6] !== null ? { dyn: a[6] } : {}), ...(typeof a[7] === "number" ? { sn: a[7] } : {}), ...(a[2] === "techno" && validTechnoStyle(a[8]) ? { ts: a[8] } : {}), ...(a[2] === "super" && (a[9] === 0 || a[9] === 1) ? { pc: a[9] } : {}), ...(a[2] === "super" && validPotwAnchor(a[10]) ? { pa: a[10] } : {}) }));
    return JSON.stringify({ v: 2, collection: rows, openedCounts: c.o, soundOn: c.s !== 0, cardSeq: c.q, balance: c.b, pulls: c.p, supers: c.u, locked: c.l !== 0, readyPack: null, meta: c.m, rebirth: c.rb, bestPull: c.bp, bestCollection: c.bc, boosts: c.bo, stats: c.st, portfolio: c.pf, ...(c.sr !== undefined ? { stockRefund: c.sr } : {}) });
  }
  if (c.v === 2 || c.v === 1 || Array.isArray(c.collection)) return JSON.stringify(c);
  return null;
}
function encodeBackup(s: Save): string {
  const bytes = new TextEncoder().encode(JSON.stringify(compactOf(s)));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ?? 0);
  return "GL2:" + btoa(bin);
}
function decodeBackup(code: string): string | null {
  try {
    let t = scrubBackup(code);
    if (/^gl2:/i.test(t)) t = t.slice(4).trim();
    const text = t.startsWith("{") ? t : fromB64(t);
    if (!text) return null;
    return fullFromRow(JSON.parse(text) as Record<string, unknown>);
  } catch { return null; }
}
const timeStr = (t: number): string => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

type TeamMotif = "star" | "bolt" | "wave" | "wing" | "burst";
function teamMotifOf(abbr: string): TeamMotif {
  return abbr === "DAL" ? "star" : abbr === "LAC" ? "bolt" : abbr === "MIA" ? "wave" : abbr === "PHI" ? "wing" : "burst";
}

// ---- effects ----
const SPARK = ["#ffd24a", "#fff6d0", "#ff4d6d", "#3dc6ff", "#3dff8a", "#c44dff", "#ffffff"];
const SILVER = ["#f4f8ff", "#c8d4e0", "#9aabb8", "#ffffff", "#dce6f0"];
const GOLDP = ["#ffe27a", "#fff6c8", "#ffbf3a", "#ffffff", "#e09a16"];
const PUFF = ["#ffffff", "#f7f4ea", "#ece7dc"];
const ABS: CSSProperties = { position: "absolute", pointerEvents: "none" };

function Burst(p: { kind: "spark" | "confetti" | "puff"; seed: string; count: number; colors?: string[] }): ReactNode {
  const reduce = rm(), s = hashStr(p.seed), cf = p.kind === "confetti", pf = p.kind === "puff";
  let n = reduce ? Math.max(4, Math.floor(p.count * 0.45)) : p.count;
  if (typeof window !== "undefined" && window.innerWidth < 520) n = Math.max(4, Math.ceil(n * 0.72));
  const k = reduce ? 0.5 : 1;
  const cols = p.colors ?? (pf ? PUFF : SPARK);
  const out: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const a = hu(s, i) * Math.PI * 2;
    const d = ((cf ? 70 : pf ? 22 : 40) + hu(s, i + 19) * (cf ? 150 : pf ? 36 : 80)) * k;
    const size = (cf || pf ? 6 : 4) + hu(s, i + 3) * (cf ? 6 : pf ? 5 : 4);
    out.push(<div key={i} style={{
      ...ABS, left: "50%", top: "50%", width: size, height: cf ? size * 0.55 + 6 : size, borderRadius: cf ? 1 : "50%", background: cols[i % cols.length] ?? "#fff", opacity: pf ? 0.85 : 1,
      animation: (cf ? "glConfetti " : pf ? "glPuff " : "glSpark ") + (reduce ? "0.45s" : cf ? "1.25s" : pf ? "0.75s" : "0.95s") + " ease-out forwards",
      animationDelay: hu(s, i + 23) * (pf ? 0.04 : 0.1) + "s",
      ["--dx" as string]: Math.cos(a) * d + "px", ["--dy" as string]: Math.sin(a) * d - (cf ? 48 : pf ? 10 : 0) * k + "px", ["--rot" as string]: hu(s, i + 11) * 520 - 260 + "deg",
    } as CSSProperties} />);
  }
  return <>{out}</>;
}

function Rise(p: { seed: string; count: number }): ReactNode {
  const reduce = rm(), s = hashStr(p.seed);
  const n = reduce ? Math.max(5, Math.floor(p.count * 0.5)) : p.count;
  const out: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const size = 4 + hu(s, i + 3) * 6, color = SPARK[i % SPARK.length] ?? "#fff";
    out.push(<div key={i} style={{ ...ABS, left: 18 + hu(s, i) * 64 + "%", bottom: "8%", width: size, height: size, borderRadius: "50%", background: color, boxShadow: "0 0 8px " + color, animation: "glRise " + (reduce ? 0.7 : 1.4 + hu(s, i + 15) * 0.6) + "s ease-out infinite", animationDelay: hu(s, i + 9) * (reduce ? 0.4 : 0.9) + "s" }} />);
  }
  return <>{out}</>;
}

const ring = (key: string, size: number, border: string, anim: string, d: string, delay = 0): ReactNode => (
  <div key={key} style={{ ...ABS, left: "50%", top: "46%", width: 0, height: 0, overflow: "visible" }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderRadius: "50%", border, animation: anim + " " + d + " ease-out forwards", animationDelay: delay + "s" }} />
  </div>
);
const disc = (size: number, bg: string, anim: string): ReactNode => (
  <div style={{ ...ABS, left: "50%", top: "46%", width: 0, height: 0, overflow: "visible" }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderRadius: "50%", background: bg, animation: anim }} />
  </div>
);

const WASH: Record<RarityId, string> = {
  base: "radial-gradient(circle at 50% 42%, rgba(255,255,255,0.72), rgba(236,236,236,0.28) 42%, transparent 74%)",
  silver: "radial-gradient(circle at 50% 42%, rgba(220,232,245,0.82), rgba(140,160,180,0.4) 46%, rgba(80,100,120,0.18) 70%, transparent 82%)",
  gold: "radial-gradient(circle at 50% 42%, rgba(255,232,140,0.88), rgba(230,150,30,0.42) 48%, rgba(80,40,0,0.16) 74%, transparent 86%)",
  kings: "radial-gradient(circle at 50% 42%, rgba(224,200,255,0.82), rgba(130,80,230,0.38) 48%, transparent 80%)",
  walls: "radial-gradient(circle at 50% 42%, rgba(200,244,255,0.82), rgba(30,170,205,0.38) 48%, transparent 80%)",
  phenom: "radial-gradient(circle at 50% 42%, rgba(255,245,210,0.95), rgba(255,120,40,0.55) 42%, rgba(255,40,90,0.35) 68%, transparent 86%)",
  potw: "radial-gradient(circle at 50% 42%, rgba(214,255,232,0.9), rgba(40,235,130,0.48) 46%, rgba(4,70,38,0.2) 72%, transparent 86%)",
  auto: "radial-gradient(circle at 50% 40%, rgba(180,255,230,0.7), rgba(80,180,255,0.38) 38%, rgba(200,80,255,0.28) 62%, transparent 84%)",
  super: "radial-gradient(circle at 50% 40%, rgba(255,255,255,0.7), rgba(200,90,255,0.5) 32%, rgba(40,0,70,0.42) 64%, transparent 86%)",
  holo: "radial-gradient(circle at 50% 42%, rgba(170,245,255,0.8), rgba(170,120,255,0.42) 42%, rgba(255,120,220,0.3) 64%, transparent 86%)",
  mosaic: "radial-gradient(circle at 50% 42%, rgba(255,190,230,0.8), rgba(232,62,140,0.42) 44%, rgba(80,60,220,0.3) 66%, transparent 86%)",
  patch: "radial-gradient(circle at 50% 42%, rgba(255,240,190,0.82), rgba(220,180,80,0.42) 46%, rgba(20,50,120,0.3) 70%, transparent 86%)",
  black: "radial-gradient(circle at 50% 42%, rgba(255,226,150,0.8), rgba(200,150,50,0.4) 44%, rgba(0,0,0,0.5) 72%, transparent 88%)",
  downtown: "radial-gradient(circle at 50% 42%, rgba(255,220,160,0.85), rgba(255,120,70,0.45) 44%, rgba(120,50,150,0.32) 68%, transparent 86%)",
  techno: "radial-gradient(circle at 50% 42%, rgba(25,244,255,.75), rgba(255,43,214,.4) 44%, rgba(70,20,140,.3) 68%, transparent 86%)",
  rauto: "radial-gradient(circle at 50% 42%, rgba(220,240,255,0.85), rgba(70,150,255,0.45) 44%, rgba(10,40,110,0.3) 68%, transparent 86%)",
};
const RAYS: Partial<Record<RarityId, [string, string, number, number]>> = {
  gold: ["rgba(255,210,70,0) 0deg, rgba(255,230,140,0.7) 7deg, rgba(255,210,70,0) 14deg", "7s", 560, 0.85],
  potw: ["rgba(40,235,130,0) 0deg, rgba(120,255,190,0.7) 6deg, rgba(40,235,130,0) 12deg", "6s", 600, 0.85],
  auto: ["rgba(255,80,140,0) 0deg, rgba(255,90,140,0.65) 5deg, rgba(80,255,180,0) 10deg, rgba(80,200,255,0.65) 15deg, rgba(200,80,255,0) 20deg", "5.5s", 620, 0.8],
  super: ["rgba(255,80,140,0) 0deg, rgba(255,80,140,0.8) 4deg, rgba(255,200,60,0) 8deg, rgba(60,255,160,0.8) 12deg, rgba(60,180,255,0) 16deg, rgba(180,80,255,0.85) 20deg, rgba(255,80,140,0) 24deg", "4.2s", 680, 0.9],
  phenom: ["rgba(255,80,40,0) 0deg, rgba(255,210,80,0.8) 6deg, rgba(255,40,90,0) 12deg, rgba(140,60,255,0.75) 18deg, rgba(255,80,40,0) 24deg", "4.6s", 640, 0.9],
};

function burstFx(r: RarityId, seed: string): ReactNode {
  if (r === "base") return <>{ring("a", 160, "3px solid rgba(255,255,255,0.9)", "glRipple", sp("0.85s", "0.45s"))}{ring("b", 160, "2px solid rgba(255,255,255,0.5)", "glRipple", sp("1.05s", "0.55s"), 0.08)}<Burst kind="puff" seed={seed} count={10} /></>;
  if (r === "silver") return <>{ring("a", 150, "2px solid rgba(220,232,245,0.9)", "glBurstRing", sp("0.8s", "0.45s"))}<Burst kind="spark" seed={seed} count={18} colors={SILVER} /></>;
  if (r === "gold") return <>{disc(220, "radial-gradient(circle, rgba(255,240,180,0.9), rgba(255,200,60,0.35) 46%, transparent 70%)", "glFlashHard " + sp("0.9s", "0.5s") + " ease forwards")}<Burst kind="spark" seed={seed} count={24} colors={GOLDP} /></>;
  if (r === "kings" || r === "walls") { const c = INSERT_FX[r] ?? []; return <>{ring("a", 130, "3px solid " + (c[0] ?? "#fff"), "glBurstRing", sp("0.9s", "0.5s"))}{ring("b", 110, "2px solid " + (c[1] ?? "#fff"), "glBurstRing", sp("1.1s", "0.6s"), 0.1)}<Burst kind="spark" seed={seed} count={20} colors={c.slice(2)} /></>; }
  if (r === "phenom") return <>{disc(260, "radial-gradient(circle, rgba(255,245,200,0.95), rgba(255,120,40,0.55) 40%, rgba(255,40,90,0.3) 62%, transparent 76%)", "glFlashHard " + sp("0.85s", "0.5s") + " ease forwards")}{ring("a", 150, "5px solid rgba(255,210,80,0.95)", "glBurstRing", sp("1s", "0.55s"))}{ring("b", 150, "4px solid rgba(255,60,110,0.9)", "glBurstRing", sp("1.2s", "0.65s"), 0.08)}{ring("c", 150, "3px solid rgba(140,60,255,0.85)", "glBurstRing", sp("1.4s", "0.75s"), 0.16)}<Burst kind="spark" seed={seed + "s"} count={32} colors={INSERT_FX.phenom.slice(2).concat(["#ffd24a", "#ff3b6e", "#7c2bff"])} /><Burst kind="confetti" seed={seed + "c"} count={28} colors={["#ff7a2f", "#ffd24a", "#ff3b6e", "#7c2bff", "#ffffff"]} /><div style={{ ...ABS, left: "50%", top: "46%", fontSize: 64, lineHeight: 1, animation: "glTrophy " + sp("1.4s", "0.75s") + " ease-out forwards" }}>✦</div></>;
  if (r === "potw") return <>{disc(240, "radial-gradient(circle, rgba(220,255,236,0.95), rgba(40,235,130,0.45) 46%, transparent 70%)", "glFlashHard " + sp("0.9s", "0.5s") + " ease forwards")}{ring("a", 140, "4px solid rgba(60,240,140,0.95)", "glBurstRing", sp("1s", "0.5s"))}{ring("b", 140, "3px solid rgba(220,255,236,0.9)", "glBurstRing", sp("1.2s", "0.6s"), 0.1)}<Burst kind="confetti" seed={seed + "c"} count={30} colors={POTWP} /><Burst kind="spark" seed={seed + "s"} count={18} colors={POTWP} /><div style={{ ...ABS, left: "50%", top: "46%", fontSize: 60, lineHeight: 1, animation: "glTrophy " + sp("1.3s", "0.7s") + " ease-out forwards" }}>🏆</div></>;
  if (r === "auto") return <>{ring("a", 130, "4px solid rgba(120,255,220,0.9)", "glBurstRing", sp("0.95s", "0.5s"))}{ring("b", 130, "3px solid rgba(80,180,255,0.8)", "glBurstRing", sp("1.15s", "0.6s"), 0.1)}<Burst kind="spark" seed={seed + "s"} count={22} /><Burst kind="confetti" seed={seed + "c"} count={20} /></>;
  return (
    <>
      <div style={{ ...ABS, inset: -24, borderRadius: 20, background: "#fff", animation: "glFlashHard " + sp("0.7s", "0.4s") + " ease forwards" }} />
      {ring("a", 150, "5px solid rgba(255,210,80,0.95)", "glBurstRing", sp("1s", "0.55s"))}
      {ring("b", 150, "4px solid rgba(196,77,255,0.9)", "glBurstRing", sp("1.2s", "0.65s"), 0.1)}
      {ring("c", 150, "3px solid rgba(60,200,255,0.85)", "glBurstRing", sp("1.35s", "0.7s"), 0.2)}
      <Burst kind="spark" seed={seed + "s"} count={20} />
      <Burst kind="confetti" seed={seed + "c"} count={32} />
    </>
  );
}

const FX_CLIP: CSSProperties = { position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", clipPath: "inset(0)", contain: "paint" };
const FX_FIXED: CSSProperties = { position: "fixed", inset: 0, zIndex: 90, pointerEvents: "none", overflow: "hidden", clipPath: "inset(0)", contain: "paint", width: "100%", maxWidth: "100vw", boxSizing: "border-box" };

function Backdrop(p: { r: RarityId; charged: boolean; burst: boolean; token: number }): ReactNode {
  const ry = RAYS[p.r];
  const seed = String(p.token) + p.r;
  return (
    <div style={{ ...FX_CLIP, zIndex: 0, borderRadius: 18 }}>
      <div style={{ ...ABS, inset: 0, borderRadius: 18, background: WASH[p.r], animation: "glWashIn " + sp("0.4s", "0.25s") + " ease both" }} />
      {ry ? <div style={{ ...ABS, left: "50%", top: "46%", width: ry[2], height: ry[2], marginLeft: -ry[2] / 2, marginTop: -ry[2] / 2, borderRadius: "50%", background: "repeating-conic-gradient(from 0deg, " + ry[0] + ")", animation: "glSpinRays " + sp(ry[1], "10s") + " linear infinite, glRayPulse " + sp("1.4s", "2.4s") + " ease-in-out infinite", mixBlendMode: "screen", opacity: ry[3] }} /> : null}
      {p.charged ? <>{disc(p.r === "super" ? 280 : 220, p.r === "super" ? "radial-gradient(circle, rgba(255,255,255,0.55), rgba(200,80,255,0.45) 40%, transparent 70%)" : "radial-gradient(circle, rgba(255,240,180,0.45), transparent 70%)", "glCardCharge " + sp("0.55s", "0.8s") + " ease-in-out infinite")}{p.r === "super" ? <Rise seed={seed + "c"} count={14} /> : null}</> : null}
      {p.burst ? burstFx(p.r, seed) : null}
    </div>
  );
}

// ---- team reveal effects: visuals (CSS and inline SVG, transform/opacity only, short) ----
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
}
function teamScale(r: RarityId): number {
  if (r === "base" || r === "silver") return 0.7;
  if (r === "gold" || r === "potw" || r === "auto" || r === "super" || r === "phenom") return 1.2;
  return 0.9;
}
function teamDur(r: RarityId): number {
  if (r === "base" || r === "silver") return 1.05;
  if (r === "gold" || r === "potw" || r === "auto" || r === "super" || r === "phenom") return 1.45;
  return 1.25;
}
function TeamFx(p: { team: Team; rarity: RarityId; token: number }): ReactNode {
  const t = p.team, calm = rm(), k = teamScale(p.rarity), dur = teamDur(p.rarity);
  const fill: CSSProperties = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
  const motif = teamMotifOf(t.abbr);
  const s = hashStr("tm" + t.abbr + p.token);
  const small = typeof window !== "undefined" && window.innerWidth < 520;
  const cnt = (n: number): number => Math.max(4, Math.round(n * k * (small ? 0.7 : 1)));
  const ink = lum(t.secondary) >= lum(t.primary) ? t.secondary : t.primary;
  const edge = ink === t.secondary ? t.primary : t.secondary;
  const word = lum(ink) > 0.35 ? ink : "#ffffff";
  const stroke = lum(edge) < 0.55 ? edge : "#101418";
  const wrap = (kids: ReactNode): ReactNode => (
    <div aria-hidden="true" data-gl-team={t.abbr} style={{ ...FX_FIXED, zIndex: 89, willChange: "opacity" }}>{kids}</div>
  );
  const wash = <div style={{ ...fill, background: "radial-gradient(circle at 50% 46%, " + hexA(t.secondary, 0.42) + ", " + hexA(t.primary, 0.38) + " 55%, " + hexA(t.primary, 0) + " 82%)", animation: (calm ? "glTeamSoft " : "glTeamFlash ") + dur + "s ease-out forwards" }} />;
  if (calm) {
    return wrap(<><div style={{ ...fill, background: hexA(t.primary, 0.4), animation: "glTeamSoft " + dur + "s ease-out forwards" }} /><div style={{ position: "absolute", left: "50%", top: "42%", transform: "translate(-50%,-50%)", fontSize: "min(" + (12 * k) + "vmin, " + (80 * k) + "px)", fontWeight: 900, fontStyle: "italic", letterSpacing: 3, color: word, opacity: 0.7, animation: "glTeamSoft " + dur + "s ease-out forwards" }}>{t.abbr}</div></>);
  }
  const streaks: ReactNode[] = [];
  const n = cnt(8);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hu(s, i) * 0.35;
    const len = (70 + hu(s, i + 5) * 90) * k;
    const thick = (3 + hu(s, i + 9) * 4) * (0.8 + k * 0.3);
    const d = (90 + hu(s, i + 13) * 140) * k;
    streaks.push(<div key={"st" + i} style={{ ...ABS, left: "50%", top: "46%", width: len, height: thick, borderRadius: 99, background: i % 2 === 0 ? t.primary : t.secondary, boxShadow: "0 0 8px " + hexA(i % 2 === 0 ? t.secondary : t.primary, 0.7), animation: "glTeamStreak " + dur + "s ease-out both", animationDelay: hu(s, i + 17) * 0.08 + "s", ["--dx" as string]: Math.cos(a) * d + "px", ["--dy" as string]: Math.sin(a) * d + "px", ["--rot" as string]: (a * 180 / Math.PI) + "deg" } as CSSProperties} />);
  }
  let motifNode: ReactNode = null;
  const svgBox: CSSProperties = { ...ABS, left: "50%", top: "46%", width: 220 * k, height: 220 * k, marginLeft: -110 * k, marginTop: -110 * k, overflow: "visible" };
  if (motif === "star") {
    motifNode = <svg viewBox="0 0 100 100" aria-hidden="true" style={{ ...svgBox, animation: "glTeamStar " + dur + "s ease-out both" }}><polygon points="50,6 61,38 95,38 68,58 78,92 50,72 22,92 32,58 5,38 39,38" fill={t.secondary} stroke={t.primary} strokeWidth="2" strokeLinejoin="round" /></svg>;
  } else if (motif === "bolt") {
    motifNode = <svg viewBox="0 0 100 100" aria-hidden="true" style={{ ...svgBox, animation: "glTeamBolt " + dur + "s linear both" }}><path d="M58 4 L28 48 H50 L36 96 L78 42 H54 Z" fill={t.secondary} stroke={t.primary} strokeWidth="2" strokeLinejoin="round" /><path d="M70 8 L48 40 H62 L52 78 L86 38 H68 Z" fill="none" stroke={t.secondary} strokeWidth="2" opacity="0.8" /></svg>;
  } else if (motif === "wave") {
    motifNode = <svg viewBox="0 0 200 80" preserveAspectRatio="xMidYMid meet" aria-hidden="true" style={{ ...ABS, left: "50%", top: "58%", width: 360 * k, height: 90 * k, marginLeft: -180 * k, marginTop: -45 * k, animation: "glTeamWave " + dur + "s ease-out both" }}><path d="M0 40 Q25 10 50 40 T100 40 T150 40 T200 40" fill="none" stroke={t.primary} strokeWidth="7" strokeLinecap="round" /><path d="M0 52 Q25 28 50 52 T100 52 T150 52 T200 52" fill="none" stroke={t.secondary} strokeWidth="5" strokeLinecap="round" opacity="0.9" /></svg>;
  } else if (motif === "wing") {
    motifNode = <svg viewBox="0 0 200 100" aria-hidden="true" style={{ ...ABS, left: "50%", top: "46%", width: 420 * k, height: 160 * k, marginLeft: -210 * k, marginTop: -80 * k, animation: "glTeamWing " + dur + "s ease-out both" }}><path d="M100 52 C78 40 48 44 12 28 C40 42 52 22 78 32 C62 16 78 8 100 22 C94 32 96 44 100 52Z" fill={t.primary} stroke={t.secondary} strokeWidth="2" /><path d="M100 52 C122 40 152 44 188 28 C160 42 148 22 122 32 C138 16 122 8 100 22 C106 32 104 44 100 52Z" fill={t.primary} stroke={t.secondary} strokeWidth="2" /></svg>;
  }
  const fs = "min(" + (20 * k) + "vmin, " + (130 * k) + "px)";
  return wrap(<>{wash}{streaks}{motifNode}<div style={{ position: "absolute", left: "50%", top: "42%", fontSize: fs, fontWeight: 900, fontStyle: "italic", letterSpacing: 4, lineHeight: 1, color: word, textShadow: "0 0 18px " + hexA(stroke, 0.8) + ", 0 3px 0 " + stroke, animation: "glTeamText " + dur + "s ease-out both", fontFamily: "Impact, Haettenschweiler, 'Arial Black', sans-serif" }}>{t.abbr}</div></>);
}

// Full-viewport pull effect: fixed overlay tinted to the rarity, fades out, never intercepts taps.
const SCREEN_TINT: Record<RarityId, { bg: string; edge: string; spread: string; dur: number }> = {
  base: { bg: "radial-gradient(circle at 50% 45%, rgba(255,255,255,0.45), rgba(255,255,255,0.1) 60%, rgba(255,255,255,0) 85%)", edge: "rgba(255,255,255,0.2)", spread: "0 0 70px 20px", dur: 1.15 },
  silver: { bg: "radial-gradient(circle at 50% 45%, rgba(225,236,248,0.7), rgba(150,172,195,0.38) 55%, rgba(90,110,130,0.2) 100%)", edge: "rgba(210,225,240,0.55)", spread: "0 0 80px 26px", dur: 1.5 },
  gold: { bg: "radial-gradient(circle at 50% 45%, rgba(255,240,170,0.92), rgba(255,196,60,0.62) 50%, rgba(255,140,0,0.34) 100%)", edge: "rgba(255,200,70,0.85)", spread: "0 0 110px 40px", dur: 1.8 },
  kings: { bg: "radial-gradient(circle at 50% 45%, rgba(230,210,255,0.78), rgba(140,90,240,0.45) 55%, rgba(40,10,90,0.3) 100%)", edge: "rgba(170,120,255,0.75)", spread: "0 0 90px 30px", dur: 1.6 },
  walls: { bg: "radial-gradient(circle at 50% 45%, rgba(210,246,255,0.78), rgba(40,180,215,0.45) 55%, rgba(6,50,70,0.3) 100%)", edge: "rgba(60,200,235,0.75)", spread: "0 0 90px 30px", dur: 1.6 },
  phenom: { bg: "radial-gradient(circle at 50% 45%, rgba(255,245,210,0.95), rgba(255,130,40,0.7) 42%, rgba(255,40,90,0.55) 70%, rgba(80,0,40,0.5) 100%)", edge: "rgba(255,200,80,0.95)", spread: "0 0 130px 50px", dur: 2.6 },
  potw: { bg: "radial-gradient(circle at 50% 45%, rgba(214,255,232,0.9), rgba(40,235,130,0.58) 46%, rgba(4,70,38,0.5) 100%)", edge: "rgba(60,255,150,0.9)", spread: "0 0 120px 44px", dur: 2.1 },
  auto: { bg: "radial-gradient(circle at 50% 45%, rgba(190,255,235,0.8), rgba(80,190,255,0.5) 42%, rgba(210,90,255,0.4) 100%)", edge: "rgba(120,255,220,0.8)", spread: "0 0 110px 40px", dur: 2.4 },
  super: { bg: "radial-gradient(circle at 50% 45%, rgba(255,255,255,0.9), rgba(210,100,255,0.6) 38%, rgba(30,0,60,0.55) 100%)", edge: "rgba(255,120,220,0.9)", spread: "0 0 130px 50px", dur: 3 },
  holo: { bg: "radial-gradient(circle at 50% 45%, rgba(180,245,255,0.8), rgba(160,130,255,0.5) 45%, rgba(255,120,220,0.35) 100%)", edge: "rgba(150,230,255,0.8)", spread: "0 0 100px 34px", dur: 1.8 },
  mosaic: { bg: "radial-gradient(circle at 50% 45%, rgba(255,200,235,0.82), rgba(232,62,140,0.5) 45%, rgba(80,60,220,0.35) 100%)", edge: "rgba(255,150,210,0.85)", spread: "0 0 110px 40px", dur: 2.1 },
  patch: { bg: "radial-gradient(circle at 50% 45%, rgba(255,242,200,0.85), rgba(220,180,80,0.5) 45%, rgba(20,50,120,0.4) 100%)", edge: "rgba(255,225,150,0.85)", spread: "0 0 115px 42px", dur: 2.5 },
  black: { bg: "radial-gradient(circle at 50% 45%, rgba(255,230,160,0.85), rgba(200,150,50,0.5) 42%, rgba(0,0,0,0.6) 100%)", edge: "rgba(255,215,120,0.9)", spread: "0 0 125px 46px", dur: 2.8 },
  downtown: { bg: "radial-gradient(circle at 50% 45%, rgba(255,225,170,0.88), rgba(255,120,70,0.52) 44%, rgba(110,45,150,0.4) 100%)", edge: "rgba(255,170,100,0.9)", spread: "0 0 120px 44px", dur: 2.6 },
  techno: { bg: "radial-gradient(circle at 50% 45%, rgba(25,244,255,.65), rgba(255,43,214,.4) 44%, rgba(10,10,40,.4) 100%)", edge: "rgba(25,244,255,.9)", spread: "0 0 120px 44px", dur: 2.7 },
  rauto: { bg: "radial-gradient(circle at 50% 45%, rgba(225,242,255,0.85), rgba(70,150,255,0.5) 44%, rgba(10,40,110,0.4) 100%)", edge: "rgba(140,200,255,0.85)", spread: "0 0 110px 40px", dur: 2.4 },
};
function ScreenFx(p: { r: RarityId; token: number; dal: boolean; boom?: boolean; bust?: boolean; chase?: boolean }): ReactNode {
  const t = SCREEN_TINT[p.r], ry = RAYS[p.r], calm = rm();
  const anim = (calm ? "glScreenSoft " : "glScreenFlash ") + t.dur + "s ease-out forwards";
  const fill: CSSProperties = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
  return (
    <div key={p.token} aria-hidden="true" data-gl-screenfx={p.r} style={{ ...FX_FIXED, willChange: "opacity" }}>
      <div style={{ ...fill, background: p.bust ? "radial-gradient(circle at 50% 50%, rgba(150,150,158,0.62), rgba(60,16,22,0.62) 70%, rgba(20,4,8,0.7) 100%)" : t.bg, boxShadow: "inset " + (p.bust ? "0 0 90px 30px rgba(70,0,12,0.75)" : t.spread + " " + t.edge), animation: anim }} />
      {p.bust ? <div style={{ position: "absolute", left: "50%", top: "45%", transform: "translate(-50%,-50%)", fontSize: calm ? "min(16vmin, 90px)" : "min(30vmin, 190px)", fontWeight: 900, fontStyle: "italic", letterSpacing: 4, lineHeight: 1, color: "#d9d9de", textShadow: "0 4px 0 #3a0a10, 0 0 24px rgba(0,0,0,0.6)", animation: (calm ? "glScreenSoft 1.2s" : "glDeflate 1.3s") + " ease-out forwards" }}>BUST</div> : null}
      {ry && !calm ? <div style={{ position: "absolute", left: "50%", top: "45%", width: "150vmax", height: "150vmax", marginLeft: "-75vmax", marginTop: "-75vmax", borderRadius: "50%", background: "repeating-conic-gradient(from 0deg, " + ry[0] + ")", animation: "glSpinRays " + ry[1] + " linear infinite, glScreenRays " + t.dur + "s ease-out forwards" }} /> : null}
      {p.chase ? <div data-gl-chasefx="1" style={{ ...fill, background: "radial-gradient(circle at 50% 45%, #fffbe0 0%, #ffe27a 32%, #f0b429 66%, rgba(150,85,0,0.85) 100%)", boxShadow: "inset 0 0 140px 50px rgba(255,226,122,0.95)", animation: (calm ? "glScreenSoft 1.8s" : "glChaseGoldFlash 1.5s") + " ease-out forwards" }} /> : null}
      {p.chase && !calm ? <><div style={{ position: "absolute", left: "50%", top: "45%", width: 0, height: 0, transform: "scale(3.1)" }}><Burst kind="spark" seed={"ch" + p.token} count={46} colors={["#fffbe0", "#ffe27a", "#f6d160", "#d4920a", "#ffffff"]} /></div><div style={{ position: "absolute", left: "50%", top: "45%", fontSize: "min(44vmin, 260px)", lineHeight: 1, color: "#ffe27a", textShadow: "0 0 40px #fff4b8, 0 0 70px #d4920a", animation: "glTrophy 1.8s ease-out forwards" }}>★</div></> : null}
      {p.r === "super" && !p.chase && !calm ? <div style={{ ...fill, background: "#ffffff", animation: "glScreenWhite 0.9s ease-out forwards" }} /> : null}
      {p.boom ? <div style={{ ...fill, background: "radial-gradient(circle at 50% 45%, rgba(255,244,176,0.95), rgba(255,90,20,0.72) 34%, rgba(120,0,8,0.62) 100%)", animation: calm ? anim : "glScreenWhite 1.2s ease-out forwards" }} /> : null}
      {p.boom && !calm ? <><div style={{ position: "absolute", left: "50%", top: "45%", width: 0, height: 0, transform: "scale(3.2)" }}><Burst kind="spark" seed={"sb" + p.token} count={44} colors={BOOMP} /></div><div style={{ position: "absolute", left: "50%", top: "45%", fontSize: "min(52vmin, 320px)", lineHeight: 1, animation: "glTrophy 1.7s ease-out forwards" }}>💥</div></> : null}
      {p.r === "potw" && !calm ? <><div style={{ position: "absolute", left: "50%", top: "45%", width: 0, height: 0, transform: "scale(2.6)" }}><Burst kind="confetti" seed={"sc" + p.token} count={36} colors={POTWP} /></div><div style={{ position: "absolute", left: "50%", top: "45%", fontSize: "min(34vmin, 200px)", lineHeight: 1, animation: "glTrophy 1.7s ease-out forwards" }}>🏆</div></> : null}
      {p.r === "phenom" && !calm ? <><div style={{ ...fill, background: "#fff4d0", animation: "glScreenWhite 0.85s ease-out forwards" }} /><div style={{ position: "absolute", left: "50%", top: "45%", width: 0, height: 0, transform: "scale(2.8)" }}><Burst kind="spark" seed={"sp" + p.token} count={40} colors={["#ff7a2f", "#ffd24a", "#ff3b6e", "#7c2bff", "#ffffff"]} /></div><div style={{ position: "absolute", left: "50%", top: "45%", fontSize: "min(40vmin, 240px)", lineHeight: 1, animation: "glTrophy 1.7s ease-out forwards" }}>✦</div></> : null}
      {p.dal ? <div style={{ ...fill, background: "radial-gradient(circle at 50% 45%, rgba(4,30,66,0) 30%, rgba(4,30,66,0.55) 100%)", boxShadow: "inset 0 0 70px 18px rgba(134,147,151,0.75)", animation: anim }} /> : null}
    </div>
  );
}

const CSS = `
.glc-card{box-shadow:0 0 0 1px #d7f8ff88,0 2px 4px #0006;filter:none;-webkit-font-smoothing:auto}
.glc-card[data-gl-chase-theme="potw"]{box-shadow:0 0 0 1px #6ee7b7aa,0 2px 4px #0006}
.glc-art svg{display:block;width:100%;height:100%}
.gl-scene.gl-scene-inspect-chase{perspective:none}
.gl-flip.gl-flip-flat-chase{transform:none!important;transform-style:flat;transition:none}
.gl-flip.gl-flip-flat-chase>.gl-face{transform:none!important;backface-visibility:visible;-webkit-backface-visibility:visible}
.gl-flip.gl-flip-flat-chase.gl-on>.gl-face:not(.gl-front),.gl-flip.gl-flip-flat-chase.gl-stats>.gl-front{display:none}
.glc-sweep{position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:inherit;z-index:5}
.glc-sweep:after{content:"";position:absolute;top:-20%;left:0;width:60%;height:140%;background:linear-gradient(90deg,transparent,rgba(255,100,220,.16) 20%,rgba(100,230,255,.2) 35%,rgba(255,255,255,.16) 50%,rgba(255,235,130,.07) 65%,transparent);transform:translateX(-250%) rotate(24deg);mix-blend-mode:screen;animation:glcSweep 4.5s ease-in-out infinite}
@keyframes glcSweep{0%{transform:translateX(-250%) rotate(24deg)}65%,100%{transform:translateX(400%) rotate(24deg)}}
@media(prefers-reduced-motion:reduce){.glc-sweep:after{animation:none;display:none}}
#gl-card-upgrades[data-gl-ascension-highlight="1"]{outline:3px solid #ffe27a;outline-offset:3px;background:rgba(246,209,96,0.20)!important;box-shadow:0 0 18px rgba(246,209,96,0.45);animation:glAscensionPulse 1.8s ease-out}
@keyframes glAscensionPulse{0%,35%{box-shadow:0 0 22px rgba(246,209,96,0.75)}100%{box-shadow:0 0 8px rgba(246,209,96,0.2)}}
@media (prefers-reduced-motion:reduce){#gl-card-upgrades[data-gl-ascension-highlight="1"]{animation:none}}

@keyframes glIdleWobble{0%,100%{transform:rotate(-1.1deg) translateY(0)}50%{transform:rotate(1.3deg) translateY(-3px)}}
@keyframes glTearL{to{transform:translate(-18%,-8%) rotate(-18deg);opacity:0}}
@keyframes glTearR{to{transform:translate(18%,8%) rotate(16deg);opacity:0}}
@keyframes glDeal{from{transform:translateY(16px) scale(.86);opacity:0}to{transform:none;opacity:1}}
@keyframes glGlowPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.18)}}
@keyframes glRainbow{to{background-position:200% 0}}
@keyframes glShimmer{0%{background-position:-120% 0}100%{background-position:220% 0}}
@keyframes glHoloSweep{0%{background-position:-140% 0}100%{background-position:240% 0}}
@keyframes glFoilDrift{0%{background-position:0% 50%}100%{background-position:200% 50%}}
@keyframes glPrism{0%{background-position:0% 0%}100%{background-position:200% 100%}}
@keyframes glGoldGlow{0%,100%{box-shadow:0 0 10px rgba(240,196,64,.5),0 0 20px rgba(240,196,64,.22)}50%{box-shadow:0 0 20px rgba(255,220,100,.95),0 0 36px rgba(240,196,64,.5)}}
@keyframes glPopShake{0%,100%{transform:scale(1) rotate(0)}25%{transform:scale(1.08) rotate(-3deg)}50%{transform:scale(1.12) rotate(3deg)}75%{transform:scale(1.04) rotate(-1.5deg)}}
@keyframes glCardCharge{0%,100%{box-shadow:0 0 8px rgba(210,120,255,.4);filter:brightness(1)}50%{box-shadow:0 0 28px rgba(210,120,255,1),0 0 48px rgba(80,180,255,.75);filter:brightness(1.28)}}
@keyframes glPackCharge{0%,100%{box-shadow:0 0 14px rgba(210,120,255,.4)}50%{box-shadow:0 0 38px rgba(255,80,200,.95),0 0 64px rgba(80,180,255,.8)}}
@keyframes glScreenShake{0%,100%{transform:translate(0,0)}20%{transform:translate(-6px,3px)}40%{transform:translate(7px,-4px)}60%{transform:translate(-5px,-2px)}80%{transform:translate(5px,3px)}}
@keyframes glBigShake{0%,100%{transform:translate(0,0) rotate(0)}12%{transform:translate(-12px,7px) rotate(-1.4deg)}28%{transform:translate(14px,-9px) rotate(1.5deg)}44%{transform:translate(-11px,-6px) rotate(-1deg)}60%{transform:translate(11px,6px) rotate(.8deg)}76%{transform:translate(-7px,3px) rotate(-.4deg)}}
@keyframes glSpark{0%{transform:translate(-50%,-50%) scale(.35);opacity:0}18%{opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(0);opacity:0}}
@keyframes glConfetti{0%{transform:translate(-50%,-50%) rotate(0);opacity:1}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(var(--rot));opacity:0}}
@keyframes glPuff{0%{transform:translate(-50%,-50%) scale(.4);opacity:.7}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.85);opacity:0}}
@keyframes glBurstRing{0%{transform:translate(-50%,-50%) scale(.15);opacity:.9}100%{transform:translate(-50%,-50%) scale(2.6);opacity:0}}
@keyframes glRipple{0%{transform:translate(-50%,-50%) scale(.25);opacity:.5}100%{transform:translate(-50%,-50%) scale(2.15);opacity:0}}
@keyframes glTeamFlash{0%{opacity:0}12%{opacity:1}100%{opacity:0}}
@keyframes glTeamSoft{0%{opacity:0}30%{opacity:.45}100%{opacity:0}}
@keyframes glTeamText{0%{transform:translate(-50%,-50%) scale(.55);opacity:0}18%{opacity:1;transform:translate(-50%,-50%) scale(1.08)}70%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{transform:translate(-50%,-50%) scale(1.15);opacity:0}}
@keyframes glTeamStreak{0%{transform:translate(-50%,-50%) rotate(var(--rot)) scaleX(.25);opacity:0}18%{opacity:.95}100%{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(var(--rot)) scaleX(1.25);opacity:0}}
@keyframes glTeamStar{0%{transform:scale(.2) rotate(-20deg);opacity:0}25%{opacity:1;transform:scale(1.05) rotate(8deg)}100%{transform:scale(1.35) rotate(16deg);opacity:0}}
@keyframes glTeamBolt{0%{opacity:0}8%{opacity:1}16%{opacity:.2}28%{opacity:1}100%{opacity:0}}
@keyframes glTeamWave{0%{transform:translateX(-12%) translateY(8%);opacity:0}30%{opacity:.9;transform:none}100%{transform:translateX(10%) translateY(-6%);opacity:0}}
@keyframes glTeamWing{0%{transform:scale(.4,.6);opacity:0}24%{opacity:1;transform:scale(1,1)}100%{transform:scale(1.35,1.05);opacity:0}}
@keyframes glBannerIn{0%{transform:scale(.62) translateY(12px);opacity:0}40%{transform:scale(1.08);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes glSpinRays{to{transform:rotate(360deg)}}
@keyframes glRayPulse{0%,100%{opacity:.32}50%{opacity:.72}}
@keyframes glRise{0%{transform:translate(-50%,24px) scale(.5);opacity:0}18%{opacity:1}100%{transform:translate(-50%,-210px) scale(1);opacity:0}}
@keyframes glWashIn{from{opacity:0}to{opacity:1}}
@keyframes glCoinShine{0%{background-position:-140% 0;opacity:0}18%{opacity:.95}100%{background-position:240% 0;opacity:0}}
@keyframes glPulseFrame{0%,100%{box-shadow:0 0 14px 5px rgba(210,120,255,.7),0 0 44px rgba(255,80,200,.4)}50%{box-shadow:0 0 32px 10px rgba(120,220,255,.95),0 0 72px rgba(255,200,80,.55)}}
@keyframes glFlashHard{0%{opacity:0}6%{opacity:1}100%{opacity:0}}
@keyframes glPotwGlow{0%,100%{box-shadow:0 0 12px rgba(40,235,130,.6),0 0 24px rgba(40,235,130,.28)}50%{box-shadow:0 0 24px rgba(140,255,200,1),0 0 46px rgba(40,235,130,.65)}}
@keyframes glChaseGlow{0%,100%{box-shadow:0 0 0 1px rgba(255,215,106,.8),0 0 5px 1px rgba(255,215,106,.25)}50%{box-shadow:0 0 0 1px rgba(255,235,160,.95),0 0 8px 1px rgba(255,215,106,.32)}}
@keyframes glPhenomGlow{0%,100%{box-shadow:0 0 16px rgba(255,120,40,.75),0 0 32px rgba(255,210,80,.45)}50%{box-shadow:0 0 32px rgba(255,240,160,1),0 0 58px rgba(255,40,90,.75),0 0 80px rgba(255,140,20,.6)}}
@keyframes glTrophy{0%{transform:translate(-50%,-50%) scale(.2);opacity:0}22%{opacity:1}70%{opacity:1}100%{transform:translate(-50%,-50%) scale(1.6);opacity:0}}
@keyframes glScreenFlash{0%{opacity:0}7%{opacity:1}100%{opacity:0}}
@keyframes glScreenSoft{0%{opacity:0}30%{opacity:.55}100%{opacity:0}}
@keyframes glScreenRays{0%{opacity:0}16%{opacity:.6}100%{opacity:0}}
@keyframes glScreenWhite{0%{opacity:0}5%{opacity:1}40%{opacity:0}100%{opacity:0}}
@keyframes glChaseGoldFlash{0%{opacity:0}12%{opacity:1}42%{opacity:.88}100%{opacity:0}}
@keyframes glDeflate{0%{transform:translate(-50%,-50%) scale(1.5);opacity:0}15%{opacity:1}50%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(-50%,-38%) scale(.8,.4);opacity:0}}
.gl-scene{perspective:1100px}
.gl-flip{transform-style:preserve-3d;transition:transform .55s cubic-bezier(.2,.7,.2,1);position:relative}
.gl-flip.gl-on{transform:rotateY(180deg)}
.gl-flip.gl-stats{transform:rotateY(360deg)}
.gl-flip.gl-super{transition-duration:1.28s}
.gl-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:10px;overflow:hidden}
.gl-front{transform:rotateY(180deg)}
.gl-btn{appearance:none;border:none;background:transparent;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.gl-pack-btn{display:block;margin:0 auto;border-radius:16px;touch-action:manipulation}
.gl-pack-btn:hover .gl-shell,.gl-pack-btn:focus-visible .gl-shell{transform:scale(1.04)}
.gl-pack-btn:focus-visible{outline:2px solid #c3cad6;outline-offset:4px}
.gl-shell{transform-origin:50% 60%;transition:transform .2s ease}
@media (prefers-reduced-motion:reduce){.gl-flip{transition-duration:.35s}.gl-flip.gl-super{transition-duration:.45s}.gl-pack-btn:hover .gl-shell{transform:none}}
.gl-store{background:radial-gradient(120% 50% at 50% -10%,rgba(246,209,96,0.16),rgba(246,209,96,0) 65%),linear-gradient(180deg,#100c05 0%,#030303 100%);border:1px solid rgba(246,209,96,0.5);color:#eef7fb;border-radius:16px;padding:12px 12px 16px;overflow:hidden}
.gl-store-title{margin:0;font-style:italic;font-weight:800;font-size:30px;letter-spacing:1px;line-height:1;text-transform:uppercase}
.gl-grid3{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}.gl-packcell{min-width:0;display:flex;flex-direction:column;height:100%}
.gl-blurb{font-size:11px;opacity:.8;margin-top:4px;line-height:1.35;flex:1 1 auto;width:100%;overflow:visible}
@keyframes glHi{0%{box-shadow:0 0 0 0 rgba(255,226,122,0)}22%{box-shadow:0 0 0 4px rgba(255,226,122,.95),0 0 26px 8px rgba(255,226,122,.7)}100%{box-shadow:0 0 0 0 rgba(255,226,122,0)}}
.gl-hi{animation:glHi 1.5s ease-out 1}
@media (prefers-reduced-motion:reduce){.gl-hi{animation:none;outline:3px solid #ffe27a;outline-offset:2px}}
html,body,#root{overflow-x:hidden;max-width:100%}
html,body{background:#000000}
body{background:radial-gradient(120% 45% at 50% -5%, rgba(246,209,96,0.30), rgba(212,146,10,0.10) 40%, rgba(0,0,0,0) 70%), radial-gradient(90% 35% at 100% 100%, rgba(212,146,10,0.14), rgba(0,0,0,0) 70%), linear-gradient(180deg, #0a0804 0%, #000000 55%, #050402 100%);background-attachment:fixed}
.gl-rip{position:relative;max-width:min(520px,100%);width:100%;margin:0 auto;overflow:hidden;box-sizing:border-box}
.gl-reveal{position:relative;overflow:hidden;max-width:100%;box-sizing:border-box;clip-path:inset(0)}
@media (max-width:560px){.gl-grid3{gap:8px}.gl-store-title{font-size:24px}.gl-tile{padding:7px 5px 9px}.gl-tile-name{font-size:11px}.gl-blurb{font-size:10px;line-height:1.35}}
.gl-tabs{display:flex;flex-wrap:nowrap;gap:8px;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;touch-action:pan-x pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:4px 0;border-radius:0;background:transparent;border:none;}
.gl-tabs::-webkit-scrollbar{display:none}
.gl-top-save{position:fixed;z-index:60;top:calc(env(safe-area-inset-top, 0px) + 12px);right:max(12px, env(safe-area-inset-right, 0px));appearance:none;min-height:40px;padding:8px 14px;border-radius:999px;border:1px solid #fff3b0;background:linear-gradient(180deg,#ffe27a,#ffc83a);color:#2b1a02;font:inherit;font-size:14px;font-weight:800;line-height:1.2;cursor:pointer;touch-action:manipulation;box-shadow:0 3px 12px rgba(0,0,0,0.45);white-space:nowrap}
/* 2.55.00: the page title is the main heading. The text stays in the DOM for screen readers; the visible title is drawn
   in two balanced gold lines ("GRIDIRON" / "LEGENDS 27") so it never wraps awkwardly and stays clear of the Save button. */
h1[data-gl-title]{padding-right:0;box-sizing:border-box;color:transparent !important;font-size:0 !important;line-height:0 !important;margin-bottom:12px !important}
h1[data-gl-title]::before{content:"GRIDIRON";display:block;padding-right:92px;font-size:60px;line-height:1;font-weight:900;font-style:italic;letter-spacing:1px;white-space:nowrap;background:linear-gradient(180deg,#fff6c2 0%,#ffe27a 42%,#f0b429 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;filter:drop-shadow(0 3px 0 rgba(122,78,0,0.85)) drop-shadow(0 0 16px rgba(246,209,96,0.5))}
h1[data-gl-title]::after{content:"LEGENDS 27";display:block;margin-top:6px;font-size:42px;line-height:1;font-weight:900;font-style:italic;letter-spacing:3px;white-space:nowrap;color:#ffd75e;-webkit-text-fill-color:#ffd75e;text-shadow:0 2px 0 rgba(122,78,0,0.8), 0 0 14px rgba(246,209,96,0.5)}
@media (max-width:520px){h1[data-gl-title]::before{font-size:48px}h1[data-gl-title]::after{font-size:36px}}
@media (max-width:350px){h1[data-gl-title]::before{padding-right:86px;font-size:35px}h1[data-gl-title]::after{font-size:31px;letter-spacing:2px}}
.gl-tab{flex:0 0 auto;appearance:none;-webkit-appearance:none;min-height:44px;padding:0 15px;border-radius:999px;border:1px solid rgba(246,209,96,0.18);background:rgba(255,255,255,0.05);color:#eef7fb;font:inherit;font-size:14px;font-weight:800;font-style:italic;letter-spacing:.5px;text-transform:uppercase;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}
.gl-tab[aria-selected="true"]{background:linear-gradient(180deg,#ffe27a,#ffc83a);color:#2b1a02;border-color:#fff3b0;box-shadow:0 0 0 2px rgba(255,226,122,0.35)}
.gl-ach-slide{display:flex;flex-wrap:nowrap;gap:8px;margin:10px 0 12px;padding:2px 0;border-radius:0;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;touch-action:pan-x pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none;background:transparent;border:none}
.gl-ach-slide::-webkit-scrollbar{display:none}
.gl-ach-btn{flex:1 1 0;appearance:none;-webkit-appearance:none;min-height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(246,209,96,0.18);background:rgba(255,255,255,0.05);color:#eef7fb;font:inherit;font-size:12px;font-weight:800;font-style:italic;letter-spacing:.4px;text-transform:uppercase;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}
.gl-ach-btn[aria-selected="true"]{background:linear-gradient(180deg,#ffe27a,#ffc83a);color:#2b1a02;border-color:#fff3b0}
.gl-tile{appearance:none;border:1px solid rgba(246,209,96,.22);background:linear-gradient(180deg,rgba(246,209,96,0.10) 0%,rgba(10,8,4,0.88) 100%);color:inherit;border-radius:12px;padding:8px 8px 10px;cursor:pointer;text-align:center;width:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;flex:1 1 auto;height:100%;min-height:0}.gl-tile-price{font-size:15px;font-weight:800;margin-top:auto;padding-top:6px;color:#ffe27a;width:100%;flex-shrink:0;line-height:1.2}
.gl-tile.gl-sel{border-color:#ffe27a;box-shadow:0 0 0 1px #ffe27a,0 0 16px rgba(255,226,122,.35)}
.gl-tile-name{font-style:italic;font-weight:800;text-transform:uppercase;font-size:12px;margin-top:6px;line-height:1.2}
.gl-odds{appearance:none;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:10px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;border-radius:999px;padding:3px 8px;margin-top:6px;cursor:pointer;align-self:center;flex-shrink:0}
.gl-sell{appearance:none;width:100%;margin-top:6px;border:1px solid rgba(0,0,0,.15);background:#f4efe4;color:#1a140c;font-size:10px;font-weight:700;border-radius:8px;padding:5px 4px;cursor:pointer}
.gl-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px}
/* 2.67.00 new card variants */
.glv-art{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.glv-art>svg{position:absolute;width:100%;height:100%;inset:0}
.glv-art-mosaic:after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(20,10,40,.35),transparent 55%)}
.glv-art-holo:before{content:"";position:absolute;inset:-50%;z-index:1;background:repeating-linear-gradient(115deg,transparent 0 5px,rgba(255,255,255,.22) 5px 6px,transparent 6px 11px);animation:glvSweepSmall 4s linear infinite}
.glv-art-black{background:radial-gradient(ellipse at 50% 45%,#3b3020 0%,#16130e 42%,#050505 100%)}
.glv-black .glv-artpanel{background:#080705}
.glv-art-rookie{background:repeating-linear-gradient(125deg,transparent 0 17px,rgba(255,255,255,.10) 17px 23px,transparent 23px 35px),linear-gradient(120deg,rgba(13,71,166,.83),rgba(17,89,190,.55) 48%,rgba(8,28,78,.65))}
.glv-rc{position:absolute;right:40px;bottom:9px;width:39px;height:45px;border-radius:5px;background:linear-gradient(150deg,#fff,#d9eeff);border:2px solid #ffda70;color:#102d68;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 3px 8px #0008,0 0 0 2px #0c2c70;transform:rotate(5deg);z-index:2}
.glv-rc b{font-size:23px;line-height:1;font-weight:1000;font-style:italic;letter-spacing:-1px}
.glv-rc span{font-size:8px;font-weight:900;letter-spacing:.5px}
.glv-rc-c{display:none}
.glv-rc-c b{font-size:15px}
.glv-rc-c span{font-size:6px}
.glv-rc-small{width:31px;height:30px;display:flex;align-items:center;justify-content:center;border-radius:4px;background:#10366f;color:#ffe181;font-size:17px;font-style:italic;font-weight:1000;flex:none}
.glv-rookie-sign{flex-shrink:0;margin:2px 8px 5px;padding:4px 5px 7px;border-radius:6px;background:linear-gradient(120deg,#fff,#e6f3ff);border:1px solid rgba(255,255,255,.65);display:flex;align-items:center;gap:4px}
.glv-rookie-sign svg{height:36px!important;width:100%!important}
.glv-rookie-year{font-size:7px;font-weight:900;line-height:1.15;color:#10366f;text-align:center;flex:none}
.glv-rookie-sign.glv-c{margin:0 6px 1px;padding:0 3px 1px;gap:3px}
.glv-rookie-sign.glv-c svg{height:18px!important}
.glv-rookie-sign.glv-c .glv-rc-small{width:20px;height:20px;font-size:11px}
.glv-rookie-sign.glv-c .glv-rookie-year{font-size:5.5px}
.glv-sleeve{position:absolute;left:-15px;top:-10px;width:155px;height:145px;background:repeating-linear-gradient(0deg,rgba(255,255,255,.08) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(0,0,0,.1) 0 1px,transparent 1px 3px);transform:skewX(-12deg)}
.glv-patchwin{position:absolute;right:43px;top:30px;width:66px;height:76px;padding:4px;border-radius:7px;background:linear-gradient(135deg,#fff4c4,#a87d2e 40%,#fff0b0 65%,#8c6626);box-shadow:0 4px 10px rgba(0,0,0,.6),inset 0 0 0 1px #fff6d3;transform:rotate(4deg);z-index:2}
.glv-patchwin-c{right:30px;top:20px;width:42px;height:46px;padding:3px;border-radius:5px}
.glv-fabric{position:relative;width:100%;height:100%;border-radius:3px;overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px dashed rgba(255,255,255,.85);box-shadow:inset 0 2px 5px rgba(0,0,0,.7)}
.glv-fabric span{font-size:34px;line-height:1;font-weight:1000;color:#fff;font-family:Impact,"Arial Black",sans-serif;margin-top:-10px}
.glv-patch-sign svg{width:auto!important;margin:auto}.glv-patch-sign.glv-c svg{height:18px!important}
.glv-serial{flex-shrink:0;margin:3px 12px 5px;padding:5px 10px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,220,140,.55);border-bottom:1px solid rgba(255,220,140,.55);background:linear-gradient(90deg,transparent,rgba(255,204,90,.13),transparent);color:#e7c77e;font-size:9px;letter-spacing:1.3px;font-weight:800}
.glv-serial b{font-size:17px;letter-spacing:1px;color:#fff0bd;font-family:Georgia,serif}
.glv-serial.glv-c{justify-content:center;margin:0 6px 2px;padding:1px 4px;font-size:6px;letter-spacing:.4px;white-space:nowrap}.glv-serial.glv-c b{font-size:10px}
.glv-serial.glv-c b{font-size:10px}
.glv-downtown-line{flex-shrink:0;margin:2px 8px 5px;padding:5px 6px;border-radius:4px;background:linear-gradient(90deg,#ffb35c,#ffe5a3 50%,#ff9d65);color:#351744;text-align:center;font-weight:1000;font-size:15px;line-height:1;font-style:italic;letter-spacing:1px;text-shadow:0 1px 0 rgba(255,255,255,.6);white-space:nowrap}
.glv-downtown-line span{font-size:7px;vertical-align:middle;color:#9c315f}
.glv-downtown-line.glv-c{margin:0 5px 2px;padding:3px 2px;font-size:6.5px;letter-spacing:0}
.glv-card .glv-artpanel{flex-shrink:0}
.glv-shine{position:absolute;inset:0;pointer-events:none;z-index:0;overflow:hidden;border-radius:6px}
.glv-shine:after{content:"";position:absolute;top:-30%;bottom:-30%;left:-80%;width:60%;background:linear-gradient(100deg,transparent 0%,rgba(255,255,255,.06) 30%,rgba(255,255,255,.25) 50%,rgba(255,255,255,.06) 70%,transparent 100%);transform:skewX(-20deg);animation:glvSweep 3.6s ease-in-out infinite;mix-blend-mode:screen}
.glv-shine-holo{background:linear-gradient(115deg,rgba(0,255,255,.12),rgba(255,80,220,.15),rgba(255,240,100,.10),rgba(80,255,170,.12),rgba(0,255,255,.12));background-size:300% 300%;animation:glvPrism 4s linear infinite;mix-blend-mode:screen}
.glv-shine-holo:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(115deg,transparent 0 3px,rgba(255,255,255,.16) 3px 4px,transparent 4px 7px);mix-blend-mode:soft-light}
.glv-shine-black:after{background:linear-gradient(100deg,transparent,rgba(255,211,111,.13) 30%,rgba(255,235,175,.38) 50%,rgba(255,211,111,.1) 70%,transparent)}
.glv-card .glv-artpanel{isolation:isolate}
.glv-holo>div:before{content:"";position:absolute;inset:0;pointer-events:none;z-index:0;background:repeating-linear-gradient(115deg,transparent 0 13px,rgba(255,255,255,.07) 13px 16px,transparent 16px 29px),linear-gradient(115deg,rgba(0,220,255,.22),rgba(255,70,200,.23),rgba(255,220,90,.14),rgba(60,255,180,.2),rgba(0,220,255,.22));background-size:auto,300% 300%;animation:glvPrism 4s linear infinite}
.glv-holo .glv-artpanel{z-index:1}
@keyframes glvSweep{0%{left:-80%}65%,100%{left:150%}}
@keyframes glvSweepSmall{to{transform:translateX(40px)}}
@keyframes glvPrism{0%{background-position:0% 0%}50%{background-position:100% 100%}100%{background-position:0% 0%}}
@keyframes glvFrame{0%{background-position:0% 50%}50%{background-position:200% 50%}100%{background-position:0% 50%}}
@keyframes glvBlackGlow{0%,100%{box-shadow:0 0 10px rgba(255,193,65,.45),0 0 0 1px rgba(255,225,145,.5)}50%{box-shadow:0 0 24px rgba(255,193,65,.9),0 0 0 1px rgba(255,225,145,.8)}}

/* 2.74.00 Patch Auto: Game-Worn Jersey */
.glj-card{width:100%;height:100%;padding:7px;border-radius:11px;display:flex;flex-direction:column;position:relative;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:normal}
.glj-card .glj-inner{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;border-radius:7px;overflow:hidden;border:2px solid transparent}
.glj-card:after{content:"";position:absolute;inset:2px;border:1px dashed #fff;opacity:.7;border-radius:9px;pointer-events:none;z-index:5}
.glj-card .glj-head,.glj-card .glj-foot{display:flex;justify-content:space-between;align-items:center;text-transform:uppercase;letter-spacing:.6px;flex-shrink:0;position:relative;z-index:2}
.glj-card .glj-head{height:23px;padding:0 8px;font-size:9px;font-weight:800}
.glj-card .glj-foot{height:22px;padding:0 8px;font-size:8.5px;font-weight:800}
.glj-card .glj-art{height:112px;margin:0 7px;border-radius:5px;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0;isolation:isolate}
.glj-card .glj-patch{position:absolute;right:40px;top:25px;width:76px;height:84px;z-index:2;overflow:visible}
.glj-card .glj-ovr{position:absolute;left:5px;top:5px;z-index:3;min-width:26px;height:26px;padding:0 4px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px}
.glj-card .glj-pos{position:absolute;left:6px;bottom:5px;z-index:3}
.glj-card .glj-team{position:absolute;right:5px;bottom:4px;z-index:3}
.glj-card .glj-rarity{position:absolute;right:5px;top:5px;z-index:3;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:.8px;padding:3px 7px;line-height:12px}
.glj-card .glj-nameplate{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;position:relative;margin:6px 7px 5px;z-index:1}
.glj-card .glj-name-row{display:flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap}
.glj-card .glj-name-row strong{font-size:22px;line-height:1;font-weight:900;text-transform:uppercase;letter-spacing:.1px}
.glj-card .glj-smallpos{font-size:9px;font-weight:900;padding:2px 5px;border-radius:2px;letter-spacing:.5px}
.glj-card .glj-teamline{font-size:9px;line-height:1.1;margin-top:4px;text-transform:uppercase;letter-spacing:1.3px;font-weight:700}
.glj-card .glj-odds{font-size:8px;line-height:1;margin-top:4px;font-weight:600;opacity:.85}
.glj-card .glj-sign{height:48px;flex-shrink:0;margin:0 7px 4px;position:relative;display:flex;align-items:center;z-index:2}
.glj-card .glj-sig{flex:1;display:flex;align-items:center;justify-content:center;min-width:0;height:100%}
.glj-card .glj-sig svg{width:100%;height:42px}
.glj-card .glj-artshine{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden}
.glj-card .glj-artshine:after{content:"";position:absolute;top:-40%;bottom:-40%;left:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.20),transparent);transform:translateX(-180%) skewX(-20deg);animation:pmShine 5s ease-in-out infinite}
.glj-card:after{border:2px dashed #f5f3e8;opacity:.95;inset:2px}
.glj-card .glj-head{color:#fff;background:linear-gradient(90deg,var(--jink),var(--jband) 50%,var(--jink));box-shadow:inset 0 -3px 0 #fff,inset 0 -5px 0 var(--jsecondary)}
.glj-card .glj-art{border:0;box-shadow:0 0 0 2px var(--jink),0 0 0 3px #a5b1b8}
.glj-card .glj-patch{transform:rotate(-3deg);filter:drop-shadow(0 3px 3px rgba(0,10,30,.65))}
.glj-card .glj-ovr{background:#fff;color:var(--jink);border:2px solid var(--jink);border-radius:4px;box-shadow:0 2px 3px #0005;font-style:italic}
.glj-card .glj-rarity{background:#fff;color:var(--jink);border-bottom:3px solid var(--jink);transform:skewX(-8deg);box-shadow:0 2px 4px #0005}
.glj-card .glj-nameplate{background: repeating-linear-gradient(90deg,rgba(255,255,255,.055) 0 1px,transparent 1px 3px), linear-gradient(180deg,var(--jplate),var(--jink)); color:#fff;outline:1px dashed var(--jstitch);outline-offset:-4px;border:2px solid var(--jink);border-radius:3px;box-shadow:0 2px 0 var(--jsecondary),0 4px 7px var(--jshadow)}
.glj-card .glj-name-row strong{font-style:italic;color:#fff;text-shadow:0 1px 0 var(--jsecondary),0 2px 0 var(--jsecondary),0 3px 2px #0008}
.glj-card .glj-smallpos{background:#e9eef0;color:var(--jink)}
.glj-card .glj-teamline{color:#dce5eb}
.glj-card .glj-teamline span{font-size:8px;color:#fff;margin:0 5px}
.glj-card .glj-odds{color:#d5e4ef}
.glj-card .glj-sign{border:1.5px dashed #8194a2;border-radius:4px;background:linear-gradient(100deg,#fff,#f7f6ee 70%,#e6e8e5);box-shadow:inset 0 1px 3px #0002}
.glj-card .glj-stamp{width:91px;height:39px;flex:none;margin-right:5px;transform:rotate(-6deg);border:2px solid #b52d32;outline:1px solid #b52d3290;outline-offset:-4px;border-radius:4px;color:#b52d32;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:repeating-linear-gradient(120deg,transparent 0 8px,rgba(255,255,255,.3) 8px 9px);opacity:.95}
.glj-card .glj-stamp b{font-size:10px;line-height:.95;font-weight:1000;letter-spacing:.4px}
.glj-card .glj-stamp-top{font-size:6px;line-height:1;font-weight:900;letter-spacing:.7px;margin-bottom:2px}
.glj-card .glj-foot{background:var(--jink);color:#fff;box-shadow:inset 0 3px 0 var(--jsecondary)}
.glj-card .glj-patch{right:45px}
.glj-card .glj-head{background:linear-gradient(180deg,var(--jink) 0 17px,var(--jsecondary) 17px 19px,#fff 19px 20px,transparent 20px);padding-bottom:3px}
.glj-card .glj-inner:after{right:3px}
.glj-card .glj-stamp{width:94px}
.glj-card .glj-sign{height:45px;margin-bottom:7px}
.glj-card .glj-stamp{height:37px}
.glj-card .glj-artshine:after{opacity:.8}
.glj-card,.glj-card *{box-sizing:border-box}
.glj-card{text-align:initial;line-height:normal;font-style:normal}
.glj-artwork{position:absolute;inset:0;pointer-events:none}
.glj-back{position:absolute;inset:0;width:100%;height:100%}
.glj-card .glj-name-row{width:100%;min-width:0;padding:0 5px}
.glj-card .glj-name-row strong{min-width:0;white-space:nowrap;text-align:center;padding:0 2px}
.glj-card .glj-smallpos{flex:none}
.glj-card .glj-teamline{max-width:calc(100% - 12px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.glj-card .glj-teamline span{font-size:8px;color:#fff;margin:0 5px}
.glj-card .glj-sig svg{height:38px;margin:0 auto}
.glj-card .glj-stamp b{white-space:nowrap}
.glj-card .glj-artshine:after{animation:gljShine 5s ease-in-out infinite}
@keyframes gljShine{0%,15%{transform:translateX(-180%) skewX(-20deg)}65%,100%{transform:translateX(420%) skewX(-20deg)}}
.glj-c.glj-card{padding:5px;border-radius:9px}
.glj-c.glj-card:after{inset:1.5px;border-width:1.5px;border-radius:7px}
.glj-c .glj-inner{border-radius:5px}
.glj-c .glj-head{height:15px;padding:0 4px 2px;font-size:5.7px;letter-spacing:.1px;background:linear-gradient(180deg,var(--jink) 0 11px,var(--jsecondary) 11px 12px,#fff 12px 13px,transparent 13px);box-shadow:none}
.glj-c .glj-art{height:76px;margin:0 6px;box-shadow:0 0 0 1px var(--jink),0 0 0 2px #a5b1b8}
.glj-c .glj-patch{right:4px;top:14px;width:37px;height:43px}
.glj-c .glj-ovr{left:3px;top:3px;min-width:17px;height:17px;padding:0 2px;font-size:9px;border-width:1px}
.glj-c .glj-rarity{right:3px;top:3px;font-size:5.5px;letter-spacing:.1px;padding:1px 3px;line-height:8px;border-bottom-width:2px}
.glj-c .glj-pos{left:3px;bottom:3px}
.glj-c .glj-pos>span{min-width:22px!important;padding:1px 3px!important;font-size:8px!important}
.glj-c .glj-team{right:2px;bottom:2px;transform:scale(.7);transform-origin:right bottom}
.glj-c .glj-nameplate{margin:3px 5px;outline-offset:-2px;border-width:1px}
.glj-c .glj-name-row{padding:0 2px;gap:2px}
.glj-c .glj-name-row strong{line-height:1.15;letter-spacing:0;text-shadow:0 1px 0 var(--jsecondary),0 1px 2px #0008}
.glj-c .glj-smallpos{font-size:5.5px;padding:1px 2px;letter-spacing:0}
.glj-c .glj-teamline{font-size:4.9px;letter-spacing:0;margin-top:3px;max-width:100%;white-space:normal;line-height:1.15}
.glj-c .glj-teamline span{font-size:5px;margin:0 1px}
.glj-c .glj-odds{font-size:5.5px;margin-top:2px;line-height:1.15}
.glj-c .glj-sign{height:29px;margin:0 5px 4px;border-width:1px}
.glj-c .glj-sig svg{height:24px}
.glj-c .glj-stamp{width:39px;height:24px;margin-right:3px;border-width:1px;outline-offset:-2px;outline-width:.5px;border-radius:2px}
.glj-c .glj-stamp b{font-size:4.8px;letter-spacing:0;line-height:1}
.glj-c .glj-stamp-top{font-size:3.8px;letter-spacing:0;margin-bottom:1px}
.glj-c .glj-foot{height:14px;padding:0 4px;font-size:6px;letter-spacing:.1px;box-shadow:inset 0 2px 0 var(--jsecondary)}
.glj-stats{position:relative}
.glj-stats:after{content:"";position:absolute;inset:2px;border:2px dashed #f5f3e8;border-radius:9px;pointer-events:none;z-index:5}
.glj-card:not(.glj-c){container-type:inline-size;container-name:glj}
@container glj (max-width:260px){
.glj-card:not(.glj-c) .glj-patch{right:29px;top:27px;width:56px;height:68px}
.glj-card:not(.glj-c) .glj-team{transform:scale(.78);transform-origin:right bottom}
.glj-card:not(.glj-c) .glj-name-row{padding:0 3px;gap:4px}
.glj-card:not(.glj-c) .glj-teamline{font-size:8px;letter-spacing:.4px}
.glj-card:not(.glj-c) .glj-stamp{width:76px}
.glj-card:not(.glj-c) .glj-stamp b{font-size:8.5px;letter-spacing:0}
}
@media(prefers-reduced-motion:reduce){.glj-card .glj-artshine:after{animation:none}}

/* 2.75.00 Techno */
.glt-card .glt-inner{height:100%;border:1px solid;border-radius:6px;overflow:hidden;display:flex;flex-direction:column;position:relative;isolation:isolate}
.glt-card .glt-head,.glt-card .glt-foot{display:flex;align-items:center;justify-content:space-between;flex:none;padding:0 9px;text-transform:uppercase;position:relative;z-index:2;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:8px;font-weight:700;letter-spacing:.6px}
.glt-card .glt-head{height:22px}
.glt-card .glt-foot{height:21px;font-size:7.5px}
.glt-card .glt-art{height:148px;margin:0 6px;position:relative;flex:none;overflow:hidden;display:flex;align-items:center;justify-content:center;isolation:isolate}
.glt-card .glt-ovr{position:absolute;left:5px;top:5px;z-index:3;min-width:28px;height:26px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:900;font-style:italic;padding:0 4px}
.glt-card .glt-number{position:relative;z-index:2;color:#fff;font-size:62px;font-weight:900;font-style:italic;letter-spacing:-2px;line-height:.85;text-shadow:0 2px 0 rgba(0,0,0,.35),0 6px 14px rgba(0,0,0,.4)}
.glt-card .glt-pos{position:absolute;left:6px;bottom:5px;z-index:3;font-size:11px;font-weight:900;letter-spacing:.6px;padding:4px 8px;line-height:1;background:var(--team);border:1px solid var(--team2)}
.glt-card .glt-team{position:absolute;right:5px;bottom:4px;z-index:3;line-height:0}
.glt-card .glt-badge{position:absolute;right:5px;top:5px;z-index:3;font-size:10px;font-weight:900;letter-spacing:1.4px;padding:4px 9px;line-height:1}
.glt-card .glt-fx{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden}
.glt-card .glt-t-name{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;position:relative}
.glt-card .glt-name{font-size:25px;line-height:1;font-weight:900;text-transform:uppercase;letter-spacing:.2px;white-space:nowrap}
.glt-card .glt-sub{font-size:8px;line-height:1;letter-spacing:1.3px;font-weight:700}
.glt-card .glt-value{display:flex;flex-direction:column;justify-content:center;align-items:flex-end;text-align:right}
.glt-card .glt-value small{font-size:7px;font-weight:800;letter-spacing:1.3px;line-height:1;margin-bottom:3px}
.glt-card .glt-value>b{font-size:21px;line-height:1;font-weight:900;white-space:nowrap;font-variant-numeric:tabular-nums}
.glt-card.glt-t1:before,.glt-card.glt-t1:after{content:"";position:absolute;width:32px;height:32px;pointer-events:none;z-index:5}
.glt-card.glt-t1:before{top:-1px;left:-1px;border-top:3px solid #19f4ff;border-left:3px solid #19f4ff;border-radius:11px 0 0 0}
.glt-card.glt-t1:after{bottom:-1px;right:-1px;border-bottom:3px solid #ff2bd6;border-right:3px solid #ff2bd6;border-radius:0 0 11px 0}
.glt-card.glt-t1 .glt-head{color:#a9faff}
.glt-card.glt-t1 .glt-head span:last-child{color:#ff67e4}
.glt-card.glt-t1 .glt-art{clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px);box-shadow:inset 0 0 0 1px #19f4ff80}
.glt-card.glt-t1 .glt-number{text-shadow:0 0 3px #fff,0 0 10px #19f4ff,0 0 24px #00cfff,0 3px 0 #082039}
.glt-card.glt-t1 .glt-ovr{background:#06101f;color:#19f4ff;border:1px solid #19f4ff;box-shadow:0 0 8px #19f4ff55;clip-path:polygon(0 0,100% 0,100% 75%,75% 100%,0 100%)}
.glt-card.glt-t1 .glt-badge{background:linear-gradient(90deg,#19f4ff,#b1ffff);color:#03121f;clip-path:polygon(7px 0,100% 0,100% 100%,0 100%);box-shadow:0 0 10px #19f4ff}
.glt-card.glt-t1 .glt-pos{border-color:#ff2bd6;color:#fff}
.glt-card.glt-t1 .glt-kicker{display:flex;align-items:center;gap:8px;font-size:8px;letter-spacing:1.8px;font-weight:800;color:#c2cbd4;margin-bottom:4px}
.glt-card.glt-t1 .glt-kicker span{width:43px;height:1px;background:linear-gradient(90deg,transparent,#19f4ff)}
.glt-card.glt-t1 .glt-kicker span:last-child{transform:scaleX(-1)}
.glt-card.glt-t1 .glt-name{font-style:italic;letter-spacing:.5px;text-shadow:0 0 12px #19f4ff70;margin-bottom:5px}
.glt-card.glt-t1 .glt-sub{display:flex;align-items:center;gap:7px;color:#ff6ce4}
.glt-card.glt-t1 .glt-sub i{width:3px;height:3px;background:var(--team2);transform:rotate(45deg)}
.glt-card.glt-t1 .glt-power{height:43px;flex:none;margin:0 6px 5px;display:flex;align-items:center;gap:7px;padding:4px 9px 4px 5px;background:linear-gradient(100deg,#07283a,#091224 55%,#210c30);border:1px solid #167d91;clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,9px 100%,0 calc(100% - 9px))}
.glt-card .glt-chipicon{width:34px;height:34px;color:#19f4ff;filter:drop-shadow(0 0 3px #19f4ff)}
.glt-card .glt-chipicon svg{width:100%;height:100%}
.glt-card .glt-powerinfo{flex:1}
.glt-card .glt-powerinfo>b{font-size:8px;letter-spacing:1.5px;color:#a4faff}
.glt-card .glt-segments{display:flex;gap:2px;margin-top:6px}
.glt-card .glt-segments i{height:7px;flex:1;background:#19f4ff;transform:skewX(-15deg);box-shadow:0 0 4px #19f4ff80}
.glt-card .glt-segments i:nth-child(n+9){background:#ff2bd6;box-shadow:0 0 4px #ff2bd680}
.glt-card.glt-t1 .glt-value{padding-left:9px;border-left:1px solid #ff2bd680;height:30px}
.glt-card.glt-t1 .glt-value small{color:#ff72e5}
.glt-card.glt-t1 .glt-value>b{color:#fff;text-shadow:0 0 9px #ff2bd6}
.glt-card.glt-t1 .glt-value b span{color:#ffd75e;font-size:13px;vertical-align:2px}
.glt-card.glt-t1 .glt-foot{color:#b8c4d2}
.glt-card.glt-t1 .glt-foot span:first-child{color:#19f4ff}
.glt-card.glt-t1 .glt-fx:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 30%,#19f4ff12 50%,transparent 70%);animation:gltScan 4.5s linear infinite}
.glt-card.glt-t2 .glt-head{color:#cfff9c;background:linear-gradient(90deg,#0a4036,var(--team) 65%,#06332e);margin:3px 6px 0;padding:0 7px;height:21px}
.glt-card.glt-t2 .glt-head span:last-child{font-size:7px;color:#d7ff9e}
.glt-card.glt-t2 .glt-art{border:1px solid #8eef46a0;background:#03251f}
.glt-card.glt-t2 .glt-number{text-shadow:-2px 0 #b6ff3b80,2px 0 #00e5ff70,0 0 15px #b6ff3b90,0 3px 2px #001c15}
.glt-card.glt-t2 .glt-ovr{background:#c5ff55;color:#06251d;border-radius:0;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-style:normal}
.glt-card.glt-t2 .glt-badge{background:#031e1ee8;border:1px solid #c5ff55;color:#c5ff55;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace}
.glt-card.glt-t2 .glt-pos{background:var(--team);border-color:#b6ff3b;color:#eaffd4}
.glt-card.glt-t2 .glt-fx{background:repeating-linear-gradient(0deg,rgba(0,0,0,.14) 0 1px,transparent 1px 3px)}
.glt-card.glt-t2 .glt-fx:after{content:"";position:absolute;left:0;right:0;height:25%;top:0;background:linear-gradient(180deg,transparent,#b6ff3b12 85%,#d5ff8b55 100%);animation:gltScan 4s linear infinite}
.glt-card.glt-t2 .glt-t-name{align-items:flex-start;text-align:left;padding:0 10px;margin:4px 6px 5px;border-left:3px solid #c5ff55;background:linear-gradient(90deg,#b6ff3b18,transparent);flex-direction:column}
.glt-card.glt-t2 .glt-name{font-size:24px;letter-spacing:1px;color:#f3ffe8;margin-bottom:4px}
.glt-card.glt-t2 .glt-sub{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#b6e99a;letter-spacing:.8px}
.glt-card .glt-readout{height:59px;flex:none;margin:0 6px 5px;display:flex;border:1px solid #7bd94380;background:#01151cbb}
.glt-card .glt-stats{flex:1;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:4px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace}
.glt-card .glt-stat{display:grid;grid-template-columns:58px 17px 1fr;align-items:center;gap:4px;font-size:7px;line-height:1;color:#c8e8c2}
.glt-card .glt-stat b{font-size:10px;color:#fff;text-align:right}
.glt-card .glt-stat>div{height:6px;background:#173c34;overflow:hidden}
.glt-card .glt-stat i{display:block;height:100%;background:repeating-linear-gradient(90deg,#b6ff3b 0 5px,#53a934 5px 7px)}
.glt-card.glt-t2 .glt-value{width:91px;align-items:center;justify-content:center;border-left:1px solid #7bd94380;background:linear-gradient(180deg,#c5ff55,#9ce536);color:#06251d}
.glt-card.glt-t2 .glt-value small{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:7px;letter-spacing:.7px;margin:0}
.glt-card.glt-t2 .glt-value>b{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:24px;letter-spacing:-1.5px;margin:4px 0 3px}
.glt-card.glt-t2 .glt-foot{color:#a9c9b8}
.glt-card.glt-t2 .glt-foot span:first-child{color:#c5ff55}
.glt-card.glt-t3 .glt-head{height:23px;color:#fff;font-family:inherit;font-style:italic;font-weight:900;letter-spacing:1px}
.glt-card.glt-t3 .glt-head span:last-child{color:#ffb6ee}
.glt-card.glt-t3 .glt-art{border:1px solid #ff70df;box-shadow:0 0 10px #ff2bd650}
.glt-card.glt-t3 .glt-number{text-shadow:-2.5px -1px 0 #19edff,2.5px 1px 0 #ff168f,0 4px 0 #35105e,0 8px 14px #10021f}
.glt-card.glt-t3 .glt-ovr{background:#17052e;color:#fff27a;border:1px solid #fff27a;border-radius:3px;box-shadow:0 0 7px #17052e}
.glt-card.glt-t3 .glt-badge{background:#17052e;color:#fff;border:1px solid #fff;font-style:italic;transform:skewX(-10deg);text-shadow:1px 0 #19edff,-1px 0 #ff2bd6;box-shadow:0 0 8px #ff2bd6}
.glt-card.glt-t3 .glt-pos{background:#17052ee8;border-color:#4ff5ff;color:#9ffaff}
.glt-card.glt-t3 .glt-fx:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 4px);mix-blend-mode:screen}
.glt-card.glt-t3 .glt-t-name{margin:7px 7px 6px;background:linear-gradient(180deg,#fff 0%,#dce2ee 22%,#8995ad 48%,#343b55 50%,#e6eaf5 52%,#b9c3d5 78%,#fff 100%);color:#150b2c;clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%);box-shadow:inset 0 2px 0 #fff,inset 0 -3px 0 #596078}
.glt-card.glt-t3 .glt-name{position:relative;font-size:26px;font-style:italic;color:#160b30;letter-spacing:-.3px;text-shadow:-1.5px 0 #00cfe8,1.5px 0 #ff209f,0 1px 0 #fff;margin:3px 0 4px}
.glt-card.glt-t3 .glt-name:before{content:"";position:absolute;left:-6px;top:7px;width:5px;height:2px;background:#00b8d4}
.glt-card.glt-t3 .glt-name:after{content:"";position:absolute;right:-8px;top:17px;width:6px;height:2px;background:#ff209f}
.glt-card.glt-t3 .glt-sub{font-size:7.5px;font-weight:900;color:#04234c;letter-spacing:1.5px}
.glt-card .glt-sub2{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:7px;line-height:1;font-weight:800;letter-spacing:1px;color:#24133d}
.glt-card .glt-synbottom{height:36px;flex:none;margin:0 7px 4px;display:flex;align-items:center;justify-content:space-between;padding:0 8px;border-top:1px solid #ff4de080;border-bottom:1px solid #25eaff70;background:linear-gradient(90deg,#ff2bd61c,var(--team80) 60%,#25eaff14)}
.glt-card .glt-synlogo{font-size:21px;line-height:.85;font-weight:1000;font-style:italic;letter-spacing:1px;color:#fff;text-shadow:-2px 0 #ff2bd6,2px 0 #19f4ff,0 0 10px #ff2bd6;animation:gltGlitch 5s steps(1,end) infinite}
.glt-card .glt-synlogo span{display:block;font-size:6.5px;line-height:1;letter-spacing:1.8px;text-shadow:none;color:#ffb6ee;margin-top:3px;font-style:normal}
.glt-card.glt-t3 .glt-value{flex-direction:column;align-items:flex-end}
.glt-card.glt-t3 .glt-value small{color:#62f1ff;font-size:6.5px;margin-bottom:2px}
.glt-card.glt-t3 .glt-value>b{font-size:20px;font-style:italic;color:#fff27a;text-shadow:0 0 8px #ffb52e66}
.glt-card.glt-t3 .glt-value em{font-size:8px;font-style:normal;letter-spacing:.5px;color:#fff;text-shadow:none}
.glt-card.glt-t3 .glt-foot{color:#e6c6f5}
.glt-card.glt-t3 .glt-foot span:first-child{color:#ff7ce7}
.glt-card .glt-art{height:132px}
.glt-card.glt-t1 .glt-t-name{padding:2px 0}
.glt-card.glt-t1 .glt-power{height:42px}
.glt-card.glt-t2 .glt-readout{height:52px}
.glt-card.glt-t2 .glt-name{font-size:23px}
.glt-card.glt-t3 .glt-t-name{margin:6px 7px}
.glt-card.glt-t3 .glt-synbottom{height:38px}
.glt-card.glt-t3 .glt-name:before,.glt-card.glt-t3 .glt-name:after{content:attr(data-text);position:absolute;inset:0;left:0;top:0;width:100%;height:auto;background:none;text-shadow:none;pointer-events:none}
.glt-card.glt-t3 .glt-name:before{color:#00b6d0;transform:translate(-3px,-1px);clip-path:polygon(0 18%,100% 18%,100% 35%,0 35%);z-index:-1}
.glt-card.glt-t3 .glt-name:after{color:#f00091;transform:translate(3px,1px);clip-path:polygon(0 64%,100% 64%,100% 78%,0 78%);z-index:-1}
.glt-card.glt-t3 .glt-name{isolation:isolate}
.glt-card.glt-t3 .glt-number{filter:drop-shadow(0 2px 4px #18052f) drop-shadow(0 0 8px #25063eaa)}
.glt-card.glt-t1 .glt-art{height:140px}
.glt-card.glt-t1 .glt-head{background:linear-gradient(90deg,var(--team),#06101f 45%,#06101f 75%,var(--team));border-bottom:1px solid var(--team2)}
.glt-card.glt-t1 .glt-head,.glt-card.glt-t3 .glt-head,.glt-card.glt-t2 .glt-head{height:22px}
.glt-card.glt-t3 .glt-head{background:linear-gradient(90deg,var(--team),transparent 45%,transparent 75%,var(--team));}
.glt-card.glt-t2 .glt-t-name:after{content:"DAL";position:absolute;right:8px;top:50%;transform:translateY(-50%) skewX(-10deg);padding:5px 9px;background:var(--team);border:1px solid var(--team2);color:#fff;font-size:12px;font-weight:900;letter-spacing:1px}
.glt-card .glt-stat{grid-template-columns:58px 17px 1fr;gap:6px}

.glt-card,.glt-card *{box-sizing:border-box}
.glt-card{text-align:left;line-height:normal;font-style:normal;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;text-transform:none}
.glt-card .glt-inner{flex:1;min-height:0;height:auto}
.glt-artwork{position:absolute;inset:0;pointer-events:none;z-index:-1;background-size:100% 100%;background-repeat:no-repeat}
.glt-card .glt-head{border-bottom:2px solid var(--team2)}
.glt-card .glt-name{max-width:100%;width:100%;overflow:hidden;text-overflow:clip}
.glt-card .glt-sub,.glt-card .glt-kicker{max-width:100%;white-space:nowrap;text-transform:uppercase}
.glt-card.glt-t1 .glt-kicker{padding:0 6px;gap:5px;width:100%;justify-content:center}
.glt-card.glt-t1 .glt-kicker span{flex:0 1 43px;min-width:5px}
.glt-card .glt-t-name .glt-sub{overflow:hidden;text-overflow:ellipsis;max-width:100%}
.glt-card .glt-sub i{background:var(--team2)}
.glt-card.glt-t2 .glt-t-name:after{content:attr(data-team);background:var(--header);color:#fff;border-color:var(--team2)}
.glt-card.glt-t2 .glt-t-name{border-left-color:var(--teamaccent)}
.glt-card .glt-pos{background:var(--header);color:#fff;border-color:var(--team2);font-family:inherit}
.glt-card .glt-foot{gap:3px;white-space:nowrap}
.glt-card .glt-foot span:last-child{overflow:hidden;text-overflow:ellipsis}
.glt-card .glt-teamline{height:2px;flex:none;margin:0 6px;background:linear-gradient(90deg,var(--team),var(--team2),var(--team))}
.glt-stats{border-color:var(--team2)}
@keyframes gltScan{0%{transform:translateY(-100%)}75%,100%{transform:translateY(450%)}}
@keyframes gltPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.06)}}
@keyframes gltGlitch{0%,92%,100%{transform:none;filter:none}93%{transform:translateX(2px);filter:brightness(1.3)}95%{transform:translateX(-1px)}96%{transform:none}}

.glt-compact .glt-head,.glt-compact.glt-card .glt-head{height:15px;padding:0 4px;font-size:5.5px;letter-spacing:0;margin:0}
.glt-compact.glt-card .glt-head span:last-child{font-size:5.5px}
.glt-compact.glt-card .glt-art{height:72px;margin:0 4px}
.glt-compact .glt-ovr,.glt-compact.glt-card .glt-ovr{left:2px;top:2px;min-width:16px;height:16px;font-size:9px;padding:0 2px}
.glt-compact.glt-card .glt-badge{right:2px;top:2px;font-size:5.5px;letter-spacing:.3px;padding:2px 3px}
.glt-compact.glt-card .glt-pos{left:2px;bottom:2px;font-size:6px;padding:2px 3px;letter-spacing:0}
.glt-compact.glt-card .glt-team{right:2px;bottom:2px}
.glt-compact.glt-card .glt-t-name{margin:2px 4px;padding:1px 3px}
.glt-compact.glt-card .glt-name{margin:1px 0 2px;line-height:1.15;letter-spacing:0}
.glt-compact.glt-card .glt-kicker{font-size:5px;letter-spacing:0;margin-bottom:1px;padding:0}
.glt-compact.glt-card .glt-kicker span{display:none}
.glt-compact.glt-card .glt-sub,.glt-compact.glt-card .glt-sub2{font-size:5px;letter-spacing:0;line-height:1.1}
.glt-compact.glt-card .glt-sub{gap:2px}
.glt-compact.glt-card .glt-sub i{display:none}
.glt-compact.glt-card .glt-kicker{overflow:hidden;text-overflow:ellipsis;display:block;text-align:center}
.glt-compact.glt-card.glt-t2 .glt-t-name:after{display:none}
.glt-compact.glt-card .glt-power{height:23px;margin:0 4px 2px;padding:1px 3px;gap:3px}
.glt-compact.glt-card .glt-chipicon{width:15px;height:15px}
.glt-compact.glt-card .glt-powerinfo>b{display:none}
.glt-compact.glt-card .glt-segments{margin-top:0;gap:1px}
.glt-compact.glt-card .glt-segments i{height:5px}
.glt-compact.glt-card .glt-value small{display:none}
.glt-compact.glt-card .glt-value>b{font-size:10px;letter-spacing:0;margin:0}
.glt-compact.glt-card .glt-value em,.glt-compact.glt-card .glt-value b span{display:none}
.glt-compact.glt-card .glt-value{height:auto;padding-left:2px}
.glt-compact.glt-card .glt-readout{height:29px;margin:0 4px 2px}
.glt-compact.glt-card .glt-stats{padding:2px 3px;gap:2px;min-width:0}
.glt-compact.glt-card .glt-stat{grid-template-columns:1fr 10px;font-size:4.8px;gap:1px}
.glt-compact.glt-card .glt-stat b{font-size:5.5px}
.glt-compact.glt-card .glt-stat>div{display:none}
.glt-compact.glt-card .glt-stat:nth-child(3){display:none}
.glt-compact.glt-card.glt-t2 .glt-value{width:44px;padding:0}
.glt-compact.glt-card .glt-synbottom{height:23px;margin:0 4px 2px;padding:0 3px}
.glt-compact.glt-card .glt-synlogo{font-size:10px;letter-spacing:0;text-shadow:-1px 0 #ff2bd6,1px 0 #19f4ff}
.glt-compact.glt-card .glt-synlogo span{display:none}
.glt-compact.glt-card .glt-foot{height:13px;padding:0 4px;font-size:5px;letter-spacing:0}
.glt-compact.glt-card .glt-foot span:nth-child(2){display:none}
.glt-compact.glt-card:before,.glt-compact.glt-card:after{width:15px;height:15px}

.glt-card:not(.glt-compact){container-type:inline-size;container-name:glt}
@container glt (max-width:260px){
.glt-card .glt-name{letter-spacing:0}
.glt-card .glt-kicker{letter-spacing:.8px;font-size:7px}
.glt-card .glt-sub{letter-spacing:.5px;font-size:7px}
.glt-card .glt-foot{font-size:6.5px;letter-spacing:0;padding:0 5px}
.glt-card.glt-t2 .glt-t-name:after{right:4px;padding:3px 5px;font-size:9px}
}
@media(prefers-reduced-motion:reduce){.glt-card,.glt-card *,.glt-card:before,.glt-card:after,.glt-card *:before,.glt-card *:after{animation:none!important}}

.glt-card.glt-t2:not(.glt-compact) .glt-name{width:calc(100% - 55px)}
.glt-card.glt-t2:not(.glt-compact) .glt-sub{max-width:calc(100% - 55px)}
@media (max-width:420px){.glt-card.glt-t2:not(.glt-compact) .glt-t-name:after{right:3px;padding:4px 6px;font-size:10px}}
.glt-compact.glt-card.glt-t3 .glt-name{color:#fff;text-shadow:-.7px 0 #00cfe8,.7px 0 #ff209f,0 0 2px #160b30,0 1px 2px #160b30}
.glt-card:not(.glt-compact).glt-t3 .glt-t-name{background:linear-gradient(180deg,#fff 0%,#dce2ee 20%,#b7c0d0 35%,#929db2 78%,#e6eaf5 90%,#fff 100%)}

/* 2.76.00: fit draft information and ratings on compact card backs */
[data-gl-card-stats]{min-width:0;max-width:100%}
[data-gl-card-stats]>div{box-sizing:border-box;min-width:0}
[data-gl-card-stats]>div>*{flex-shrink:0;min-width:0}
[data-gl-card-stats]>div>div:nth-child(5){flex:1 1 0;min-height:0}
.gl-stats-compact,.gl-stats-compact *{box-sizing:border-box}
.gl-stats-compact>div{padding:4px 5px!important;line-height:1.1}
.gl-stats-compact>div>div:nth-child(1){font-size:5.5px!important;letter-spacing:0!important;white-space:nowrap}
.gl-stats-compact>div>div:nth-child(2){margin-top:3px!important;gap:3px!important}
.gl-stats-compact>div>div:nth-child(2)>div:first-child{min-width:22px!important;height:22px!important;font-size:11px!important;border-radius:5px!important}
.gl-stats-compact>div>div:nth-child(2)>div:nth-child(2)>div:first-child{font-size:8.5px!important;line-height:1.05!important;overflow-wrap:anywhere}
.gl-stats-compact>div>div:nth-child(2)>div:nth-child(2)>div:last-child{gap:3px!important;margin-top:1px!important;font-size:6px;line-height:1}
.gl-stats-compact>div>div:nth-child(2)>div:nth-child(2)>div:last-child>*{font-size:6px!important}
.gl-stats-compact>div>div:nth-child(3){font-size:6.5px!important;line-height:1.15!important;margin-top:3px!important;overflow-wrap:anywhere}
.gl-stats-compact>div>div:nth-child(3)>div:first-child{display:inline;margin-right:3px}
.gl-stats-compact [data-gl-draft]{font-size:6.5px!important;margin:1px 0!important}
.gl-stats-compact>div>div:nth-child(4){font-size:6.5px!important;margin-top:3px!important;letter-spacing:0!important}
.gl-stats-compact>div>div:nth-child(5){gap:1px!important;margin-top:2px!important}
.gl-stats-compact>div>div:nth-child(5)>div{gap:2px!important;min-height:0}
.gl-stats-compact>div>div:nth-child(5)>div>div:first-child{width:0!important;flex:1 1 0;font-size:6.5px!important;line-height:1!important;overflow-wrap:anywhere}
.gl-stats-compact>div>div:nth-child(5)>div>div:nth-child(2){flex:0 1 16px!important;min-width:4px;height:4px!important}
.gl-stats-compact>div>div:nth-child(5)>div>div:last-child{width:12px!important;font-size:6.5px!important;text-align:right;flex:none}
.gl-stats-compact>div>div:nth-child(6){font-size:5.5px!important;margin-top:2px!important;line-height:1!important}

`;

// ---- cards ----
// Card color comes from the pack (blue Rising Stars, crimson Stars, gold Legends, plus a themed Season pack); rarity is a finish layered on top.
interface PackSkin { a: string; b: string; ink: string; edge: string }
const PCOL: Record<PackId, PackSkin> = {
  rookie: { a: "#2f7bff", b: "#0a2c78", ink: "#ffffff", edge: "#9cc4ff" },
  stars: { a: "#e0314f", b: "#5a0a1f", ink: "#ffffff", edge: "#ffb3c0" },
  legends: { a: "#f6d160", b: "#c2901e", ink: "#2b1a02", edge: "#fff0b0" },
  standard: { a: "#7b858f", b: "#30373e", ink: "#ffffff", edge: "#d3dae1" },
  potw: { a: "#19c26c", b: "#04502b", ink: "#ffffff", edge: "#b9ffd9" },
  boom: { a: "#d6141e", b: "#120608", ink: "#ffffff", edge: "#ff9a8a" },
  season: SEASON_THEME[seasonOf()].skin,
  free: { a: "#1fd37a", b: "#05261a", ink: "#ffffff", edge: "#d6ffe9" },
  rb1: { a: "#8a3dff", b: "#1a0833", ink: "#ffffff", edge: "#e2c8ff" },
  rb2: { a: "#c41a3a", b: "#2a0a10", ink: "#ffffff", edge: "#ffd0a8" },
  rb3: { a: "#d4b14a", b: "#050510", ink: "#ffffff", edge: "#ffe9a8" },
};
const skinOf = (card: Card): PackSkin => {
  const id = isChaseCard(card) ? originPack(card) : sourceOf(card);
  if (id === "season" || playerOf(card.playerId).season) {
    const sid = playerOf(card.playerId).season;
    if (sid) return SEASON_THEME[sid].skin;
  }
  return PCOL[id] ?? PCOL.free;
};
// Player of the Week cards are always emerald, whichever pack they come from.
const POTW_SKIN: PackSkin = { a: "#20d97d", b: "#06603a", ink: "#ffffff", edge: "#c8ffe2" };
const POTWP = ["#1fd37a", "#7dffb8", "#eafff3", "#ffffff", "#0fa85e", "#ffe27a"];
const BOOMP = ["#ff3b1f", "#ffb000", "#fff1a8", "#ffffff", "#ff6a2a", "#8f0a12"];
const FINISH: Partial<Record<RarityId, string>> = {
  kings: "linear-gradient(135deg, #f1e6ff, #9a63ff 30%, #ffd76a 52%, #9a63ff 74%, #e6d4ff)",
  walls: "repeating-linear-gradient(0deg, #bff0ff 0 7px, #1f9fbf 7px 9px)",
  phenom: "linear-gradient(135deg, #fff4d0, #ff7a2f 28%, #ffd24a 50%, #ff3b6e 72%, #7c2bff)",
  silver: "repeating-linear-gradient(100deg, #f4f6f8 0 3px, #aab3bd 3px 6px, #dfe4e9 6px 9px)",
  gold: "linear-gradient(135deg, #fff3b0, #e0b030 35%, #fff0a0 55%, #b8860b)",
  potw: "linear-gradient(135deg, #eafff3, #19d27a 28%, #067a40 50%, #8dffc2 72%, #0fb866)",
  auto: "linear-gradient(120deg, #7dffe0, #8cb4ff, #e08cff, #ffe08c, #7dffe0)",
  super: RAINBOW,
};
const INSERT_ICON: Partial<Record<RarityId, string>> = { kings: "♛", walls: "▦", phenom: "✦" };
const INSERT_FX: Record<string, string[]> = {
  kings: ["rgba(170,120,255,0.95)", "rgba(255,215,106,0.9)", "#c8a2ff", "#ffd76a", "#ffffff", "#9a63ff"],
  walls: ["rgba(40,190,225,0.95)", "rgba(200,245,255,0.9)", "#7fe3f5", "#27b6d6", "#ffffff", "#b8f3ff"],
  phenom: ["rgba(255,130,50,0.95)", "rgba(255,215,90,0.9)", "#ff7a2f", "#ffd24a", "#ffffff", "#ff4d6d"],
};
const BADGE: Record<RarityId, [string, string]> = {
  kings: ["linear-gradient(180deg, #e6d4ff, #9a63ff)", "#1c0a3a"],
  walls: ["linear-gradient(180deg, #d4f6ff, #27b6d6)", "#06222b"],
  phenom: ["linear-gradient(180deg, #ffe0c8, #ff7a2f)", "#2e1204"],
  base: ["rgba(255,255,255,0.88)", "#222222"],
  silver: ["linear-gradient(180deg, #f4f6f8, #aab3bd)", "#1c242c"],
  gold: ["linear-gradient(180deg, #fff3b0, #d9a521)", "#3a2a08"],
  potw: ["linear-gradient(180deg, #eafff3, #19d27a)", "#04281a"],
  auto: ["linear-gradient(120deg, #7dffe0, #8cb4ff, #e08cff, #ffe08c)", "#0a1a2a"],
  super: [RAINBOW, "#1a0a2a"],
  holo: ["linear-gradient(120deg,#7df9ff,#a6a0ff 25%,#ff9de5 50%,#fff2a8 75%,#8cffcf)", "#161321"],
  mosaic: ["linear-gradient(110deg,#fff1b8,#ffc1eb 50%,#baf5e8)", "#161321"],
  patch: ["linear-gradient(135deg,#fff4c2,#c9a34a 40%,#fff1b0 70%,#a77c32)", "#161321"],
  black: ["linear-gradient(115deg,#ffe7a0,#b9872c 40%,#fff4c7 70%,#9e6c1e)", "#171005"],
  downtown: ["linear-gradient(110deg,#ffe5a3,#ffbb80)", "#161321"],
  techno: ["linear-gradient(135deg,#123044,#3b124f)", "#19f4ff"],
  rauto: ["linear-gradient(135deg,#e8f7ff,#4aa3ff 40%,#ffffff 65%,#2877e8)", "#161321"],
};
const badgeStyle = (r: RarityId, c: boolean): CSSProperties => ({ display: "inline-block", padding: c ? "2px 5px" : "3px 7px", borderRadius: 4, fontSize: c ? 8 : 10, fontWeight: 800, letterSpacing: 0.6, lineHeight: 1, textTransform: "uppercase", color: BADGE[r][1], background: BADGE[r][0], border: "1px solid rgba(0,0,0,0.35)" });
// Base cards from the Boom or Bust pack are duds: a dull, desaturated gray-brown frame and background. The save already records each card's pack, so this applies everywhere (reveal, binder, enlarge view).
const BUST_SKIN: PackSkin = { a: "#857b70", b: "#4d4741", ink: "#f2ece3", edge: "#6b635a" };
const isBust = (c: Card): boolean => sourceOf(c) === "boom" && c.rarity === "base";
// 2.88.00: approved rarity designs. Boom or Bust overrides these four rarities for its own cards only.
type RevampId = "base" | "silver" | "gold" | "auto";
interface RevampDesign { frame: string; bg: string; ink: string; border: string; num: string; shadow: string; badge: string; badgeInk: string; art: string; boom?: boolean }
const REVAMP: Record<RevampId, RevampDesign> = {
  "base": {
    "frame": "#a96b32",
    "bg": "#fffaf1",
    "ink": "#493421",
    "border": "#d8b18a",
    "num": "#ffffff",
    "shadow": "none",
    "badge": "#cd7f32",
    "badgeInk": "#21150d",
    "art": "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22270%22%20height%3D%22112%22%20viewBox%3D%220%200%20270%20112%22%20preserveAspectRatio%3D%22none%22%3E%3Crect%20width%3D%22270%22%20height%3D%22112%22%20fill%3D%22%23f3e7d5%22%2F%3E%3Cpath%20d%3D%22M0%200H270V9H0Z%22%20fill%3D%22%23cd7f32%22%2F%3E%3Cellipse%20cx%3D%22135%22%20cy%3D%2257%22%20rx%3D%2264%22%20ry%3D%2243%22%20fill%3D%22%238c5a2b%22%2F%3E%3C%2Fsvg%3E\")"
  },
  "silver": {
    "frame": "linear-gradient(135deg,#ffffff,#8491a0 22%,#f5f7fa 42%,#5e6b79 62%,#e8edf1 82%,#9ba6b2)",
    "bg": "repeating-linear-gradient(0deg,rgba(255,255,255,.22) 0 1px,rgba(70,83,96,.08) 1px 3px),linear-gradient(120deg,#d5dce3,#f7f9fb 30%,#aeb9c4 58%,#edf0f3)",
    "ink": "#1d2a37",
    "border": "#f5f7f9",
    "num": "#fff",
    "shadow": "0 2px 0 #172331,0 4px 6px #17233188",
    "badge": "linear-gradient(180deg,#fff,#aab5c0)",
    "badgeInk": "#1d2a37",
    "art": "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22270%22%20height%3D%22112%22%20viewBox%3D%220%200%20270%20112%22%20preserveAspectRatio%3D%22none%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22s%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23f8fafc%22%2F%3E%3Cstop%20offset%3D%220.18%22%20stop-color%3D%22%23aab4bf%22%2F%3E%3Cstop%20offset%3D%220.34%22%20stop-color%3D%22%23edf1f4%22%2F%3E%3Cstop%20offset%3D%220.5%22%20stop-color%3D%22%236f7c8a%22%2F%3E%3Cstop%20offset%3D%220.66%22%20stop-color%3D%22%23ffffff%22%2F%3E%3Cstop%20offset%3D%220.82%22%20stop-color%3D%22%239ca8b5%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23e5eaf0%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22270%22%20height%3D%22112%22%20fill%3D%22url(%23s)%22%2F%3E%3Cpath%20d%3D%22M0%200H270V20L0%2066Z%22%20fill%3D%22%23fff%22%20opacity%3D%22.28%22%2F%3E%3Cpath%20d%3D%22M62%20112L124%200H177L115%20112Z%22%20fill%3D%22%23344252%22%20opacity%3D%22.88%22%2F%3E%3Cpath%20d%3D%22M72%20112L134%200H144L82%20112Z%20M108%20112L170%200H174L112%20112Z%22%20fill%3D%22%23e6edf3%22%20opacity%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M52%20112L114%200%20M124%20112L186%200%20M183%200L121%20112%22%20stroke%3D%22%23fff%22%20stroke-width%3D%222%22%2F%3E%3Cpath%20d%3D%22M0%201H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%205H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%209H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2013H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2017H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2021H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2025H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2029H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2033H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2037H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2041H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2045H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2049H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2053H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2057H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2061H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2065H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2069H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2073H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2077H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2081H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2085H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2089H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2093H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2097H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%20101H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%20105H270%22%20stroke%3D%22%23405060%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%20109H270%22%20stroke%3D%22%23fff%22%20opacity%3D%22.12%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M0%2078L48%2070M0%2084L48%2076M0%2090L36%2084M222%2032L270%2024M222%2038L270%2030M234%2044L270%2038%22%20stroke%3D%22%23455362%22%20stroke-width%3D%222%22%20opacity%3D%22.65%22%2F%3E%3Cpath%20transform%3D%22translate(85%2017)%20scale(5)%22%20opacity%3D%221%22%20fill%3D%22%23fff%22%20d%3D%22M0-1%200.24-.24%201%200%20.24.24%200%201-.24.24-1%200-.24-.24Z%22%2F%3E%3Cpath%20transform%3D%22translate(195%2091)%20scale(6)%22%20opacity%3D%221%22%20fill%3D%22%23fff%22%20d%3D%22M0-1%200.24-.24%201%200%20.24.24%200%201-.24.24-1%200-.24-.24Z%22%2F%3E%3Cpath%20transform%3D%22translate(201%2020)%20scale(3)%22%20opacity%3D%221%22%20fill%3D%22%23fff%22%20d%3D%22M0-1%200.24-.24%201%200%20.24.24%200%201-.24.24-1%200-.24-.24Z%22%2F%3E%3C%2Fsvg%3E\")"
  },
  "gold": {
    "frame": "linear-gradient(135deg,#fff4b5,#e5b52f 25%,#fff0a0 48%,#c48c12 72%,#ffe887)",
    "bg": "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22280%22%20height%3D%22300%22%20viewBox%3D%220%200%20280%20300%22%20preserveAspectRatio%3D%22none%22%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%2245%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%2257%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%2269%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%2281%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%2293%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%22105%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%22117%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%22129%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3Ccircle%20cx%3D%22140%22%20cy%3D%22220%22%20r%3D%22141%22%20fill%3D%22none%22%20stroke%3D%22%23fff8cf%22%20opacity%3D%22.22%22%2F%3E%3C%2Fsvg%3E\") center/100% 100% no-repeat, linear-gradient(180deg,#ffe887,#f2c543)",
    "ink": "#4b2e03",
    "border": "#fff3b5",
    "num": "#fff9d6",
    "shadow": "0 2px 0 #d8a52b,0 4px 0 #653f04,0 6px 7px #5c380588",
    "badge": "linear-gradient(180deg,#fff5bd,#efc347)",
    "badgeInk": "#422a04",
    "art": "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22270%22%20height%3D%22112%22%20viewBox%3D%220%200%20270%20112%22%20preserveAspectRatio%3D%22none%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23efbd32%22%2F%3E%3Cstop%20offset%3D%220.5%22%20stop-color%3D%22%23c8870d%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23f4cb4e%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22270%22%20height%3D%22112%22%20fill%3D%22url(%23g)%22%2F%3E%3Cpath%20d%3D%22M135%2056L355.0%2056.0L351.7%2094.2Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L341.7%20131.2L325.5%20166.0Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L303.5%20197.4L276.4%20224.5Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L245.0%20246.5L210.2%20262.7Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L173.2%20272.7L135.0%20276.0Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L96.8%20272.7L59.8%20262.7Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L25.0%20246.5L-6.4%20224.5Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L-33.5%20197.4L-55.5%20166.0Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L-71.7%20131.2L-81.7%2094.2Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L-85.0%2056.0L-81.7%2017.8Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L-71.7%20-19.2L-55.5%20-54.0Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L-33.5%20-85.4L-6.4%20-112.5Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L25.0%20-134.5L59.8%20-150.7Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L96.8%20-160.7L135.0%20-164.0Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L173.2%20-160.7L210.2%20-150.7Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L245.0%20-134.5L276.4%20-112.5Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L303.5%20-85.4L325.5%20-54.0Z%22%20fill%3D%22%23f7c943%22%20opacity%3D%22.55%22%2F%3E%3Cpath%20d%3D%22M135%2056L341.7%20-19.2L351.7%2017.8Z%22%20fill%3D%22%23fff0a8%22%20opacity%3D%22.55%22%2F%3E%3Ccircle%20cx%3D%22135%22%20cy%3D%2256%22%20r%3D%2251%22%20fill%3D%22%23a96a08%22%20stroke%3D%22%23fff0a0%22%20stroke-width%3D%222%22%2F%3E%3Ccircle%20cx%3D%22135%22%20cy%3D%2256%22%20r%3D%2245%22%20fill%3D%22none%22%20stroke%3D%22%23f5c94b%22%20stroke-width%3D%221%22%2F%3E%3Cellipse%20cx%3D%22161.6%22%20cy%3D%2297.7%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(25%20161.6%2097.7)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22137.2%22%20cy%3D%22102.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(2%20137.2%20102.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22112.4%22%20cy%3D%2298.9%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-21%20112.4%2098.9)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%2291.2%22%20cy%3D%2289.1%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-44%2091.2%2089.1)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%2277.0%22%20cy%3D%2274.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-67%2077.0%2074.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%2272.0%22%20cy%3D%2256.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-90%2072.0%2056.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%2277.0%22%20cy%3D%2238.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-113%2077.0%2038.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22108.4%22%20cy%3D%2297.7%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-25%20108.4%2097.7)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22132.8%22%20cy%3D%22102.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(-2%20132.8%20102.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22157.6%22%20cy%3D%2298.9%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(21%20157.6%2098.9)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22178.8%22%20cy%3D%2289.1%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(44%20178.8%2089.1)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22193.0%22%20cy%3D%2274.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(67%20193.0%2074.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22198.0%22%20cy%3D%2256.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(90%20198.0%2056.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cellipse%20cx%3D%22193.0%22%20cy%3D%2238.0%22%20rx%3D%224%22%20ry%3D%229%22%20transform%3D%22rotate(113%20193.0%2038.0)%22%20fill%3D%22%23ffe681%22%20stroke%3D%22%238c5b08%22%20stroke-width%3D%22.7%22%2F%3E%3Cpath%20d%3D%22M8%208h0%22%20%2F%3E%3Cpath%20transform%3D%22translate(48%2039)%20scale(5)%22%20opacity%3D%221%22%20fill%3D%22%23fff8cf%22%20d%3D%22M0-1%200.24-.24%201%200%20.24.24%200%201-.24.24-1%200-.24-.24Z%22%2F%3E%3Cpath%20transform%3D%22translate(221%2072)%20scale(5)%22%20opacity%3D%221%22%20fill%3D%22%23fff8cf%22%20d%3D%22M0-1%200.24-.24%201%200%20.24.24%200%201-.24.24-1%200-.24-.24Z%22%2F%3E%3C%2Fsvg%3E\")"
  },
  "auto": {
    "frame": "linear-gradient(135deg,#f5f7f4,#a8bdd0 30%,#ffffff 55%,#7898b7 80%,#eef3f5)",
    "bg": "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22280%22%20height%3D%22300%22%20viewBox%3D%220%200%20280%20300%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M-10%20267C40%20170%2090%20300%20145%20214S230%20160%20290%20240M-10%20278C40%20181%2090%20311%20145%20225S230%20171%20290%20251%22%20fill%3D%22none%22%20stroke%3D%22%23c6def4%22%20opacity%3D%22.18%22%20stroke-width%3D%222%22%2F%3E%3C%2Fsvg%3E\") center/100% 100% no-repeat, linear-gradient(160deg,#174b78,#0d2c53)",
    "ink": "#ffffff",
    "border": "#dce8f1",
    "num": "#ffffff",
    "shadow": "0 3px 0 #071d38,0 5px 10px #06182c88",
    "badge": "#eef5fa",
    "badgeInk": "#123d69",
    "art": "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22270%22%20height%3D%22112%22%20viewBox%3D%220%200%20270%20112%22%20preserveAspectRatio%3D%22none%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22a%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23174c78%22%2F%3E%3Cstop%20offset%3D%220.5%22%20stop-color%3D%22%23102e59%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%230b2144%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22270%22%20height%3D%22112%22%20fill%3D%22url(%23a)%22%2F%3E%3Cpath%20d%3D%22M-15%2086C35%204%2072%20112%20126%2055S207-12%20285%2029%22%20fill%3D%22none%22%20stroke%3D%22%236fa8df%22%20stroke-width%3D%2218%22%20opacity%3D%22.13%22%2F%3E%3Cpath%20d%3D%22M-15%2091C35%209%2072%20117%20126%2060S207-7%20285%2034%22%20fill%3D%22none%22%20stroke%3D%22%23b5d7f5%22%20stroke-width%3D%221.5%22%20opacity%3D%22.65%22%2F%3E%3Cpath%20d%3D%22M-10%20100C55%2078%2072%208%20105%2015C145%2023%2075%20112%20158%2094S222%2045%20286%2070%22%20fill%3D%22none%22%20stroke%3D%22%23e1edf8%22%20stroke-width%3D%222.2%22%20opacity%3D%22.38%22%2F%3E%3Cpath%20d%3D%22M8%2018C75%204%2049%2066%2083%2049S108%209%20118%208%22%20fill%3D%22none%22%20stroke%3D%22%238bbce8%22%20stroke-width%3D%221.2%22%20opacity%3D%22.5%22%2F%3E%3Cg%20transform%3D%22translate(222%2055)%20rotate(38)%22%20opacity%3D%22.85%22%3E%3Cpath%20d%3D%22M-4%2029L-7%2015L-5-30H5L7%2015L4%2029L0%2039Z%22%20fill%3D%22%23e9f1f8%22%2F%3E%3Cpath%20d%3D%22M-5-12H5M-6%2014H6%22%20stroke%3D%22%23174c78%22%20stroke-width%3D%222%22%2F%3E%3Cpath%20d%3D%22M0%2029V39%22%20stroke%3D%22%23102e59%22%2F%3E%3Cpath%20d%3D%22M5-26H10V0H6%22%20fill%3D%22%23a9c9e8%22%2F%3E%3C%2Fg%3E%3Cpath%20d%3D%22M86%20101C111%2091%20145%20108%20183%2096%22%20fill%3D%22none%22%20stroke%3D%22%23d9ebfa%22%20stroke-width%3D%221.6%22%20opacity%3D%22.8%22%2F%3E%3C%2Fsvg%3E\")"
  }
};
const REVAMP_BOOM_ART = "url(\"data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22270%22%20height%3D%22112%22%20viewBox%3D%220%200%20270%20112%22%20preserveAspectRatio%3D%22none%22%3E%3Cdefs%3E%3CclipPath%20id%3D%22l%22%3E%3Cpath%20d%3D%22M0%200H151L122%2037L148%2051L117%20112H0Z%22%2F%3E%3C%2FclipPath%3E%3CclipPath%20id%3D%22r%22%3E%3Cpath%20d%3D%22M151%200H270V112H117L148%2051L122%2037Z%22%2F%3E%3C%2FclipPath%3E%3C%2Fdefs%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22l%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23ff7b18%22%2F%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23b91c16%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Crect%20width%3D%22270%22%20height%3D%22112%22%20fill%3D%22%23171923%22%2F%3E%3Cg%20clip-path%3D%22url(%23l)%22%3E%3Crect%20width%3D%22270%22%20height%3D%22112%22%20fill%3D%22%23d93616%22%2F%3E%3Cpath%20d%3D%22M-60%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M-30%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M0%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M30%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M60%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M90%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M120%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3Cpath%20d%3D%22M150%20112l60-112h13l-60%20112Z%22%20fill%3D%22%23ff8b20%22%20opacity%3D%22.48%22%2F%3E%3C%2Fg%3E%3Cg%20clip-path%3D%22url(%23r)%22%3E%3Cpath%20d%3D%22M100%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M130%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M160%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M190%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M220%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M250%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M280%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3Cpath%20d%3D%22M310%20112l60-112h13l-60%20112Z%22%20fill%3D%22%233b3d4a%22%20opacity%3D%22.8%22%2F%3E%3C%2Fg%3E%3Cpath%20d%3D%22M151%200L122%2037L148%2051L117%20112%22%20fill%3D%22none%22%20stroke%3D%22%23ffcf4a%22%20stroke-width%3D%225%22%2F%3E%3Cpath%20d%3D%22M151%200L122%2037L148%2051L117%20112%22%20fill%3D%22none%22%20stroke%3D%22%23fff5c4%22%20stroke-width%3D%221.5%22%2F%3E%3Cg%20transform%3D%22translate(56%2055)%20rotate(-18)%22%3E%3Crect%20x%3D%22-14%22%20y%3D%22-14%22%20width%3D%2228%22%20height%3D%2228%22%20rx%3D%225%22%20fill%3D%22%23fff1d5%22%20stroke%3D%22%234b150e%22%20stroke-width%3D%221.5%22%2F%3E%3Cg%20fill%3D%22%2330201b%22%3E%3Ccircle%20cx%3D%22-7%22%20cy%3D%22-7%22%20r%3D%222.4%22%2F%3E%3Ccircle%20cx%3D%227%22%20cy%3D%22-7%22%20r%3D%222.4%22%2F%3E%3Ccircle%20r%3D%222.4%22%2F%3E%3Ccircle%20cx%3D%22-7%22%20cy%3D%227%22%20r%3D%222.4%22%2F%3E%3Ccircle%20cx%3D%227%22%20cy%3D%227%22%20r%3D%222.4%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3Cg%20transform%3D%22translate(215%2055)%20rotate(16)%22%3E%3Crect%20x%3D%22-13%22%20y%3D%22-13%22%20width%3D%2226%22%20height%3D%2226%22%20rx%3D%225%22%20fill%3D%22%234b4c57%22%20stroke%3D%22%23aaa6a1%22%20stroke-width%3D%221.5%22%2F%3E%3Ccircle%20r%3D%223%22%20fill%3D%22%23eee5d8%22%2F%3E%3C%2Fg%3E%3Cellipse%20cx%3D%22135%22%20cy%3D%2256%22%20rx%3D%2245%22%20ry%3D%2239%22%20fill%3D%22%23211016%22%20opacity%3D%22.88%22%20stroke%3D%22%23fff0b5%22%20stroke-width%3D%222%22%2F%3E%3Cpath%20d%3D%22M0%200h270M0%20112h270%22%20stroke%3D%22%23ffb13b%22%20stroke-width%3D%226%22%20stroke-dasharray%3D%2210%2010%22%20opacity%3D%22.85%22%2F%3E%3C%2Fsvg%3E\")";
const REVAMP_BOOM: Record<RevampId, { rim: string; bg: string; ink: string; frame: string }> = {
  base: { rim: "#a49b90", bg: "linear-gradient(180deg,#777067,#47423e)", ink: "#f4eee5", frame: "#756c62" },
  silver: { rim: "#e2e8ef", bg: "linear-gradient(180deg,#edf0f3,#aeb9c4)", ink: "#1d2a37", frame: "repeating-linear-gradient(100deg,#f4f6f8 0 3px,#aab3bd 3px 6px,#dfe4e9 6px 9px)" },
  gold: { rim: "#ffda55", bg: "linear-gradient(180deg,#ffe887,#edbd3b)", ink: "#472b02", frame: "linear-gradient(135deg,#fff3b0,#e0b030 35%,#fff0a0 55%,#b8860b)" },
  auto: { rim: "#dce8f1", bg: "linear-gradient(160deg,#174b78,#0d2c53)", ink: "#ffffff", frame: "linear-gradient(135deg,#f5f7f4,#a8bdd0 30%,#ffffff 55%,#7898b7 80%,#eef3f5)" },
};
function revampOf(card: Card): RevampDesign | null {
  const k = card.rarity;
  if (k !== "base" && k !== "silver" && k !== "gold" && k !== "auto") return null;
  if (sourceOf(card) !== "boom") return REVAMP[k];
  const b = REVAMP_BOOM[k];
  return { ...REVAMP[k], frame: b.frame, bg: b.bg, ink: b.ink, border: b.rim, num: "#fff", art: REVAMP_BOOM_ART, boom: true };
}

function skin(card: Card): Rarity {
  const revamp = revampOf(card);
  if (revamp) return { ...RB[card.rarity], ink: revamp.ink, frame: revamp.frame, bg: revamp.bg };
  const vv = VARIANT[card.rarity];
  if (vv) return { ...RB[card.rarity], ink: vv.ink, frame: vv.frame, bg: vv.bg, glow: vv.glow };
  const base = RB[card.rarity], p = isBust(card) ? BUST_SKIN : card.rarity === "potw" ? POTW_SKIN : skinOf(card);
  return { ...base, ink: p.ink, frame: card.rarity === "base" ? p.edge : base.frame, bg: (sourceOf(card) === "standard" ? "repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 1px, rgba(0,0,0,0.06) 1px 3px), " : "") + "linear-gradient(180deg, " + p.a + ", " + p.b + ")" };
}
function PosBadge(p: { pos: string; compact?: boolean }): ReactNode {
  const c = p.compact === true;
  return <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: c ? 28 : 36, padding: c ? "2px 5px" : "3px 8px", borderRadius: 5, background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.6)", color: "#fff", fontSize: c ? 10 : 12, fontWeight: 800, letterSpacing: 0.8, lineHeight: 1 }}>{p.pos}</span>;
}

function chrome(card: Card, compact: boolean, font: string): { wrap: CSSProperties; inner: CSSProperties } {
  const revamp = revampOf(card);
  if (revamp) {
    if (revamp.boom) {
      const original = originalChrome(card, compact, font);
      return {
        wrap: { ...original.wrap, background: revamp.frame, backgroundSize: undefined, animation: undefined, boxShadow: "0 4px 12px #0008", color: revamp.ink },
        inner: { ...original.inner, background: revamp.bg, color: revamp.ink, border: "2px solid " + revamp.border },
      };
    }
    return {
      wrap: { width: "100%", height: "100%", boxSizing: "border-box", borderRadius: 10, padding: compact ? (card.rarity === "base" ? 4 : 5) : (card.rarity === "base" ? 5 : 7), background: revamp.frame, boxShadow: card.rarity === "base" ? "0 3px 8px #0006" : "0 5px 14px #0008", color: revamp.ink, fontFamily: font, display: "flex", flexDirection: "column", position: "relative" },
      inner: { flex: 1, minHeight: 0, background: revamp.bg, color: revamp.ink, borderRadius: 7, border: "1px solid " + revamp.border, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" },
    };
  }
  return originalChrome(card, compact, font);
}

function originalChrome(card: Card, compact: boolean, font: string): { wrap: CSSProperties; inner: CSSProperties } {
  if (card.rarity === "techno") return technoChrome(card, compact, font);
  if (card.rarity === "patch") {
    const col = jerseyColors(playerOf(card.playerId).team);
    const rgb = hexRgb(col.ink).join(",");
    return {
      wrap: {
        width: "100%", height: "100%", boxSizing: "border-box", borderRadius: compact ? 9 : 11, padding: compact ? 5 : 7,
        background: `repeating-linear-gradient(90deg,rgba(255,255,255,.08) 0 1px,rgba(0,0,0,.13) 1px 2px), linear-gradient(135deg,${col.frame1},${col.ink} 25%,${col.frame2} 50%,${col.ink} 75%,${col.frame3})`,
        boxShadow: `0 0 0 1px #b8c5ce,0 0 25px ${col.frame2}66,0 12px 25px #0008`,
        color: col.ink, fontFamily: font, display: "flex", flexDirection: "column", position: "relative",
        "--jink": col.ink, "--jsecondary": col.secondary, "--jband": col.band, "--jplate": col.plate, "--jstitch": col.stitch,
        "--jshadow": "rgba(" + rgb + ",.19)",
      } as CSSProperties,
      inner: {
        flex: 1, minHeight: 0,
        background: `repeating-linear-gradient(0deg,rgba(${rgb},.045) 0 1px,transparent 1px 3px), repeating-linear-gradient(90deg,rgba(${rgb},.055) 0 1px,transparent 1px 3px), radial-gradient(ellipse at 30% 20%,#ffffff,#f0f1eb 65%,#d8dee0)`,
        borderRadius: compact ? 5 : 7, border: "2px solid #e8edf0", display: "flex", flexDirection: "column", overflow: "hidden", position: "relative",
      },
    };
  }
  const vv = VARIANT[card.rarity];
  if (vv) {
    const k = card.rarity;
    return {
      wrap: { width: "100%", height: "100%", boxSizing: "border-box", borderRadius: 10, padding: compact ? 5 : 7, background: vv.frame, backgroundSize: "300% 100%", animation: k === "holo" ? "glvFrame " + sp("4s", "10s") + " linear infinite" : k === "black" ? "glvBlackGlow " + sp("3s", "6s") + " ease-in-out infinite" : undefined, boxShadow: "0 0 16px " + vv.glow, color: vv.ink, fontFamily: font, display: "flex", flexDirection: "column", position: "relative" },
      inner: { flex: 1, minHeight: 0, background: vv.bg, borderRadius: 7, border: k === "black" ? "2px solid #d9b45e" : k === "holo" ? "2px solid rgba(255,255,255,.85)" : "2px solid rgba(255,255,255,.3)", boxShadow: k === "black" ? "inset 0 0 0 2px #0a0907, inset 0 0 0 3px rgba(255,223,139,.45)" : undefined, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" },
    };
  }
  const r = skin(card), sup = card.rarity === "super", chase = isChaseCard(card), phen = card.rarity === "phenom";
  const anim = chase ? "glRainbow " + sp("2.2s", "6s") + " linear infinite, glChaseGlow " + sp("1.5s", "3s") + " ease-in-out infinite"
    : phen ? "glRainbow " + sp("2.4s", "6.5s") + " linear infinite, glPhenomGlow " + sp("1.4s", "2.8s") + " ease-in-out infinite"
    : sup ? "glRainbow " + sp("3s", "8s") + " linear infinite"
    : card.rarity === "gold" ? "glGoldGlow " + sp("1.8s", "3.6s") + " ease-in-out infinite"
    : card.rarity === "potw" ? "glPotwGlow " + sp("1.6s", "3.2s") + " ease-in-out infinite"
    : card.rarity === "auto" ? "glGlowPulse " + sp("1.8s", "3.6s") + " ease-in-out infinite" : undefined;
  const wrapBg = chase ? RAINBOW : phen ? "linear-gradient(135deg, #fff4d0, #ff7a2f 28%, #ffd24a 50%, #ff3b6e 72%, #7c2bff)" : (FINISH[card.rarity] ?? r.frame);
  return {
    wrap: { width: "100%", height: "100%", boxSizing: "border-box", borderRadius: chase ? 12 : 10, padding: compact ? (chase ? 6 : 5) : (chase ? 8 : 7), background: wrapBg, backgroundSize: chase || phen || card.rarity === "auto" || sup ? "300% 100%" : undefined, animation: anim, boxShadow: chase || phen ? undefined : card.rarity === "base" ? "0 2px 8px rgba(0,0,0,0.18)" : "0 0 14px " + r.glow, color: r.ink, fontFamily: font, display: "flex", flexDirection: "column", position: "relative" },
    inner: { flex: 1, minHeight: 0, background: r.bg, borderRadius: chase ? 6 : 7, border: (chase ? 3 : sup ? 4 : card.rarity === "base" ? 2 : 3) + "px solid " + (chase ? "rgba(255,215,106,0.95)" : sup ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.08)"), boxShadow: chase ? "inset 0 0 0 2px rgba(255,255,255,0.45)" : undefined, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" },
  };
}

const FOIL: Partial<Record<RarityId, CSSProperties>> = {
  kings: { background: "linear-gradient(115deg, transparent 20%, rgba(255,230,160,0.45) 44%, rgba(255,255,255,0.6) 50%, transparent 76%)", backgroundSize: "250% 100%" },
  walls: { background: "linear-gradient(115deg, transparent 20%, rgba(160,240,255,0.45) 44%, rgba(255,255,255,0.6) 50%, transparent 76%)", backgroundSize: "250% 100%" },
  phenom: { mixBlendMode: "overlay", opacity: 0.8, background: "linear-gradient(120deg, rgba(255,80,40,0.55), rgba(255,220,80,0.7), rgba(255,255,255,0.85), rgba(255,60,120,0.55), rgba(140,60,255,0.5), rgba(255,80,40,0.55))", backgroundSize: "300% 100%" },
  silver: { background: "linear-gradient(115deg, transparent 28%, rgba(255,255,255,0.7) 50%, transparent 72%)", backgroundSize: "220% 100%" },
  gold: { background: "linear-gradient(115deg, transparent 12%, rgba(255,230,140,0.28) 32%, rgba(255,255,255,0.7) 50%, rgba(255,210,80,0.35) 68%, transparent 86%)", backgroundSize: "250% 100%" },
  potw: { background: "linear-gradient(115deg, transparent 18%, rgba(190,255,220,0.5) 38%, rgba(255,255,255,0.85) 50%, rgba(120,255,190,0.5) 62%, transparent 82%)", backgroundSize: "250% 100%" },
  auto: { mixBlendMode: "soft-light", background: "linear-gradient(120deg, rgba(255,80,120,0.55), rgba(255,200,60,0.55), rgba(80,255,160,0.55), rgba(60,180,255,0.55), rgba(200,80,255,0.55), rgba(255,80,120,0.55))", backgroundSize: "300% 100%" },
  super: { mixBlendMode: "overlay", opacity: 0.65, background: RAINBOW, backgroundSize: "300% 300%" },
};
const FOIL_ANIM: Record<RarityId, [string, string, string]> = {
  base: ["", "", ""], kings: ["glHoloSweep", "2s ease-in-out", "6s ease-in-out"], walls: ["glHoloSweep", "2s ease-in-out", "6s ease-in-out"], phenom: ["glFoilDrift", "1.6s linear", "4.5s linear"], potw: ["glHoloSweep", "1.6s linear", "4.5s linear"], silver: ["glHoloSweep", "2.2s ease-in-out", "6s ease-in-out"], gold: ["glHoloSweep", "1.8s linear", "5.5s linear"],
  auto: ["glFoilDrift", "2.4s linear", "7s linear"], super: ["glPrism", "3s linear", "8s linear"],
  holo: ["", "", ""], mosaic: ["", "", ""], patch: ["", "", ""], black: ["", "", ""], downtown: ["", "", ""], rauto: ["", "", ""], techno: ["", "", ""],
};

function PatchJerseyFace(p: { card: Card; compact: boolean }): ReactNode {
  const theme = useGrokTheme();
  const c = p.compact, card = p.card, player = playerOf(card.playerId), team = player.team;
  const { wrap, inner } = chrome(card, c, theme.font.family);
  const col = jerseyColors(team);
  const ink = team.abbr === "DAL" ? "#0b1f4a" : col.ink;
  const len = Math.max(1, player.name.length);
  const nameSize = c ? Math.max(6, Math.min(9.5, 128 / len)) : Math.max(10, Math.min(22, 292 / len));
  const nameRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = nameRef.current, row = el?.parentElement;
    if (!el || !row) return;
    const fit = (): void => {
      el.style.fontSize = nameSize + "px";
      let size = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = size + "px";
      const badge = row.querySelector(".glj-smallpos") as HTMLElement | null;
      const rs = getComputedStyle(row);
      const available = row.clientWidth - parseFloat(rs.paddingLeft) - parseFloat(rs.paddingRight) - (badge ? badge.offsetWidth : 0) - (parseFloat(rs.columnGap) || 0) - 4;
      const range = document.createRange();
      range.selectNodeContents(el);
      const width = range.getBoundingClientRect().width;
      const scale = row.offsetWidth ? row.getBoundingClientRect().width / row.offsetWidth : 1;
      const actual = width / (scale || 1);
      if (actual > available && available > 0) {
        size = size * available / actual;
        el.style.fontSize = size + "px";
      }
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    return () => observer.disconnect();
  }, [c, player.name, nameSize]);
  return (
    <div className={"glv-card glv-patch glj-card" + (c ? " glj-c" : "")} style={wrap}>
      <div className="glj-inner" style={inner}>
        <div className="glj-head"><span>{SET}</span><span>{YEAR}</span></div>
        <div className="glv-artpanel glj-art">
          <VariantArt card={card} compact={c} />
          <div className="glj-ovr">{overallOf(player, card.rarity)}</div>
          <div style={{ position: "relative", zIndex: 1, color: "#fff", fontSize: c ? 32 : 62, marginTop: c ? 4 : 0, fontWeight: 900, fontStyle: "italic", letterSpacing: c ? -1 : -2, lineHeight: 0.85, textShadow: "0 2px 0 rgba(0,0,0,0.35), 0 6px 14px rgba(0,0,0,0.4)", marginRight: c ? 44 : 65 }}>{player.num}</div>
          <div className="glj-pos"><PosBadge pos={player.pos} compact={c} /></div>
          <div className="glj-team"><TeamBadge team={team} size={c ? 24 : 32} /></div>
          <div className="glj-rarity">{RB[card.rarity].name}</div>
          <div className="glj-artshine" />
        </div>
        <div className="glj-nameplate">
          <div className="glj-name-row" title={player.name}><strong ref={nameRef} style={c ? { fontSize: nameSize } : ({ fontSize: nameSize, "--glj-name": nameSize + "px", "--glj-fit": (120 / len) + "cqw" } as CSSProperties)}>{player.name}</strong><span className="glj-smallpos">{player.pos}</span></div>
          <div className="glj-teamline"><span>★</span>{team.name}<span>★</span></div>
          <div className="glj-odds">Pull {formatPct(exactChance(card))} · {RB[card.rarity].name} {formatPct(rarityPct(card))}</div>
        </div>
        <div className="glj-sign">
          <div className="glj-sig"><Signature name={player.name} ink={ink} compact={c} /></div>
          <div className="glj-stamp"><span className="glj-stamp-top">★ {YEAR} ★</span><b>GAME-WORN<br />PATCH</b></div>
        </div>
        <div className="glj-foot"><span style={{ whiteSpace: "nowrap", flexShrink: 0 }}>{RB[card.rarity].name}</span><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, marginLeft: 4 }}>{c ? PB[originPack(card)].name.replace(" Pack", "") : PB[originPack(card)].name}</span></div>
      </div>
    </div>
  );
}

function technoChrome(card: Card, compact: boolean, font: string): { wrap: CSSProperties; inner: CSSProperties } {
  const team = playerOf(card.playerId).team;
  const header = lum(team.primary) > 0.4 ? mixHex(team.primary, "#000000", 0.45) : team.primary;
  const accent = lum(team.secondary) < 0.22 ? mixHex(team.primary, "#ffffff", 0.4) : team.secondary;
  const styles: { frame: CSSProperties; inner: CSSProperties }[] = [{ frame: { padding: compact ? 4 : 6, borderRadius: "11px", background: "linear-gradient(135deg,#e0e8f2 0%,#596273 9%,#151923 23%,#343d4d 38%,#a5b0bf 48%,#242b38 51%,#11151e 70%,#7d8798 88%,#dbe3ed 100%)", boxShadow: "0 0 0 1px #111827,0 0 22px #00e5ff55,12px 0 35px -18px #ff2bd6", animation: "gltPulse 4s ease-in-out infinite" }, inner: { borderColor: "#07101d", background: `linear-gradient(90deg,${header} 0,transparent 30%,transparent 70%,${header}), repeating-linear-gradient(90deg,transparent 0 23px,#20eaff0c 23px 24px,transparent 24px 48px), linear-gradient(180deg,#050914,#080c18 60%,#10091d)`, boxShadow: "inset 0 0 0 1px #19f4ff70,inset 0 0 18px #000" } },
{ frame: { padding: compact ? 4 : 6, borderRadius: "5px", background: "linear-gradient(145deg,#eaffd0,#a8b8b0 12%,#f5f7f2 25%,#869397 48%,#e8eee8 65%,#b6c1bb 85%,#f2ffe0)", boxShadow: "0 0 24px #aaff3b44" }, inner: { borderColor: "#15382b", borderRadius: "3px", background: "repeating-linear-gradient(0deg,#b6ff3b08 0 1px,transparent 1px 3px), radial-gradient(ellipse at 50% 0%,#0b4b3b,#03272a 45%,#02171f 100%)", boxShadow: "inset 0 0 0 1px #b6ff3b66,inset 0 0 22px #001015" } },
{ frame: { padding: compact ? 4 : 6, borderRadius: "11px", background: "linear-gradient(120deg,#ff4fd8 0%,#ffe6fb 12%,#8e5bff 25%,#25eaff 43%,#f8ffff 50%,#ff70d9 65%,#7b2cff 82%,#ff9b62 100%)", boxShadow: "0 0 24px #ff2bd666,0 0 40px #7b2cff33" }, inner: { borderColor: "#21082f", background: "radial-gradient(ellipse at 50% 100%,#571064 0%,transparent 55%), linear-gradient(180deg,#16072e,#0d0520 70%,#041e42)", boxShadow: "inset 0 0 0 2px #16062b,inset 0 0 0 3px #ff4de066" } }];
  const st = styles[technoStyleOf(card)] as { frame: CSSProperties; inner: CSSProperties };
  return {
    wrap: { width: "100%", height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", position: "relative", color: "#ffffff", fontFamily: font, ...st.frame,
      "--team": team.primary, "--team2": team.secondary, "--team80": team.primary + "80", "--header": header, "--teamaccent": accent } as CSSProperties,
    inner: { flex: 1, minHeight: 0, ...st.inner },
  };
}
function TechnoFace(p: { card: Card; compact: boolean }): ReactNode {
  const theme = useGrokTheme();
  const c = p.compact, card = p.card, player = playerOf(card.playerId), team = player.team;
  const { wrap, inner } = chrome(card, c, theme.font.family);
  const style = technoStyleOf(card);
  const value = sellVal(card).toLocaleString("en-US");
  const len = Math.max(1, player.name.length);
  const nameSize = c ? Math.min(10, 125 / len) : Math.min(style === 2 ? 26 : 25, (style === 1 ? 270 : 335) / len);
  const nameRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = nameRef.current, row = el?.parentElement;
    if (!el || !row) return;
    const fit = (): void => {
      el.style.fontSize = nameSize + "px";
      const range = document.createRange();
      range.selectNodeContents(el);
      const width = range.getBoundingClientRect().width;
      const scale = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
      const available = el.clientWidth - 4;
      const actual = width / (scale || 1);
      if (actual > available && available > 0) el.style.fontSize = (nameSize * available / actual) + "px";
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    return () => observer.disconnect();
  }, [nameSize, player.name, style]);
  const name = <div ref={nameRef} className="glt-name" title={player.name} data-text={player.name.toUpperCase()} style={{ fontSize: nameSize }}>{player.name}</div>;
  return (
    <div className={"glv-card glt-card glt-t" + (style + 1) + (c ? " glt-compact" : "")} data-techno-style={style} style={wrap}>
      <div className="glt-inner" style={inner}>
        <div className="glt-head"><span>{SET}</span><span>{style === 0 ? "SYS // " + YEAR : style === 1 ? "● LIVE SCAN" : YEAR}</span></div>
        <div className="glv-artpanel glt-art">
          <VariantArt card={card} compact={c} />
          <div className="glt-ovr">{overallOf(player, card.rarity)}</div>
          <div className="glt-number" data-text={String(player.num)} style={c ? { fontSize: 32, letterSpacing: -1, marginTop: 4 } : undefined}>{player.num}</div>
          <div className="glt-pos">{player.pos}</div>
          <div className="glt-team"><TeamBadge team={team} size={c ? 22 : 32} /></div>
          <div className="glt-badge">{RB[card.rarity].name.toUpperCase()}</div>
          <div className="glt-fx" />
        </div>
        <div className="glt-teamline" />
        {style === 0 ? <>
          <div className="glt-t-name"><div className="glt-kicker"><span />{team.name}<span /></div>{name}<div className="glt-sub">{player.pos}<i />#{player.num}<i />{c ? null : "RARE TECHNO INSERT"}</div></div>
          <div className="glt-power">
            <div className="glt-chipicon"><svg viewBox="0 0 32 32"><path d="M8 3v5m8-5v5m8-5v5M8 24v5m8-5v5m8-5v5M3 8h5m-5 8h5m-5 8h5m16 0h5m-5-8h5m-5-8h5" stroke="currentColor" strokeWidth="1.5"/><rect x="7" y="7" width="18" height="18" rx="2" fill="#071322" stroke="currentColor" strokeWidth="1.5"/><path d="M17 10l-5 7h4l-1 5 5-7h-4z" fill="currentColor"/></svg></div>
            <div className="glt-powerinfo"><b>OVERCLOCKED</b><div className="glt-segments">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div></div>
            <div className="glt-value"><small>VALUE</small><b><span>◉</span> {value}</b></div>
          </div>
        </> : style === 1 ? <>
          <div className="glt-t-name" data-team={team.abbr}>{name}<div className="glt-sub">{team.name}{c ? "" : " // " + player.pos + " // " + player.num}</div></div>
          <div className="glt-readout">
            <div className="glt-stats">{gameAttrs(player, card.rarity).slice(0, 3).map((a) => <div className="glt-stat" key={a.label}><span>{a.label.replace("Route Running", "Routes").toUpperCase()}</span><b>{a.value}</b><div><i style={{ width: a.value + "%" }} /></div></div>)}</div>
            <div className="glt-value"><small>MARKET VALUE</small><b data-techno-value={value}>{value}</b><small>COINS</small></div>
          </div>
        </> : <>
          <div className="glt-t-name"><div className="glt-sub">★ {team.name} ★</div>{name}<div className="glt-sub2">{player.pos} / #{player.num}{c ? "" : " / ULTRA RARE"}</div></div>
          <div className="glt-synbottom"><div className="glt-synlogo">TECHNO<span>FUTURE EDITION</span></div><div className="glt-value"><small>VALUE</small><b>{value} <em>COINS</em></b></div></div>
        </>}
        <div className="glt-foot"><span>TECHNO</span><span>{style === 1 ? "EVERY PACK" : "RARE INSERT"}</span><span>{c ? PB[originPack(card)].name.replace(" Pack", "") : PB[originPack(card)].name}</span></div>
      </div>
    </div>
  );
}

// 2.79.00: crisp inline SVG Diamond Cosmos chase cards.
let chaseInstance = 0;
const CHASE_COSMOS = {
 "defs": "<defs><linearGradient id=\"__ID__-gold\" x1=\"0\" y1=\"0\" x2=\"0.65\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fffce6\" /><stop offset=\"0.18\" stop-color=\"#ffe89b\" /><stop offset=\"0.38\" stop-color=\"#f6c54d\" /><stop offset=\"0.5\" stop-color=\"#b97813\" /><stop offset=\"0.57\" stop-color=\"#fff1ad\" /><stop offset=\"0.76\" stop-color=\"#f5c94e\" /><stop offset=\"1\" stop-color=\"#9a5e0b\" /></linearGradient><linearGradient id=\"__ID__-frame\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" /><stop offset=\"0.2\" stop-color=\"#a5ecff\" /><stop offset=\"0.4\" stop-color=\"#e6c5ff\" /><stop offset=\"0.6\" stop-color=\"#fff\" /><stop offset=\"0.8\" stop-color=\"#ffc5eb\" /><stop offset=\"1\" stop-color=\"#b9f5ff\" /></linearGradient><linearGradient id=\"__ID__-bg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"__DARK__\" /><stop offset=\"0.3\" stop-color=\"__DARKMIX__\" /><stop offset=\"0.58\" stop-color=\"__DARK2__\" /><stop offset=\"0.82\" stop-color=\"__DARK__\" /><stop offset=\"1\" stop-color=\"__DARK__\" /></linearGradient><radialGradient id=\"__ID__-neb1\"><stop offset=\"0\" stop-color=\"__NEB1__\" stop-opacity=\"0.8\" /><stop offset=\"0.4\" stop-color=\"__NEB1B__\" stop-opacity=\"0.38\" /><stop offset=\"1\" stop-color=\"__NEB1B__\" stop-opacity=\"0\" /></radialGradient><radialGradient id=\"__ID__-neb2\"><stop offset=\"0\" stop-color=\"__NEB2__\" stop-opacity=\"0.85\" /><stop offset=\"0.4\" stop-color=\"__NEB2B__\" stop-opacity=\"0.4\" /><stop offset=\"1\" stop-color=\"__NEB2B__\" stop-opacity=\"0\" /></radialGradient><radialGradient id=\"__ID__-white\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"1\" /><stop offset=\"0.25\" stop-color=\"#e7fcff\" stop-opacity=\"0.65\" /><stop offset=\"0.6\" stop-color=\"#a8d8ff\" stop-opacity=\"0.15\" /><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\" /></radialGradient><linearGradient id=\"__ID__-num\" x1=\"0\" y1=\"0\" x2=\"0.8\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" /><stop offset=\"0.25\" stop-color=\"#e9fdff\" /><stop offset=\"0.43\" stop-color=\"#9ceeff\" /><stop offset=\"0.5\" stop-color=\"#ffffff\" /><stop offset=\"0.57\" stop-color=\"#c7b5ff\" /><stop offset=\"0.75\" stop-color=\"#ffe1f7\" /><stop offset=\"0.9\" stop-color=\"#b9f5ff\" /><stop offset=\"1\" stop-color=\"#ffffff\" /></linearGradient><linearGradient id=\"__ID__-plate\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0.25\"><stop offset=\"0\" stop-color=\"#ffffff\" /><stop offset=\"0.18\" stop-color=\"#d9f7ff\" /><stop offset=\"0.36\" stop-color=\"#f5e5ff\" /><stop offset=\"0.52\" stop-color=\"#ffffff\" /><stop offset=\"0.7\" stop-color=\"#c5efff\" /><stop offset=\"0.86\" stop-color=\"#ffdcf3\" /><stop offset=\"1\" stop-color=\"#f4ffff\" /></linearGradient><linearGradient id=\"__ID__-team\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"__PRIMARY__\" /><stop offset=\"1\" stop-color=\"__SECONDARY__\" /></linearGradient><clipPath id=\"__ID__-inner\"><rect x=\"11\" y=\"11\" width=\"278\" height=\"278\" rx=\"6\" /></clipPath></defs> ",
 "borderTop": "<g transform=\"rotate(0 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "borderRight": "<g transform=\"rotate(90 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "borderBottom": "<g transform=\"rotate(180 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "borderLeft": "<g transform=\"rotate(270 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#a8b8ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#ffd2f1\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#c4f6e8\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#d9c4ff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#72d6ef\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#f5fdff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#8deaff\" stroke=\"#ffffff\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "galaxy": "<ellipse cx=\"53\" cy=\"90\" rx=\"125\" ry=\"110\" fill=\"url(#__ID__-neb1)\" /><ellipse cx=\"247\" cy=\"148\" rx=\"125\" ry=\"115\" fill=\"url(#__ID__-neb2)\" /><ellipse cx=\"280\" cy=\"55\" rx=\"110\" ry=\"100\" fill=\"url(#__ID__-neb1)\" opacity=\".45\" /><circle cx=\"136.9\" cy=\"166.5\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"174.1\" cy=\"63.0\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"230.9\" cy=\"38.0\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.4\" /><circle cx=\"235.5\" cy=\"203.4\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.9\" /><circle cx=\"192.5\" cy=\"181.9\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"29.4\" cy=\"21.8\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"102.1\" cy=\"175.1\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"149.9\" cy=\"194.8\" r=\"0.8\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"164.1\" cy=\"269.1\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"75.4\" cy=\"91.8\" r=\"0.3\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"245.7\" cy=\"118.7\" r=\"0.3\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"267.9\" cy=\"26.4\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"168.3\" cy=\"66.8\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.4\" /><circle cx=\"103.8\" cy=\"278.1\" r=\"0.3\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"39.9\" cy=\"28.5\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"64.0\" cy=\"152.4\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"44.2\" cy=\"128.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"280.0\" cy=\"233.7\" r=\"0.7\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"120.8\" cy=\"247.8\" r=\"1.1\" fill=\"#fff\" opacity=\"0.3\" /><circle cx=\"52.4\" cy=\"133.9\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"118.6\" cy=\"32.5\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.3\" /><circle cx=\"113.8\" cy=\"183.7\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"49.5\" cy=\"118.6\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"237.7\" cy=\"80.9\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"271.6\" cy=\"66.3\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"128.3\" cy=\"40.7\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"206.5\" cy=\"82.9\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.5\" /><circle cx=\"60.4\" cy=\"210.8\" r=\"0.3\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"166.4\" cy=\"247.3\" r=\"1.1\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"265.2\" cy=\"68.3\" r=\"0.3\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"135.0\" cy=\"28.7\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"169.9\" cy=\"48.3\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"282.6\" cy=\"193.3\" r=\"1.1\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"266.9\" cy=\"143.0\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"17.9\" cy=\"187.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"100.0\" cy=\"287.8\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"215.4\" cy=\"260.5\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"201.1\" cy=\"260.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.9\" /><circle cx=\"170.1\" cy=\"184.5\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"180.0\" cy=\"34.1\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"213.0\" cy=\"119.2\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"243.4\" cy=\"35.1\" r=\"1.1\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"36.2\" cy=\"18.2\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"194.2\" cy=\"146.2\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"199.2\" cy=\"67.9\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.7\" /><circle cx=\"134.0\" cy=\"258.1\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"66.8\" cy=\"130.9\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"172.9\" cy=\"99.4\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"243.0\" cy=\"246.2\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"43.1\" cy=\"142.1\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"155.5\" cy=\"197.5\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.5\" /><circle cx=\"240.7\" cy=\"88.8\" r=\"1.1\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"89.6\" cy=\"109.8\" r=\"1.1\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"123.8\" cy=\"64.4\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"231.9\" cy=\"283.6\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"159.8\" cy=\"188.6\" r=\"0.7\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"67.0\" cy=\"143.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"159.6\" cy=\"22.0\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"161.0\" cy=\"273.3\" r=\"1.1\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"230.6\" cy=\"262.1\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.9\" /><circle cx=\"211.4\" cy=\"47.9\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"263.2\" cy=\"116.0\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"191.8\" cy=\"68.6\" r=\"0.3\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"119.7\" cy=\"36.2\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"210.2\" cy=\"16.3\" r=\"1.1\" fill=\"#fff\" opacity=\"0.3\" /><circle cx=\"106.4\" cy=\"128.3\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.9\" /><circle cx=\"72.2\" cy=\"251.4\" r=\"0.8\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"104.5\" cy=\"229.5\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"154.6\" cy=\"211.7\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"202.2\" cy=\"221.2\" r=\"0.8\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"167.0\" cy=\"57.4\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"117.2\" cy=\"245.3\" r=\"1.1\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"51.0\" cy=\"162.3\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"159.9\" cy=\"150.9\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.3\" /><circle cx=\"279.6\" cy=\"154.4\" r=\"0.8\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"202.7\" cy=\"30.2\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"276.1\" cy=\"266.9\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"47.0\" cy=\"131.7\" r=\"0.8\" fill=\"#ffd4fa\" opacity=\"0.4\" /><circle cx=\"127.8\" cy=\"20.1\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"281.7\" cy=\"21.8\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.3\" /><circle cx=\"90.4\" cy=\"211.7\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"213.7\" cy=\"45.9\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"205.6\" cy=\"254.5\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"239.7\" cy=\"182.0\" r=\"1.1\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"159.4\" cy=\"72.3\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"216.5\" cy=\"235.7\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.7\" /><circle cx=\"257.8\" cy=\"65.7\" r=\"0.5\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"78.1\" cy=\"212.5\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"241.7\" cy=\"128.4\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"201.1\" cy=\"16.9\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"279.3\" cy=\"43.9\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"201.2\" cy=\"64.2\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"22.3\" cy=\"164.3\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"62.9\" cy=\"68.3\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"38.3\" cy=\"29.1\" r=\"0.8\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"102.2\" cy=\"140.9\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"177.9\" cy=\"15.7\" r=\"0.3\" fill=\"#baf6ff\" opacity=\"0.4\" /><circle cx=\"137.3\" cy=\"216.1\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"38.2\" cy=\"230.7\" r=\"0.7\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"206.5\" cy=\"249.6\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"283.2\" cy=\"234.1\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"217.5\" cy=\"226.7\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"254.8\" cy=\"203.8\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"211.4\" cy=\"31.5\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"14.9\" cy=\"110.2\" r=\"1.1\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"272.7\" cy=\"195.8\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"169.2\" cy=\"159.1\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"205.5\" cy=\"222.2\" r=\"1.1\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"41.8\" cy=\"77.4\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"222.1\" cy=\"190.9\" r=\"0.3\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"88.1\" cy=\"106.1\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.9\" /><circle cx=\"168.8\" cy=\"286.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"196.5\" cy=\"275.7\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"279.7\" cy=\"248.2\" r=\"1.1\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"148.5\" cy=\"90.5\" r=\"0.8\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"90.9\" cy=\"192.8\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.7\" /><circle cx=\"218.4\" cy=\"19.4\" r=\"0.5\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"124.8\" cy=\"200.9\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"25.8\" cy=\"284.9\" r=\"0.7\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"73.7\" cy=\"210.5\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.3\" /><circle cx=\"39.2\" cy=\"235.6\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"237.4\" cy=\"178.6\" r=\"0.3\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"137.8\" cy=\"68.2\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"46.3\" cy=\"134.2\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"188.5\" cy=\"200.2\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"214.7\" cy=\"77.8\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"184.5\" cy=\"111.1\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"219.9\" cy=\"64.4\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"22.9\" cy=\"28.8\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"184.0\" cy=\"40.3\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.3\" /><circle cx=\"35.9\" cy=\"198.7\" r=\"1.1\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"115.0\" cy=\"144.1\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"217.6\" cy=\"243.4\" r=\"0.3\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"238.9\" cy=\"243.3\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"83.2\" cy=\"235.5\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.7\" /><circle cx=\"285.0\" cy=\"101.8\" r=\"1.1\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"113.9\" cy=\"38.8\" r=\"0.7\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"131.2\" cy=\"168.8\" r=\"0.8\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"14.6\" cy=\"97.6\" r=\"1.1\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"148.6\" cy=\"222.9\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"72.4\" cy=\"193.4\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"101.0\" cy=\"133.7\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"233.6\" cy=\"96.1\" r=\"0.7\" fill=\"#baf6ff\" opacity=\"0.6\" /><circle cx=\"270.0\" cy=\"258.9\" r=\"0.5\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"112.9\" cy=\"112.3\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"215.9\" cy=\"113.6\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"167.3\" cy=\"60.7\" r=\"0.8\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"73.1\" cy=\"27.9\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.9\" /><circle cx=\"191.7\" cy=\"234.0\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"35.2\" cy=\"34.5\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.4\" /><circle cx=\"187.0\" cy=\"51.7\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"147.0\" cy=\"262.5\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"105.2\" cy=\"279.2\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.6\" /><circle cx=\"234.1\" cy=\"32.0\" r=\"1.1\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"240.0\" cy=\"196.0\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"257.3\" cy=\"276.3\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"233.4\" cy=\"128.4\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"56.8\" cy=\"187.3\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.4\" /><circle cx=\"129.3\" cy=\"92.6\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.5\" /><circle cx=\"43.7\" cy=\"190.8\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"16.7\" cy=\"144.8\" r=\"0.3\" fill=\"#ffd4fa\" opacity=\"0.4\" /><circle cx=\"62.9\" cy=\"72.0\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.7\" /><circle cx=\"73.8\" cy=\"63.1\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"221.1\" cy=\"98.0\" r=\"1.1\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"145.8\" cy=\"123.1\" r=\"0.7\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"73.0\" cy=\"25.7\" r=\"0.5\" fill=\"#fff4bf\" opacity=\"0.9\" /><circle cx=\"231.3\" cy=\"225.7\" r=\"0.3\" fill=\"#baf6ff\" opacity=\"0.9\" /><circle cx=\"253.2\" cy=\"261.8\" r=\"0.8\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"179.3\" cy=\"55.4\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.4\" /><circle cx=\"262.6\" cy=\"235.6\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.6\" /><circle cx=\"26.6\" cy=\"169.8\" r=\"0.5\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"264.9\" cy=\"53.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"181.7\" cy=\"157.7\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.3\" /><circle cx=\"218.6\" cy=\"162.0\" r=\"1.1\" fill=\"#ffd4fa\" opacity=\"0.3\" /><circle cx=\"63.8\" cy=\"65.3\" r=\"0.3\" fill=\"#fff4bf\" opacity=\"0.4\" /><circle cx=\"162.0\" cy=\"157.1\" r=\"0.5\" fill=\"#ffd4fa\" opacity=\"0.5\" /><circle cx=\"123.9\" cy=\"165.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"201.6\" cy=\"41.2\" r=\"0.8\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"228.5\" cy=\"45.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.9\" /><circle cx=\"208.4\" cy=\"143.2\" r=\"0.7\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"14.9\" cy=\"285.7\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"115.8\" cy=\"161.0\" r=\"0.7\" fill=\"#ffd4fa\" opacity=\"0.8\" /><circle cx=\"165.3\" cy=\"36.0\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.5\" /><circle cx=\"42.2\" cy=\"97.5\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.8\" /><circle cx=\"103.5\" cy=\"240.2\" r=\"0.3\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"38.1\" cy=\"199.0\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.4\" /><circle cx=\"22.1\" cy=\"139.8\" r=\"0.3\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"55.4\" cy=\"46.3\" r=\"0.8\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"239.2\" cy=\"267.8\" r=\"0.5\" fill=\"#baf6ff\" opacity=\"0.8\" /><circle cx=\"238.6\" cy=\"118.5\" r=\"0.7\" fill=\"#fff4bf\" opacity=\"0.7\" /><polygon points=\"-28.7,-5.5 28.5,-10.5 -26.9,27\" fill=\"#8ff2ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"28.5,-10.5 37.9,43.7 -26.9,27\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"28.5,-10.5 62.6,-3 37.9,43.7\" fill=\"#ffb1e5\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.6,-3 79.8,40.8 37.9,43.7\" fill=\"#ffb1e5\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.6,-3 123,-9.7 79.8,40.8\" fill=\"#d6a8ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"123,-9.7 102.9,33.9 79.8,40.8\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"123,-9.7 160.1,-16.3 102.9,33.9\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"160.1,-16.3 159.9,28.8 102.9,33.9\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"160.1,-16.3 192.1,-13.1 159.9,28.8\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"192.1,-13.1 216.8,34.8 159.9,28.8\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"192.1,-13.1 252.2,-20.3 216.8,34.8\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"252.2,-20.3 241,45.6 216.8,34.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"252.2,-20.3 327.6,-16.4 241,45.6\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"327.6,-16.4 310.2,48.3 241,45.6\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-26.9,27 37.9,43.7 -21.2,87.2\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"37.9,43.7 20.9,85.6 -21.2,87.2\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"37.9,43.7 79.8,40.8 20.9,85.6\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"79.8,40.8 61.9,74.9 20.9,85.6\" fill=\"#ffb1e5\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"79.8,40.8 102.9,33.9 61.9,74.9\" fill=\"#ffb1e5\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"102.9,33.9 124.5,79.6 61.9,74.9\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"102.9,33.9 159.9,28.8 124.5,79.6\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"159.9,28.8 167.3,79 124.5,79.6\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"159.9,28.8 216.8,34.8 167.3,79\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"216.8,34.8 217.2,95.5 167.3,79\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"216.8,34.8 241,45.6 217.2,95.5\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"241,45.6 256.6,92.3 217.2,95.5\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"241,45.6 310.2,48.3 256.6,92.3\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"310.2,48.3 322.1,91.5 256.6,92.3\" fill=\"#8ff2ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-21.2,87.2 20.9,85.6 -29.8,133.4\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"20.9,85.6 33.5,126.8 -29.8,133.4\" fill=\"#8ff2ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"20.9,85.6 61.9,74.9 33.5,126.8\" fill=\"#ffb1e5\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"61.9,74.9 81,143.3 33.5,126.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"61.9,74.9 124.5,79.6 81,143.3\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"124.5,79.6 112.7,130.8 81,143.3\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"124.5,79.6 167.3,79 112.7,130.8\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"167.3,79 158.7,131.3 112.7,130.8\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"167.3,79 217.2,95.5 158.7,131.3\" fill=\"#8ff2ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.2,95.5 217.9,131.3 158.7,131.3\" fill=\"#ffb1e5\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.2,95.5 256.6,92.3 217.9,131.3\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"256.6,92.3 237.7,124.2 217.9,131.3\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"256.6,92.3 322.1,91.5 237.7,124.2\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"322.1,91.5 325.7,145.8 237.7,124.2\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-29.8,133.4 33.5,126.8 -20.1,181.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"33.5,126.8 26.3,188 -20.1,181.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"33.5,126.8 81,143.3 26.3,188\" fill=\"#a9b8ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"81,143.3 62.8,184.6 26.3,188\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"81,143.3 112.7,130.8 62.8,184.6\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"112.7,130.8 116.5,184.9 62.8,184.6\" fill=\"#b2ffe7\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"112.7,130.8 158.7,131.3 116.5,184.9\" fill=\"#ffb1e5\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"158.7,131.3 151.7,174.1 116.5,184.9\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"158.7,131.3 217.9,131.3 151.7,174.1\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.9,131.3 201.1,192.2 151.7,174.1\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.9,131.3 237.7,124.2 201.1,192.2\" fill=\"#a9b8ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"237.7,124.2 246,184.3 201.1,192.2\" fill=\"#a9b8ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"237.7,124.2 325.7,145.8 246,184.3\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"325.7,145.8 315,172.5 246,184.3\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-20.1,181.8 26.3,188 -31.3,237.5\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"26.3,188 32.2,227 -31.3,237.5\" fill=\"#a9b8ff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"26.3,188 62.8,184.6 32.2,227\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.8,184.6 74.8,234.2 32.2,227\" fill=\"#8ff2ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.8,184.6 116.5,184.9 74.8,234.2\" fill=\"#d6a8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"116.5,184.9 125.4,241 74.8,234.2\" fill=\"#ffb1e5\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"116.5,184.9 151.7,174.1 125.4,241\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"151.7,174.1 157.6,241.7 125.4,241\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"151.7,174.1 201.1,192.2 157.6,241.7\" fill=\"#ffb1e5\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"201.1,192.2 217,232.2 157.6,241.7\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"201.1,192.2 246,184.3 217,232.2\" fill=\"#b2ffe7\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"246,184.3 260,229.8 217,232.2\" fill=\"#a9b8ff\" fill-opacity=\"0.1\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"246,184.3 315,172.5 260,229.8\" fill=\"#ffb1e5\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"315,172.5 316.8,223.9 260,229.8\" fill=\"#ffffff\" fill-opacity=\"0\" stroke=\"#d9f8ff\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"150,124 350,124 349.6,135.8\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 346.2,163 343.5,174.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 334.8,200.5 329.9,211.3\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 316.3,235.1 309.5,244.7\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 291.4,265.4 282.9,273.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 261.1,290.3 251.1,296.6\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 226.5,308.8 215.5,313\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 189,320.2 177.4,322.1\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 150,324 138.2,323.6\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 111,320.2 99.5,317.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 73.5,308.8 62.7,303.9\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 38.9,290.3 29.3,283.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 8.6,265.4 0.5,256.9\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -16.3,235.1 -22.6,225.1\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -34.8,200.5 -39,189.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -46.2,163 -48.1,151.4\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -50,124 -49.6,112.2\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -46.2,85 -43.5,73.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -34.8,47.5 -29.9,36.7\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -16.3,12.9 -9.5,3.3\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 8.6,-17.4 17.1,-25.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 38.9,-42.3 48.9,-48.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 73.5,-60.8 84.5,-65\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 111,-72.2 122.6,-74.1\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 150,-76 161.8,-75.7\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 189,-72.2 200.5,-69.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 226.5,-60.8 237.3,-56\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 261.1,-42.3 270.7,-35.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 291.4,-17.4 299.5,-8.8\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 316.3,12.9 322.6,22.9\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 334.8,47.5 339,58.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 346.2,85 348.1,96.6\" fill=\"#ffffff\" opacity=\"0.1\" />",
 "diamond": "<g transform=\"rotate(-24 150 126)\"><ellipse cx=\"150\" cy=\"126\" rx=\"132\" ry=\"43\" fill=\"none\" stroke=\"#8ff5ff\" stroke-width=\"3\" opacity=\".25\" /><ellipse cx=\"150\" cy=\"126\" rx=\"132\" ry=\"43\" fill=\"none\" stroke=\"#e8fcff\" stroke-width=\"1.4\" /><ellipse cx=\"150\" cy=\"126\" rx=\"139\" ry=\"49\" fill=\"none\" stroke=\"#ffc1f3\" stroke-width=\".8\" opacity=\".8\" /></g><circle cx=\"150\" cy=\"124\" r=\"70\" fill=\"url(#__ID__-white)\" opacity=\".22\" /><g><polygon points=\"87,67 213,67 253,107 150,209 47,107\" fill=\"#000\" fill-opacity=\".35\" /><polygon points=\"87,65 213,65 253,105 150,207 47,105\" fill=\"#fff\" /><polygon points=\"87,65 213,65 190,98 110,98\" fill=\"#e9fbff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"87,65 110,98 47,105\" fill=\"#8edcf7\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"213,65 253,105 190,98\" fill=\"#f8c8f5\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"87,65 150,65 150,91 110,98\" fill=\"#ffffff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,65 213,65 190,98 150,91\" fill=\"#c5f3ff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"110,98 150,91 190,98 150,105\" fill=\"#f5d9ff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"47,105 110,98 89,133\" fill=\"#52c9f1\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"110,98 150,105 89,133\" fill=\"#d6a8ff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"47,105 89,133 105,163\" fill=\"#8b8cf4\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"110,98 150,105 150,153 89,133\" fill=\"#b9f2ff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,105 190,98 211,133 150,153\" fill=\"#ffffff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"190,98 253,105 211,133\" fill=\"#bb8dff\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"253,105 195,163 211,133\" fill=\"#e78bd8\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"253,105 195,163 150,207\" fill=\"#654fc1\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"47,105 105,163 150,207\" fill=\"#348bd5\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"89,133 150,153 105,163\" fill=\"#7dddf8\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,153 211,133 195,163\" fill=\"#f7b7ee\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"105,163 150,153 150,207\" fill=\"#b5a1f5\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,153 195,163 150,207\" fill=\"#8be8fa\" fill-opacity=\".94\" stroke=\"#ffffff\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"87,65 213,65 253,105 150,207 47,105\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"2\" stroke-linejoin=\"round\" /></g><path d=\"M101 80H199L223 113L150 192L77 113Z\" fill=\"__INSET__\" opacity=\".9\" stroke=\"#fff\" stroke-width=\"1.2\" /><path d=\"M104 84H196L217 113L150 185L83 113Z\" fill=\"none\" stroke=\"#a8eaff\" stroke-opacity=\".65\" stroke-width=\".7\" /><circle cx=\"150\" cy=\"129\" r=\"49\" fill=\"url(#__ID__-neb2)\" opacity=\".45\" /><path d=\"M18 177 C40 204 113 190 181 157\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"0\" /><g><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(2.7,6)\" fill=\"#4034a3\" stroke=\"#4034a3\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(2.2,5)\" fill=\"#4034a3\" stroke=\"#4034a3\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(1.8,4)\" fill=\"#4034a3\" stroke=\"#4034a3\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(1.4,3)\" fill=\"#4034a3\" stroke=\"#4034a3\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(0.9,2)\" fill=\"#4034a3\" stroke=\"#4034a3\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(0.5,1)\" fill=\"#4034a3\" stroke=\"#4034a3\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" fill=\"url(#__ID__-num)\" stroke=\"#ffffff\" stroke-width=\".6\" paint-order=\"stroke\" data-chase=\"number\">__NUM__</text></g><path d=\"M22 174 C51 192 89 190 119 182\" fill=\"none\" stroke=\"#f4fdff\" stroke-width=\"2\" stroke-linecap=\"round\" /><path d=\"M210 145 C249 125 275 102 282 83\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\" stroke-linecap=\"round\" /><g transform=\"translate(33 137) rotate(-25) scale(0.9)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#d8f8ff\" stroke=\"#fff\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#a58cf5\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#fff\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#75d9f5\" /></g><g transform=\"translate(267 157) rotate(28) scale(1.1)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#d8f8ff\" stroke=\"#fff\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#a58cf5\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#fff\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#75d9f5\" /></g><g transform=\"translate(65 48) rotate(20) scale(0.5)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#d8f8ff\" stroke=\"#fff\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#a58cf5\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#fff\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#75d9f5\" /></g><g transform=\"translate(239 45) rotate(-18) scale(0.6)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#d8f8ff\" stroke=\"#fff\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#a58cf5\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#fff\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#75d9f5\" /></g><g transform=\"translate(62 190) rotate(35) scale(0.6)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#d8f8ff\" stroke=\"#fff\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#a58cf5\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#fff\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#75d9f5\" /></g><path d=\"M88 55 Q89.6 63.4 98 65 Q89.6 66.6 88 75 Q86.4 66.6 78 65 Q86.4 63.4 88 55Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M253 96 Q254.44 103.6 262 105 Q254.44 106.4 253 114 Q251.56 106.4 244 105 Q251.56 103.6 253 96Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M47 98 Q48.12 103.9 54 105 Q48.12 106.1 47 112 Q45.88 106.1 40 105 Q45.88 103.9 47 98Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M215 59 Q215.96 64 221 65 Q215.96 66 215 71 Q214.04 66 209 65 Q214.04 64 215 59Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M30 68 Q30.8 72.2 35 73 Q30.8 73.8 30 78 Q29.2 73.8 25 73 Q29.2 72.2 30 68Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M272 187 Q272.96 192 278 193 Q272.96 194 272 199 Q271.04 194 266 193 Q271.04 192 272 187Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M183 43 Q183.64 46.4 187 47 Q183.64 47.6 183 51 Q182.36 47.6 179 47 Q182.36 46.4 183 43Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M119 187 Q119.8 191.2 124 192 Q119.8 192.8 119 197 Q118.2 192.8 114 192 Q118.2 191.2 119 187Z\" fill=\"#fff\" opacity=\"1\" /><path d=\"M246 21.9 Q246.016 22 246.1 22 Q246.016 22 246 22.1 Q245.984 22 245.9 22 Q245.984 22 246 21.9Z\" fill=\"#fff\" opacity=\"1\" />",
 "header": "<path d=\"M11 11H289V33H11Z\" fill=\"__DARK__\" fill-opacity=\".94\" /><path d=\"M11 33H289\" stroke=\"#eafaff\" stroke-opacity=\".6\" stroke-width=\".7\" /><text x=\"22\" y=\"25.5\" font-size=\"8\" fill=\"#eafaff\" font-weight=\"850\" text-anchor=\"start\" textLength=\"105\" lengthAdjust=\"spacingAndGlyphs\">GRIDIRON LEGENDS</text><text x=\"278\" y=\"25.5\" font-size=\"__YEARSIZE__\" fill=\"#eafaff\" font-weight=\"900\" text-anchor=\"end\" textLength=\"__YEARWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"year\">__YEAR__</text>",
 "badges": "<path d=\"M31 39L48 48V66L31 75L16 66V48Z\" fill=\"__BADGE__\" stroke=\"#d9faff\" stroke-width=\"1\" /><text x=\"31.5\" y=\"56\" font-size=\"__OVRSIZE__\" fill=\"#fff\" font-weight=\"950\" text-anchor=\"middle\" letter-spacing=\"0\" textLength=\"__OVRWIDTH__\" data-chase=\"ovr\">__OVR__</text><text x=\"31.5\" y=\"65\" font-size=\"4.8\" fill=\"#b9f2ff\" font-weight=\"800\" text-anchor=\"middle\" letter-spacing=\"0.7\">OVR</text><path d=\"M269 39L284 48V66L269 75L252 66V48Z\" fill=\"__BADGE__\" stroke=\"__TEAMLIGHT__\" stroke-width=\"1.3\" /><text x=\"268\" y=\"56\" font-size=\"__ABBRSIZE__\" fill=\"#fff\" font-weight=\"950\" text-anchor=\"middle\" letter-spacing=\"0\" textLength=\"__ABBRWIDTH__\" data-chase=\"abbr\">__ABBR__</text><text x=\"268\" y=\"66\" font-size=\"__POSSIZE__\" fill=\"__TEAMLIGHT__\" font-weight=\"900\" text-anchor=\"middle\" letter-spacing=\"0\" textLength=\"__POSWIDTH__\" data-chase=\"pos\">__POS__</text>",
 "footer": "<path d=\"M11 207H289V289H11Z\" fill=\"__DARK__\" opacity=\".94\" /><path d=\"M18 213L25 207H226V246L219 251H25L18 246Z\" fill=\"url(#__ID__-plate)\" stroke=\"#fff\" stroke-width=\"1\" /><path d=\"M18 213L25 207H31V251H25L18 246Z\" fill=\"__PRIMARY__\" /><path d=\"M31 207H35V251H31Z\" fill=\"__SECONDARY__\" /><text x=\"42\" y=\"232\" font-size=\"__NAMESIZE__\" fill=\"#101a4b\" font-weight=\"1000\" text-anchor=\"start\" textLength=\"__NAMEWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" font-style=\"italic\" data-chase=\"name\">__NAME__</text><text x=\"43\" y=\"244\" font-size=\"__TEAMLINESIZE__\" fill=\"__TEAMINK__\" font-weight=\"900\" text-anchor=\"start\" textLength=\"__TEAMLINEWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"teamline\">__TEAMLINE__</text><text x=\"22\" y=\"266\" font-size=\"7.5\" fill=\"#fff\" font-weight=\"900\" text-anchor=\"start\" textLength=\"72\" lengthAdjust=\"spacingAndGlyphs\">CHASE BINDER</text><text x=\"22\" y=\"277\" font-size=\"__PACKSIZE__\" fill=\"#c4d4ff\" font-weight=\"700\" text-anchor=\"start\" textLength=\"__PACKWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"pack\">__PACK__</text><path d=\"M119 258V281\" stroke=\"#9fc7ff\" stroke-opacity=\".3\" /><text x=\"205\" y=\"261\" font-size=\"6\" fill=\"#c4d4ff\" font-weight=\"800\" text-anchor=\"end\" textLength=\"23\" lengthAdjust=\"spacingAndGlyphs\">VALUE</text><g transform=\"translate(__COINX__ 0)\"><circle cx=\"145\" cy=\"271\" r=\"5\" fill=\"url(#__ID__-gold)\" stroke=\"#fff1ae\" stroke-width=\".6\" /><circle cx=\"145\" cy=\"271\" r=\"3.3\" fill=\"none\" stroke=\"#9b650e\" stroke-width=\".7\" /></g><text x=\"205\" y=\"276\" font-size=\"__VALUESIZE__\" fill=\"#fff\" font-weight=\"950\" text-anchor=\"end\" textLength=\"__VALUEWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"value\">__VALUE__</text><g transform=\"rotate(-8 252 247)\"><polygon points=\"285,247 282.4,249.4 284.6,252.2 281.7,254.1 283.4,257.2 280.2,258.7 281.4,262 278,262.9 278.7,266.4 275.2,266.8 275.3,270.3 271.8,270.2 271.4,273.7 267.9,273 267,276.4 263.7,275.2 262.2,278.4 259.1,276.7 257.2,279.6 254.4,277.4 252,280 249.6,277.4 246.8,279.6 244.9,276.7 241.8,278.4 240.3,275.2 237,276.4 236.1,273 232.6,273.7 232.2,270.2 228.7,270.3 228.8,266.8 225.3,266.4 226,262.9 222.6,262 223.8,258.7 220.6,257.2 222.3,254.1 219.4,252.2 221.6,249.4 219,247 221.6,244.6 219.4,241.8 222.3,239.9 220.6,236.8 223.8,235.3 222.6,232 226,231.1 225.3,227.6 228.8,227.2 228.7,223.7 232.2,223.8 232.6,220.3 236.1,221 237,217.6 240.3,218.8 241.8,215.6 244.9,217.3 246.8,214.4 249.6,216.6 252,214 254.4,216.6 257.2,214.4 259.1,217.3 262.2,215.6 263.7,218.8 267,217.6 267.9,221 271.4,220.3 271.8,223.8 275.3,223.7 275.2,227.2 278.7,227.6 278,231.1 281.4,232 280.2,235.3 283.4,236.8 281.7,239.9 284.6,241.8 282.4,244.6\" fill=\"url(#__ID__-gold)\" stroke=\"#fff5c5\" stroke-width=\"1.2\" /><path d=\"M280.00 247.00L282.00 247\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.85 249.93L281.84 250.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.39 252.82L281.34 253.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M278.63 255.65L280.53 256.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M277.58 258.39L279.41 259.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M276.25 261.00L277.98 262\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M274.65 263.46L276.27 264.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M272.81 265.74L274.29 267.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M270.74 267.81L272.07 269.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M268.46 269.65L269.63 271.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M266.00 271.25L267.00 273\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M263.39 272.58L264.20 274.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M260.65 273.63L261.27 275.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M257.82 274.39L258.24 276.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M254.93 274.85L255.14 276.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M252.00 275.00L252.00 277\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M249.07 274.85L248.86 276.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M246.18 274.39L245.76 276.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M243.35 273.63L242.73 275.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M240.61 272.58L239.80 274.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M238.00 271.25L237.00 273\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M235.54 269.65L234.37 271.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M233.26 267.81L231.93 269.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M231.19 265.74L229.71 267.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M229.35 263.46L227.73 264.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M227.75 261.00L226.02 262\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M226.42 258.39L224.59 259.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M225.37 255.65L223.47 256.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.61 252.82L222.66 253.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.15 249.93L222.16 250.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.00 247.00L222.00 247\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.15 244.07L222.16 243.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.61 241.18L222.66 240.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M225.37 238.35L223.47 237.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M226.42 235.61L224.59 234.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M227.75 233.00L226.02 232\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M229.35 230.54L227.73 229.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M231.19 228.26L229.71 226.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M233.26 226.19L231.93 224.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M235.54 224.35L234.37 222.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M238.00 222.75L237.00 221\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M240.61 221.42L239.80 219.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M243.35 220.37L242.73 218.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M246.18 219.61L245.76 217.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M249.07 219.15L248.86 217.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M252.00 219.00L252.00 217\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M254.93 219.15L255.14 217.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M257.82 219.61L258.24 217.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M260.65 220.37L261.27 218.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M263.39 221.42L264.20 219.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M266.00 222.75L267.00 221\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M268.46 224.35L269.63 222.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M270.74 226.19L272.07 224.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M272.81 228.26L274.29 226.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M274.65 230.54L276.27 229.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M276.25 233.00L277.98 232\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M277.58 235.61L279.41 234.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M278.63 238.35L280.53 237.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.39 241.18L281.34 240.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.85 244.07L281.84 243.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><circle cx=\"252\" cy=\"247\" r=\"27\" fill=\"none\" stroke=\"#714a0c\" stroke-width=\"1\" /><circle cx=\"252\" cy=\"247\" r=\"25.5\" fill=\"none\" stroke=\"#fff6ce\" stroke-width=\".7\" /><text x=\"252\" y=\"235\" font-size=\"6.5\" fill=\"#533006\" font-weight=\"900\" text-anchor=\"middle\" textLength=\"31\" lengthAdjust=\"spacingAndGlyphs\">\u2605 CHASE \u2605</text><path d=\"M232 239H272M232 257H272\" stroke=\"#8c6014\" stroke-width=\".7\" /><text x=\"252.4\" y=\"253.7\" font-size=\"18\" fill=\"#fff4bf\" font-weight=\"1000\" text-anchor=\"middle\" textLength=\"43\" lengthAdjust=\"spacingAndGlyphs\">1 OF 1</text><text x=\"252\" y=\"252.7\" font-size=\"18\" fill=\"#3a2203\" font-weight=\"1000\" text-anchor=\"middle\" textLength=\"43\" lengthAdjust=\"spacingAndGlyphs\">1 OF 1</text><text x=\"252\" y=\"265\" font-size=\"6\" fill=\"#533006\" font-weight=\"900\" text-anchor=\"middle\" textLength=\"25\" lengthAdjust=\"spacingAndGlyphs\">NO. 001</text></g>",
 "gemTL": "<g transform=\"rotate(0 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#f4fcff\" stroke=\"#6a8dcc\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#ffffff\" stroke=\"#2b1a0a\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#ffffff\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#a9efff\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#65c8f4\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#b6a5ff\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#f7c6ff\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#ffffff\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#c7f8ff\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#8dddf5\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#f4fdff\" stroke=\"#fff\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>",
 "gemTR": "<g transform=\"rotate(90 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#f4fcff\" stroke=\"#6a8dcc\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#ffffff\" stroke=\"#2b1a0a\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#ffffff\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#ffb5e6\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#c78cf5\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#8d7cf0\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#e5a6ff\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#ffe0f6\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#b9a0ff\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#fff\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#f7eaff\" stroke=\"#fff\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>",
 "gemBR": "<g transform=\"rotate(180 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#f4fcff\" stroke=\"#6a8dcc\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#ffffff\" stroke=\"#2b1a0a\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#ffffff\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#a9efff\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#65c8f4\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#b6a5ff\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#f7c6ff\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#ffffff\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#c7f8ff\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#8dddf5\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#f4fdff\" stroke=\"#fff\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>",
 "gemBL": "<g transform=\"rotate(270 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#f4fcff\" stroke=\"#6a8dcc\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#ffffff\" stroke=\"#2b1a0a\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#ffffff\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#ffb5e6\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#c78cf5\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#8d7cf0\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#e5a6ff\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#ffe0f6\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#b9a0ff\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#fff\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#f7eaff\" stroke=\"#fff\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>"
};
// 2.79.00: POTW chase cards use the same layout in emerald green.
const CHASE_COSMOS_POTW : typeof CHASE_COSMOS = {
 "defs": "<defs><linearGradient id=\"__ID__-gold\" x1=\"0\" y1=\"0\" x2=\"0.65\" y2=\"1\"><stop offset=\"0\" stop-color=\"#fffce6\" /><stop offset=\"0.18\" stop-color=\"#ffe89b\" /><stop offset=\"0.38\" stop-color=\"#f6c54d\" /><stop offset=\"0.5\" stop-color=\"#b97813\" /><stop offset=\"0.57\" stop-color=\"#fff1ad\" /><stop offset=\"0.76\" stop-color=\"#f5c94e\" /><stop offset=\"1\" stop-color=\"#9a5e0b\" /></linearGradient><linearGradient id=\"__ID__-frame\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#88fcba\" /><stop offset=\"0.2\" stop-color=\"#6fffb7\" /><stop offset=\"0.4\" stop-color=\"#88ffc3\" /><stop offset=\"0.6\" stop-color=\"#88fcba\" /><stop offset=\"0.8\" stop-color=\"#88ffd3\" /><stop offset=\"1\" stop-color=\"#7effd0\" /></linearGradient><linearGradient id=\"__ID__-bg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"__DARK__\" /><stop offset=\"0.3\" stop-color=\"__DARKMIX__\" /><stop offset=\"0.58\" stop-color=\"__DARK2__\" /><stop offset=\"0.82\" stop-color=\"__DARK__\" /><stop offset=\"1\" stop-color=\"__DARK__\" /></linearGradient><radialGradient id=\"__ID__-neb1\"><stop offset=\"0\" stop-color=\"__NEB1__\" stop-opacity=\"0.8\" /><stop offset=\"0.4\" stop-color=\"__NEB1B__\" stop-opacity=\"0.38\" /><stop offset=\"1\" stop-color=\"__NEB1B__\" stop-opacity=\"0\" /></radialGradient><radialGradient id=\"__ID__-neb2\"><stop offset=\"0\" stop-color=\"__NEB2__\" stop-opacity=\"0.85\" /><stop offset=\"0.4\" stop-color=\"__NEB2B__\" stop-opacity=\"0.4\" /><stop offset=\"1\" stop-color=\"__NEB2B__\" stop-opacity=\"0\" /></radialGradient><radialGradient id=\"__ID__-white\"><stop offset=\"0\" stop-color=\"#ffffff\" stop-opacity=\"1\" /><stop offset=\"0.25\" stop-color=\"#e7fff5\" stop-opacity=\"0.65\" /><stop offset=\"0.6\" stop-color=\"#a8ffdf\" stop-opacity=\"0.15\" /><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\" /></radialGradient><linearGradient id=\"__ID__-num\" x1=\"0\" y1=\"0\" x2=\"0.8\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\" /><stop offset=\"0.25\" stop-color=\"#e9fff5\" /><stop offset=\"0.43\" stop-color=\"#9cffce\" /><stop offset=\"0.5\" stop-color=\"#ffffff\" /><stop offset=\"0.57\" stop-color=\"#b5ffe4\" /><stop offset=\"0.75\" stop-color=\"#e1fff0\" /><stop offset=\"0.9\" stop-color=\"#b9ffe5\" /><stop offset=\"1\" stop-color=\"#ffffff\" /></linearGradient><linearGradient id=\"__ID__-plate\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0.25\"><stop offset=\"0\" stop-color=\"#ffffff\" /><stop offset=\"0.18\" stop-color=\"#d9ffec\" /><stop offset=\"0.36\" stop-color=\"#e5fff2\" /><stop offset=\"0.52\" stop-color=\"#ffffff\" /><stop offset=\"0.7\" stop-color=\"#c5ffe6\" /><stop offset=\"0.86\" stop-color=\"#dcfff2\" /><stop offset=\"1\" stop-color=\"#f4fff9\" /></linearGradient><linearGradient id=\"__ID__-team\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"__PRIMARY__\" /><stop offset=\"1\" stop-color=\"__SECONDARY__\" /></linearGradient><clipPath id=\"__ID__-inner\"><rect x=\"11\" y=\"11\" width=\"278\" height=\"278\" rx=\"6\" /></clipPath></defs> ",
 "borderTop": "<g transform=\"rotate(0 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "borderRight": "<g transform=\"rotate(90 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "borderBottom": "<g transform=\"rotate(180 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "borderLeft": "<g transform=\"rotate(270 150 150)\"><polygon points=\"15,1 37.5,1 26.2,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,1 26.2,5.5 15,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 37.5,11 26.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"15,11 26.2,5.5 37.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 60,1 48.8,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,1 48.8,5.5 37.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 60,11 48.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"37.5,11 48.8,5.5 60,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 82.5,1 71.2,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,1 71.2,5.5 60,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 82.5,11 71.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"60,11 71.2,5.5 82.5,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 105,1 93.8,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,1 93.8,5.5 82.5,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 105,11 93.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"82.5,11 93.8,5.5 105,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 127.5,1 116.2,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,1 116.2,5.5 105,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 127.5,11 116.2,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"105,11 116.2,5.5 127.5,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 150,1 138.8,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,1 138.8,5.5 127.5,11\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 150,11 138.8,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"127.5,11 138.8,5.5 150,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 172.5,1 161.2,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,1 161.2,5.5 150,11\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 172.5,11 161.2,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"150,11 161.2,5.5 172.5,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 195,1 183.8,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,1 183.8,5.5 172.5,11\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 195,11 183.8,5.5\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"172.5,11 183.8,5.5 195,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 217.5,1 206.2,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,1 206.2,5.5 195,11\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 217.5,11 206.2,5.5\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"195,11 206.2,5.5 217.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 240,1 228.8,5.5\" fill=\"#12bb82\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,1 228.8,5.5 217.5,11\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 240,11 228.8,5.5\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"217.5,11 228.8,5.5 240,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 262.5,1 251.2,5.5\" fill=\"#3bd59d\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,1 251.2,5.5 240,11\" fill=\"#5fe2af\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 262.5,11 251.2,5.5\" fill=\"#25c88f\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"240,11 251.2,5.5 262.5,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 285,1 273.8,5.5\" fill=\"#1bc188\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,1 273.8,5.5 262.5,11\" fill=\"#baf6da\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"285,1 285,11 273.8,5.5\" fill=\"#d1fae5\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /><polygon points=\"262.5,11 273.8,5.5 285,11\" fill=\"#30d097\" stroke=\"#88fcba\" stroke-opacity=\".65\" stroke-width=\".4\" /></g>",
 "galaxy": "<ellipse cx=\"53\" cy=\"90\" rx=\"125\" ry=\"110\" fill=\"url(#__ID__-neb1)\" /><ellipse cx=\"247\" cy=\"148\" rx=\"125\" ry=\"115\" fill=\"url(#__ID__-neb2)\" /><ellipse cx=\"280\" cy=\"55\" rx=\"110\" ry=\"100\" fill=\"url(#__ID__-neb1)\" opacity=\".45\" /><circle cx=\"136.9\" cy=\"166.5\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"174.1\" cy=\"63.0\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"230.9\" cy=\"38.0\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.4\" /><circle cx=\"235.5\" cy=\"203.4\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.9\" /><circle cx=\"192.5\" cy=\"181.9\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"29.4\" cy=\"21.8\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"102.1\" cy=\"175.1\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"149.9\" cy=\"194.8\" r=\"0.8\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"164.1\" cy=\"269.1\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"75.4\" cy=\"91.8\" r=\"0.3\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"245.7\" cy=\"118.7\" r=\"0.3\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"267.9\" cy=\"26.4\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"168.3\" cy=\"66.8\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.4\" /><circle cx=\"103.8\" cy=\"278.1\" r=\"0.3\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"39.9\" cy=\"28.5\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"64.0\" cy=\"152.4\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"44.2\" cy=\"128.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"280.0\" cy=\"233.7\" r=\"0.7\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"120.8\" cy=\"247.8\" r=\"1.1\" fill=\"#fff\" opacity=\"0.3\" /><circle cx=\"52.4\" cy=\"133.9\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"118.6\" cy=\"32.5\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.3\" /><circle cx=\"113.8\" cy=\"183.7\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"49.5\" cy=\"118.6\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"237.7\" cy=\"80.9\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"271.6\" cy=\"66.3\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"128.3\" cy=\"40.7\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"206.5\" cy=\"82.9\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.5\" /><circle cx=\"60.4\" cy=\"210.8\" r=\"0.3\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"166.4\" cy=\"247.3\" r=\"1.1\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"265.2\" cy=\"68.3\" r=\"0.3\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"135.0\" cy=\"28.7\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"169.9\" cy=\"48.3\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"282.6\" cy=\"193.3\" r=\"1.1\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"266.9\" cy=\"143.0\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"17.9\" cy=\"187.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"100.0\" cy=\"287.8\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"215.4\" cy=\"260.5\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"201.1\" cy=\"260.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.9\" /><circle cx=\"170.1\" cy=\"184.5\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"180.0\" cy=\"34.1\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"213.0\" cy=\"119.2\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"243.4\" cy=\"35.1\" r=\"1.1\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"36.2\" cy=\"18.2\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"194.2\" cy=\"146.2\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"199.2\" cy=\"67.9\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.7\" /><circle cx=\"134.0\" cy=\"258.1\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"66.8\" cy=\"130.9\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"172.9\" cy=\"99.4\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"243.0\" cy=\"246.2\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"43.1\" cy=\"142.1\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"155.5\" cy=\"197.5\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.5\" /><circle cx=\"240.7\" cy=\"88.8\" r=\"1.1\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"89.6\" cy=\"109.8\" r=\"1.1\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"123.8\" cy=\"64.4\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"231.9\" cy=\"283.6\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"159.8\" cy=\"188.6\" r=\"0.7\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"67.0\" cy=\"143.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"159.6\" cy=\"22.0\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"161.0\" cy=\"273.3\" r=\"1.1\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"230.6\" cy=\"262.1\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.9\" /><circle cx=\"211.4\" cy=\"47.9\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"263.2\" cy=\"116.0\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"191.8\" cy=\"68.6\" r=\"0.3\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"119.7\" cy=\"36.2\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"210.2\" cy=\"16.3\" r=\"1.1\" fill=\"#fff\" opacity=\"0.3\" /><circle cx=\"106.4\" cy=\"128.3\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.9\" /><circle cx=\"72.2\" cy=\"251.4\" r=\"0.8\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"104.5\" cy=\"229.5\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"154.6\" cy=\"211.7\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"202.2\" cy=\"221.2\" r=\"0.8\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"167.0\" cy=\"57.4\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"117.2\" cy=\"245.3\" r=\"1.1\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"51.0\" cy=\"162.3\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"159.9\" cy=\"150.9\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.3\" /><circle cx=\"279.6\" cy=\"154.4\" r=\"0.8\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"202.7\" cy=\"30.2\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"276.1\" cy=\"266.9\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"47.0\" cy=\"131.7\" r=\"0.8\" fill=\"#d4ffea\" opacity=\"0.4\" /><circle cx=\"127.8\" cy=\"20.1\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"281.7\" cy=\"21.8\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.3\" /><circle cx=\"90.4\" cy=\"211.7\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"213.7\" cy=\"45.9\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"205.6\" cy=\"254.5\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"239.7\" cy=\"182.0\" r=\"1.1\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"159.4\" cy=\"72.3\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"216.5\" cy=\"235.7\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.7\" /><circle cx=\"257.8\" cy=\"65.7\" r=\"0.5\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"78.1\" cy=\"212.5\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"241.7\" cy=\"128.4\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"201.1\" cy=\"16.9\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"279.3\" cy=\"43.9\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"201.2\" cy=\"64.2\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"22.3\" cy=\"164.3\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"62.9\" cy=\"68.3\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"38.3\" cy=\"29.1\" r=\"0.8\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"102.2\" cy=\"140.9\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"177.9\" cy=\"15.7\" r=\"0.3\" fill=\"#baffe1\" opacity=\"0.4\" /><circle cx=\"137.3\" cy=\"216.1\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"38.2\" cy=\"230.7\" r=\"0.7\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"206.5\" cy=\"249.6\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"283.2\" cy=\"234.1\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"217.5\" cy=\"226.7\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"254.8\" cy=\"203.8\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"211.4\" cy=\"31.5\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"14.9\" cy=\"110.2\" r=\"1.1\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"272.7\" cy=\"195.8\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"169.2\" cy=\"159.1\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"205.5\" cy=\"222.2\" r=\"1.1\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"41.8\" cy=\"77.4\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"222.1\" cy=\"190.9\" r=\"0.3\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"88.1\" cy=\"106.1\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.9\" /><circle cx=\"168.8\" cy=\"286.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"196.5\" cy=\"275.7\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"279.7\" cy=\"248.2\" r=\"1.1\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"148.5\" cy=\"90.5\" r=\"0.8\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"90.9\" cy=\"192.8\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.7\" /><circle cx=\"218.4\" cy=\"19.4\" r=\"0.5\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"124.8\" cy=\"200.9\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"25.8\" cy=\"284.9\" r=\"0.7\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"73.7\" cy=\"210.5\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.3\" /><circle cx=\"39.2\" cy=\"235.6\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"237.4\" cy=\"178.6\" r=\"0.3\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"137.8\" cy=\"68.2\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"46.3\" cy=\"134.2\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"188.5\" cy=\"200.2\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"214.7\" cy=\"77.8\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"184.5\" cy=\"111.1\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"219.9\" cy=\"64.4\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"22.9\" cy=\"28.8\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"184.0\" cy=\"40.3\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.3\" /><circle cx=\"35.9\" cy=\"198.7\" r=\"1.1\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"115.0\" cy=\"144.1\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"217.6\" cy=\"243.4\" r=\"0.3\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"238.9\" cy=\"243.3\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"83.2\" cy=\"235.5\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.7\" /><circle cx=\"285.0\" cy=\"101.8\" r=\"1.1\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"113.9\" cy=\"38.8\" r=\"0.7\" fill=\"#fff\" opacity=\"0.7\" /><circle cx=\"131.2\" cy=\"168.8\" r=\"0.8\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"14.6\" cy=\"97.6\" r=\"1.1\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"148.6\" cy=\"222.9\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"72.4\" cy=\"193.4\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"101.0\" cy=\"133.7\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"233.6\" cy=\"96.1\" r=\"0.7\" fill=\"#baffe1\" opacity=\"0.6\" /><circle cx=\"270.0\" cy=\"258.9\" r=\"0.5\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"112.9\" cy=\"112.3\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"215.9\" cy=\"113.6\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"167.3\" cy=\"60.7\" r=\"0.8\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"73.1\" cy=\"27.9\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.9\" /><circle cx=\"191.7\" cy=\"234.0\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"35.2\" cy=\"34.5\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.4\" /><circle cx=\"187.0\" cy=\"51.7\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"147.0\" cy=\"262.5\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"105.2\" cy=\"279.2\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.6\" /><circle cx=\"234.1\" cy=\"32.0\" r=\"1.1\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"240.0\" cy=\"196.0\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"257.3\" cy=\"276.3\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"233.4\" cy=\"128.4\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"56.8\" cy=\"187.3\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.4\" /><circle cx=\"129.3\" cy=\"92.6\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.5\" /><circle cx=\"43.7\" cy=\"190.8\" r=\"0.5\" fill=\"#fff\" opacity=\"0.8\" /><circle cx=\"16.7\" cy=\"144.8\" r=\"0.3\" fill=\"#d4ffea\" opacity=\"0.4\" /><circle cx=\"62.9\" cy=\"72.0\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.7\" /><circle cx=\"73.8\" cy=\"63.1\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"221.1\" cy=\"98.0\" r=\"1.1\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"145.8\" cy=\"123.1\" r=\"0.7\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"73.0\" cy=\"25.7\" r=\"0.5\" fill=\"#bfffe3\" opacity=\"0.9\" /><circle cx=\"231.3\" cy=\"225.7\" r=\"0.3\" fill=\"#baffe1\" opacity=\"0.9\" /><circle cx=\"253.2\" cy=\"261.8\" r=\"0.8\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"179.3\" cy=\"55.4\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.4\" /><circle cx=\"262.6\" cy=\"235.6\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.6\" /><circle cx=\"26.6\" cy=\"169.8\" r=\"0.5\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"264.9\" cy=\"53.1\" r=\"0.5\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"181.7\" cy=\"157.7\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.3\" /><circle cx=\"218.6\" cy=\"162.0\" r=\"1.1\" fill=\"#d4ffea\" opacity=\"0.3\" /><circle cx=\"63.8\" cy=\"65.3\" r=\"0.3\" fill=\"#bfffe3\" opacity=\"0.4\" /><circle cx=\"162.0\" cy=\"157.1\" r=\"0.5\" fill=\"#d4ffea\" opacity=\"0.5\" /><circle cx=\"123.9\" cy=\"165.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"201.6\" cy=\"41.2\" r=\"0.8\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"228.5\" cy=\"45.6\" r=\"0.8\" fill=\"#fff\" opacity=\"0.9\" /><circle cx=\"208.4\" cy=\"143.2\" r=\"0.7\" fill=\"#fff\" opacity=\"0.6\" /><circle cx=\"14.9\" cy=\"285.7\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"115.8\" cy=\"161.0\" r=\"0.7\" fill=\"#d4ffea\" opacity=\"0.8\" /><circle cx=\"165.3\" cy=\"36.0\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.5\" /><circle cx=\"42.2\" cy=\"97.5\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.8\" /><circle cx=\"103.5\" cy=\"240.2\" r=\"0.3\" fill=\"#fff\" opacity=\"0.4\" /><circle cx=\"38.1\" cy=\"199.0\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.4\" /><circle cx=\"22.1\" cy=\"139.8\" r=\"0.3\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"55.4\" cy=\"46.3\" r=\"0.8\" fill=\"#fff\" opacity=\"0.5\" /><circle cx=\"239.2\" cy=\"267.8\" r=\"0.5\" fill=\"#baffe1\" opacity=\"0.8\" /><circle cx=\"238.6\" cy=\"118.5\" r=\"0.7\" fill=\"#bfffe3\" opacity=\"0.7\" /><polygon points=\"-28.7,-5.5 28.5,-10.5 -26.9,27\" fill=\"#8fffc7\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"28.5,-10.5 37.9,43.7 -26.9,27\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"28.5,-10.5 62.6,-3 37.9,43.7\" fill=\"#b1ffdd\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.6,-3 79.8,40.8 37.9,43.7\" fill=\"#b1ffdd\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.6,-3 123,-9.7 79.8,40.8\" fill=\"#a8ffd9\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"123,-9.7 102.9,33.9 79.8,40.8\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"123,-9.7 160.1,-16.3 102.9,33.9\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"160.1,-16.3 159.9,28.8 102.9,33.9\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"160.1,-16.3 192.1,-13.1 159.9,28.8\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"192.1,-13.1 216.8,34.8 159.9,28.8\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"192.1,-13.1 252.2,-20.3 216.8,34.8\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"252.2,-20.3 241,45.6 216.8,34.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"252.2,-20.3 327.6,-16.4 241,45.6\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"327.6,-16.4 310.2,48.3 241,45.6\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-26.9,27 37.9,43.7 -21.2,87.2\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"37.9,43.7 20.9,85.6 -21.2,87.2\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"37.9,43.7 79.8,40.8 20.9,85.6\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"79.8,40.8 61.9,74.9 20.9,85.6\" fill=\"#b1ffdd\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"79.8,40.8 102.9,33.9 61.9,74.9\" fill=\"#b1ffdd\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"102.9,33.9 124.5,79.6 61.9,74.9\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"102.9,33.9 159.9,28.8 124.5,79.6\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"159.9,28.8 167.3,79 124.5,79.6\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"159.9,28.8 216.8,34.8 167.3,79\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"216.8,34.8 217.2,95.5 167.3,79\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"216.8,34.8 241,45.6 217.2,95.5\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"241,45.6 256.6,92.3 217.2,95.5\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"241,45.6 310.2,48.3 256.6,92.3\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"310.2,48.3 322.1,91.5 256.6,92.3\" fill=\"#8fffc7\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-21.2,87.2 20.9,85.6 -29.8,133.4\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"20.9,85.6 33.5,126.8 -29.8,133.4\" fill=\"#8fffc7\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"20.9,85.6 61.9,74.9 33.5,126.8\" fill=\"#b1ffdd\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"61.9,74.9 81,143.3 33.5,126.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"61.9,74.9 124.5,79.6 81,143.3\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"124.5,79.6 112.7,130.8 81,143.3\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"124.5,79.6 167.3,79 112.7,130.8\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"167.3,79 158.7,131.3 112.7,130.8\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"167.3,79 217.2,95.5 158.7,131.3\" fill=\"#8fffc7\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.2,95.5 217.9,131.3 158.7,131.3\" fill=\"#b1ffdd\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.2,95.5 256.6,92.3 217.9,131.3\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"256.6,92.3 237.7,124.2 217.9,131.3\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"256.6,92.3 322.1,91.5 237.7,124.2\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"322.1,91.5 325.7,145.8 237.7,124.2\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-29.8,133.4 33.5,126.8 -20.1,181.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"33.5,126.8 26.3,188 -20.1,181.8\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"33.5,126.8 81,143.3 26.3,188\" fill=\"#a9ffda\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"81,143.3 62.8,184.6 26.3,188\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"81,143.3 112.7,130.8 62.8,184.6\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"112.7,130.8 116.5,184.9 62.8,184.6\" fill=\"#b2ffde\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"112.7,130.8 158.7,131.3 116.5,184.9\" fill=\"#b1ffdd\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"158.7,131.3 151.7,174.1 116.5,184.9\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"158.7,131.3 217.9,131.3 151.7,174.1\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.9,131.3 201.1,192.2 151.7,174.1\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"217.9,131.3 237.7,124.2 201.1,192.2\" fill=\"#a9ffda\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"237.7,124.2 246,184.3 201.1,192.2\" fill=\"#a9ffda\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"237.7,124.2 325.7,145.8 246,184.3\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"325.7,145.8 315,172.5 246,184.3\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"-20.1,181.8 26.3,188 -31.3,237.5\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"26.3,188 32.2,227 -31.3,237.5\" fill=\"#a9ffda\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"26.3,188 62.8,184.6 32.2,227\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.8,184.6 74.8,234.2 32.2,227\" fill=\"#8fffc7\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"62.8,184.6 116.5,184.9 74.8,234.2\" fill=\"#a8ffd9\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"116.5,184.9 125.4,241 74.8,234.2\" fill=\"#b1ffdd\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"116.5,184.9 151.7,174.1 125.4,241\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"151.7,174.1 157.6,241.7 125.4,241\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"151.7,174.1 201.1,192.2 157.6,241.7\" fill=\"#b1ffdd\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"201.1,192.2 217,232.2 157.6,241.7\" fill=\"#ffffff\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"201.1,192.2 246,184.3 217,232.2\" fill=\"#b2ffde\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"246,184.3 260,229.8 217,232.2\" fill=\"#a9ffda\" fill-opacity=\"0.1\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"246,184.3 315,172.5 260,229.8\" fill=\"#b1ffdd\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"315,172.5 316.8,223.9 260,229.8\" fill=\"#ffffff\" fill-opacity=\"0\" stroke=\"#d9ffef\" stroke-opacity=\".12\" stroke-width=\".6\" /><polygon points=\"150,124 350,124 349.6,135.8\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 346.2,163 343.5,174.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 334.8,200.5 329.9,211.3\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 316.3,235.1 309.5,244.7\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 291.4,265.4 282.9,273.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 261.1,290.3 251.1,296.6\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 226.5,308.8 215.5,313\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 189,320.2 177.4,322.1\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 150,324 138.2,323.6\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 111,320.2 99.5,317.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 73.5,308.8 62.7,303.9\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 38.9,290.3 29.3,283.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 8.6,265.4 0.5,256.9\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -16.3,235.1 -22.6,225.1\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -34.8,200.5 -39,189.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -46.2,163 -48.1,151.4\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -50,124 -49.6,112.2\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -46.2,85 -43.5,73.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -34.8,47.5 -29.9,36.7\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 -16.3,12.9 -9.5,3.3\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 8.6,-17.4 17.1,-25.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 38.9,-42.3 48.9,-48.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 73.5,-60.8 84.5,-65\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 111,-72.2 122.6,-74.1\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 150,-76 161.8,-75.7\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 189,-72.2 200.5,-69.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 226.5,-60.8 237.3,-56\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 261.1,-42.3 270.7,-35.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 291.4,-17.4 299.5,-8.8\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 316.3,12.9 322.6,22.9\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 334.8,47.5 339,58.5\" fill=\"#ffffff\" opacity=\"0.1\" /><polygon points=\"150,124 346.2,85 348.1,96.6\" fill=\"#ffffff\" opacity=\"0.1\" />",
 "diamond": "<g transform=\"rotate(-24 150 126)\"><ellipse cx=\"150\" cy=\"126\" rx=\"132\" ry=\"43\" fill=\"none\" stroke=\"#3effab\" stroke-width=\"3\" opacity=\".25\" /><ellipse cx=\"150\" cy=\"126\" rx=\"132\" ry=\"43\" fill=\"none\" stroke=\"#7affc5\" stroke-width=\"1.4\" /><ellipse cx=\"150\" cy=\"126\" rx=\"139\" ry=\"49\" fill=\"none\" stroke=\"#60ffc5\" stroke-width=\".8\" opacity=\".8\" /></g><circle cx=\"150\" cy=\"124\" r=\"70\" fill=\"url(#__ID__-white)\" opacity=\".22\" /><g><polygon points=\"87,67 213,67 253,107 150,209 47,107\" fill=\"#000\" fill-opacity=\".35\" /><polygon points=\"87,65 213,65 253,105 150,207 47,105\" fill=\"#64fba6\" /><polygon points=\"87,65 213,65 190,98 110,98\" fill=\"#a0f1ce\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"87,65 110,98 47,105\" fill=\"#26c990\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"213,65 253,105 190,98\" fill=\"#2ecf95\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"87,65 150,65 150,91 110,98\" fill=\"#64fba6\" fill-opacity=\".94\" stroke=\"#64fba6\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,65 213,65 190,98 150,91\" fill=\"#5ee1af\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"110,98 150,91 190,98 150,105\" fill=\"#46d9a2\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"47,105 110,98 89,133\" fill=\"#0fb57e\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"110,98 150,105 89,133\" fill=\"#10b981\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"47,105 89,133 105,163\" fill=\"#079c6d\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"110,98 150,105 150,153 89,133\" fill=\"#55deaa\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,105 190,98 211,133 150,153\" fill=\"#64fba6\" fill-opacity=\".94\" stroke=\"#64fba6\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"190,98 253,105 211,133\" fill=\"#0aa573\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"253,105 195,163 211,133\" fill=\"#0ba976\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"253,105 195,163 150,207\" fill=\"#04704f\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"47,105 105,163 150,207\" fill=\"#058b61\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"89,133 150,153 105,163\" fill=\"#23c78e\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,153 211,133 195,163\" fill=\"#21c58c\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"105,163 150,153 150,207\" fill=\"#0daf7a\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"150,153 195,163 150,207\" fill=\"#2ecf95\" fill-opacity=\".94\" stroke=\"#a7f3d0\" stroke-opacity=\".85\" stroke-width=\".7\" stroke-linejoin=\"round\" /><polygon points=\"87,65 213,65 253,105 150,207 47,105\" fill=\"none\" stroke=\"#64fba6\" stroke-width=\"2\" stroke-linejoin=\"round\" /></g><path d=\"M101 80H199L223 113L150 192L77 113Z\" fill=\"__INSET__\" opacity=\".9\" stroke=\"#64fba6\" stroke-width=\"1.2\" /><path d=\"M104 84H196L217 113L150 185L83 113Z\" fill=\"none\" stroke=\"#4fffb3\" stroke-opacity=\".65\" stroke-width=\".7\" /><circle cx=\"150\" cy=\"129\" r=\"49\" fill=\"url(#__ID__-neb2)\" opacity=\".45\" /><path d=\"M18 177 C40 204 113 190 181 157\" fill=\"none\" stroke=\"#64fba6\" stroke-width=\"0\" /><g><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(2.7,6)\" fill=\"#1eb961\" stroke=\"#1eb961\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(2.2,5)\" fill=\"#1eb961\" stroke=\"#1eb961\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(1.8,4)\" fill=\"#1eb961\" stroke=\"#1eb961\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(1.4,3)\" fill=\"#1eb961\" stroke=\"#1eb961\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(0.9,2)\" fill=\"#1eb961\" stroke=\"#1eb961\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" transform=\"translate(0.5,1)\" fill=\"#1eb961\" stroke=\"#1eb961\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" fill=\"#64fba6\" stroke=\"#64fba6\" stroke-width=\"5\" stroke-linejoin=\"round\" data-chase=\"number\">__NUM__</text><text x=\"150\" y=\"165\" text-anchor=\"middle\" font-family=\"ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif\" font-weight=\"900\" font-style=\"italic\" font-size=\"__NUMSIZE__\" letter-spacing=\"__NUMSPACE__\" fill=\"url(#__ID__-num)\" stroke=\"#64fba6\" stroke-width=\".6\" paint-order=\"stroke\" data-chase=\"number\">__NUM__</text></g><path d=\"M22 174 C51 192 89 190 119 182\" fill=\"none\" stroke=\"#82ffc9\" stroke-width=\"2\" stroke-linecap=\"round\" /><path d=\"M210 145 C249 125 275 102 282 83\" fill=\"none\" stroke=\"#64fba6\" stroke-width=\"2\" stroke-linecap=\"round\" /><g transform=\"translate(33 137) rotate(-25) scale(0.9)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#6fffc1\" stroke=\"#64fba6\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#46efa6\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#64fba6\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#35f093\" /></g><g transform=\"translate(267 157) rotate(28) scale(1.1)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#6fffc1\" stroke=\"#64fba6\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#46efa6\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#64fba6\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#35f093\" /></g><g transform=\"translate(65 48) rotate(20) scale(0.5)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#6fffc1\" stroke=\"#64fba6\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#46efa6\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#64fba6\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#35f093\" /></g><g transform=\"translate(239 45) rotate(-18) scale(0.6)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#6fffc1\" stroke=\"#64fba6\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#46efa6\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#64fba6\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#35f093\" /></g><g transform=\"translate(62 190) rotate(35) scale(0.6)\"><path d=\"M0 -15L8 -5L5 12L0 17L-6 10L-8 -5Z\" fill=\"#6fffc1\" stroke=\"#64fba6\" stroke-width=\".8\" /><path d=\"M0 -15L0 17L5 12L8 -5Z\" fill=\"#46efa6\" /><path d=\"M-8 -5L0 -1L8 -5L0 -15Z\" fill=\"#64fba6\" /><path d=\"M-8 -5L-6 10L0 17L0 -1Z\" fill=\"#35f093\" /></g><path d=\"M88 55 Q89.6 63.4 98 65 Q89.6 66.6 88 75 Q86.4 66.6 78 65 Q86.4 63.4 88 55Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M253 96 Q254.44 103.6 262 105 Q254.44 106.4 253 114 Q251.56 106.4 244 105 Q251.56 103.6 253 96Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M47 98 Q48.12 103.9 54 105 Q48.12 106.1 47 112 Q45.88 106.1 40 105 Q45.88 103.9 47 98Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M215 59 Q215.96 64 221 65 Q215.96 66 215 71 Q214.04 66 209 65 Q214.04 64 215 59Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M30 68 Q30.8 72.2 35 73 Q30.8 73.8 30 78 Q29.2 73.8 25 73 Q29.2 72.2 30 68Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M272 187 Q272.96 192 278 193 Q272.96 194 272 199 Q271.04 194 266 193 Q271.04 192 272 187Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M183 43 Q183.64 46.4 187 47 Q183.64 47.6 183 51 Q182.36 47.6 179 47 Q182.36 46.4 183 43Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M119 187 Q119.8 191.2 124 192 Q119.8 192.8 119 197 Q118.2 192.8 114 192 Q118.2 191.2 119 187Z\" fill=\"#64fba6\" opacity=\"1\" /><path d=\"M246 21.9 Q246.016 22 246.1 22 Q246.016 22 246 22.1 Q245.984 22 245.9 22 Q245.984 22 246 21.9Z\" fill=\"#64fba6\" opacity=\"1\" />",
 "header": "<path d=\"M11 11H289V33H11Z\" fill=\"__DARK__\" fill-opacity=\".94\" /><path d=\"M11 33H289\" stroke=\"#eafff6\" stroke-opacity=\".6\" stroke-width=\".7\" /><text x=\"22\" y=\"25.5\" font-size=\"8\" fill=\"#eafff6\" font-weight=\"850\" text-anchor=\"start\" textLength=\"105\" lengthAdjust=\"spacingAndGlyphs\">GRIDIRON LEGENDS</text><text x=\"278\" y=\"25.5\" font-size=\"__YEARSIZE__\" fill=\"#eafff6\" font-weight=\"900\" text-anchor=\"end\" textLength=\"__YEARWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"year\">__YEAR__</text><g data-chase=\"potw\"><rect x=\"158\" y=\"14\" width=\"53\" height=\"16\" rx=\"3\" fill=\"#047857\" stroke=\"#a7f3d0\" stroke-width=\".8\"/><text x=\"184.5\" y=\"25\" font-size=\"8.5\" fill=\"#ffffff\" font-weight=\"900\" text-anchor=\"middle\" textLength=\"29\" lengthAdjust=\"spacingAndGlyphs\">POTW</text></g>",
 "badges": "<path d=\"M31 39L48 48V66L31 75L16 66V48Z\" fill=\"__BADGE__\" stroke=\"#d9ffef\" stroke-width=\"1\" /><text x=\"31.5\" y=\"56\" font-size=\"__OVRSIZE__\" fill=\"#fff\" font-weight=\"950\" text-anchor=\"middle\" letter-spacing=\"0\" textLength=\"__OVRWIDTH__\" data-chase=\"ovr\">__OVR__</text><text x=\"31.5\" y=\"65\" font-size=\"4.8\" fill=\"#b9ffe1\" font-weight=\"800\" text-anchor=\"middle\" letter-spacing=\"0.7\">OVR</text><path d=\"M269 39L284 48V66L269 75L252 66V48Z\" fill=\"__BADGE__\" stroke=\"__TEAMLIGHT__\" stroke-width=\"1.3\" /><text x=\"268\" y=\"56\" font-size=\"__ABBRSIZE__\" fill=\"#fff\" font-weight=\"950\" text-anchor=\"middle\" letter-spacing=\"0\" textLength=\"__ABBRWIDTH__\" data-chase=\"abbr\">__ABBR__</text><text x=\"268\" y=\"66\" font-size=\"__POSSIZE__\" fill=\"__TEAMLIGHT__\" font-weight=\"900\" text-anchor=\"middle\" letter-spacing=\"0\" textLength=\"__POSWIDTH__\" data-chase=\"pos\">__POS__</text>",
 "footer": "<path d=\"M11 207H289V289H11Z\" fill=\"__DARK__\" opacity=\".94\" /><path d=\"M18 213L25 207H226V246L219 251H25L18 246Z\" fill=\"url(#__ID__-plate)\" stroke=\"#fff\" stroke-width=\"1\" /><path d=\"M18 213L25 207H31V251H25L18 246Z\" fill=\"__PRIMARY__\" /><path d=\"M31 207H35V251H31Z\" fill=\"__SECONDARY__\" /><text x=\"42\" y=\"232\" font-size=\"__NAMESIZE__\" fill=\"#0d4e32\" font-weight=\"1000\" text-anchor=\"start\" textLength=\"__NAMEWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" font-style=\"italic\" data-chase=\"name\">__NAME__</text><text x=\"43\" y=\"244\" font-size=\"__TEAMLINESIZE__\" fill=\"__TEAMINK__\" font-weight=\"900\" text-anchor=\"start\" textLength=\"__TEAMLINEWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"teamline\">__TEAMLINE__</text><text x=\"22\" y=\"266\" font-size=\"7.5\" fill=\"#fff\" font-weight=\"900\" text-anchor=\"start\" textLength=\"72\" lengthAdjust=\"spacingAndGlyphs\">CHASE BINDER</text><text x=\"22\" y=\"277\" font-size=\"__PACKSIZE__\" fill=\"#c4ffe5\" font-weight=\"700\" text-anchor=\"start\" textLength=\"__PACKWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"pack\">__PACK__</text><path d=\"M119 258V281\" stroke=\"#9fffd5\" stroke-opacity=\".3\" /><text x=\"205\" y=\"261\" font-size=\"6\" fill=\"#c4ffe5\" font-weight=\"800\" text-anchor=\"end\" textLength=\"23\" lengthAdjust=\"spacingAndGlyphs\">VALUE</text><g transform=\"translate(__COINX__ 0)\"><circle cx=\"145\" cy=\"271\" r=\"5\" fill=\"url(#__ID__-gold)\" stroke=\"#aeffdc\" stroke-width=\".6\" /><circle cx=\"145\" cy=\"271\" r=\"3.3\" fill=\"none\" stroke=\"#0e9b55\" stroke-width=\".7\" /></g><text x=\"205\" y=\"276\" font-size=\"__VALUESIZE__\" fill=\"#fff\" font-weight=\"950\" text-anchor=\"end\" textLength=\"__VALUEWIDTH__\" lengthAdjust=\"spacingAndGlyphs\" data-chase=\"value\">__VALUE__</text><g transform=\"rotate(-8 252 247)\"><polygon points=\"285,247 282.4,249.4 284.6,252.2 281.7,254.1 283.4,257.2 280.2,258.7 281.4,262 278,262.9 278.7,266.4 275.2,266.8 275.3,270.3 271.8,270.2 271.4,273.7 267.9,273 267,276.4 263.7,275.2 262.2,278.4 259.1,276.7 257.2,279.6 254.4,277.4 252,280 249.6,277.4 246.8,279.6 244.9,276.7 241.8,278.4 240.3,275.2 237,276.4 236.1,273 232.6,273.7 232.2,270.2 228.7,270.3 228.8,266.8 225.3,266.4 226,262.9 222.6,262 223.8,258.7 220.6,257.2 222.3,254.1 219.4,252.2 221.6,249.4 219,247 221.6,244.6 219.4,241.8 222.3,239.9 220.6,236.8 223.8,235.3 222.6,232 226,231.1 225.3,227.6 228.8,227.2 228.7,223.7 232.2,223.8 232.6,220.3 236.1,221 237,217.6 240.3,218.8 241.8,215.6 244.9,217.3 246.8,214.4 249.6,216.6 252,214 254.4,216.6 257.2,214.4 259.1,217.3 262.2,215.6 263.7,218.8 267,217.6 267.9,221 271.4,220.3 271.8,223.8 275.3,223.7 275.2,227.2 278.7,227.6 278,231.1 281.4,232 280.2,235.3 283.4,236.8 281.7,239.9 284.6,241.8 282.4,244.6\" fill=\"url(#__ID__-gold)\" stroke=\"#fff5c5\" stroke-width=\"1.2\" /><path d=\"M280.00 247.00L282.00 247\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.85 249.93L281.84 250.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.39 252.82L281.34 253.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M278.63 255.65L280.53 256.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M277.58 258.39L279.41 259.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M276.25 261.00L277.98 262\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M274.65 263.46L276.27 264.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M272.81 265.74L274.29 267.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M270.74 267.81L272.07 269.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M268.46 269.65L269.63 271.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M266.00 271.25L267.00 273\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M263.39 272.58L264.20 274.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M260.65 273.63L261.27 275.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M257.82 274.39L258.24 276.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M254.93 274.85L255.14 276.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M252.00 275.00L252.00 277\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M249.07 274.85L248.86 276.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M246.18 274.39L245.76 276.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M243.35 273.63L242.73 275.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M240.61 272.58L239.80 274.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M238.00 271.25L237.00 273\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M235.54 269.65L234.37 271.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M233.26 267.81L231.93 269.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M231.19 265.74L229.71 267.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M229.35 263.46L227.73 264.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M227.75 261.00L226.02 262\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M226.42 258.39L224.59 259.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M225.37 255.65L223.47 256.3\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.61 252.82L222.66 253.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.15 249.93L222.16 250.1\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.00 247.00L222.00 247\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.15 244.07L222.16 243.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M224.61 241.18L222.66 240.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M225.37 238.35L223.47 237.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M226.42 235.61L224.59 234.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M227.75 233.00L226.02 232\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M229.35 230.54L227.73 229.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M231.19 228.26L229.71 226.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M233.26 226.19L231.93 224.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M235.54 224.35L234.37 222.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M238.00 222.75L237.00 221\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M240.61 221.42L239.80 219.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M243.35 220.37L242.73 218.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M246.18 219.61L245.76 217.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M249.07 219.15L248.86 217.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M252.00 219.00L252.00 217\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M254.93 219.15L255.14 217.2\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M257.82 219.61L258.24 217.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M260.65 220.37L261.27 218.5\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M263.39 221.42L264.20 219.6\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M266.00 222.75L267.00 221\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M268.46 224.35L269.63 222.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M270.74 226.19L272.07 224.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M272.81 228.26L274.29 226.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M274.65 230.54L276.27 229.4\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M276.25 233.00L277.98 232\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M277.58 235.61L279.41 234.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M278.63 238.35L280.53 237.7\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.39 241.18L281.34 240.8\" stroke=\"#8d6116\" stroke-width=\".6\" /><path d=\"M279.85 244.07L281.84 243.9\" stroke=\"#8d6116\" stroke-width=\".6\" /><circle cx=\"252\" cy=\"247\" r=\"27\" fill=\"none\" stroke=\"#714a0c\" stroke-width=\"1\" /><circle cx=\"252\" cy=\"247\" r=\"25.5\" fill=\"none\" stroke=\"#fff6ce\" stroke-width=\".7\" /><text x=\"252\" y=\"235\" font-size=\"6.5\" fill=\"#533006\" font-weight=\"900\" text-anchor=\"middle\" textLength=\"31\" lengthAdjust=\"spacingAndGlyphs\">\u2605 CHASE \u2605</text><path d=\"M232 239H272M232 257H272\" stroke=\"#8c6014\" stroke-width=\".7\" /><text x=\"252.4\" y=\"253.7\" font-size=\"18\" fill=\"#fff4bf\" font-weight=\"1000\" text-anchor=\"middle\" textLength=\"43\" lengthAdjust=\"spacingAndGlyphs\">1 OF 1</text><text x=\"252\" y=\"252.7\" font-size=\"18\" fill=\"#3a2203\" font-weight=\"1000\" text-anchor=\"middle\" textLength=\"43\" lengthAdjust=\"spacingAndGlyphs\">1 OF 1</text><text x=\"252\" y=\"265\" font-size=\"6\" fill=\"#533006\" font-weight=\"900\" text-anchor=\"middle\" textLength=\"25\" lengthAdjust=\"spacingAndGlyphs\">NO. 001</text></g>",
 "gemTL": "<g transform=\"rotate(0 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#b4f4d8\" stroke=\"#39dfa2\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#d1fae5\" stroke=\"#072e1d\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#d1fae5\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#45d9a2\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#10b880\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#0eb27c\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#2dce94\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#d1fae5\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#69e5b5\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#26c990\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#b9f5da\" stroke=\"#88fcba\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>",
 "gemTR": "<g transform=\"rotate(90 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#b4f4d8\" stroke=\"#39dfa2\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#d1fae5\" stroke=\"#072e1d\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#d1fae5\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#21c58c\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#0aa674\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#059367\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#12bb82\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#59e0ac\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#0db07b\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#d1fae5\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#6ae6b5\" stroke=\"#88fcba\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>",
 "gemBR": "<g transform=\"rotate(180 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#b4f4d8\" stroke=\"#39dfa2\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#d1fae5\" stroke=\"#072e1d\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#d1fae5\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#45d9a2\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#10b880\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#0eb27c\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#2dce94\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#d1fae5\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#69e5b5\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#26c990\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#b9f5da\" stroke=\"#88fcba\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>",
 "gemBL": "<g transform=\"rotate(270 150 150)\"><circle cx=\"10\" cy=\"10\" r=\"9\" fill=\"#b4f4d8\" stroke=\"#39dfa2\" stroke-width=\".7\" /><polygon points=\"16.9,12.9 12.9,16.9 7.1,16.9 3.1,12.9 3.1,7.1 7.1,3.1 12.9,3.1 16.9,7.1\" fill=\"#d1fae5\" stroke=\"#072e1d\" stroke-opacity=\".55\" stroke-width=\".6\" /><polygon points=\"16.9,12.9 12.9,16.9 11.4,13.3 13.3,11.4\" fill=\"#d1fae5\" /><polygon points=\"12.9,16.9 7.1,16.9 8.6,13.3 11.4,13.3\" fill=\"#21c58c\" /><polygon points=\"7.1,16.9 3.1,12.9 6.7,11.4 8.6,13.3\" fill=\"#0aa674\" /><polygon points=\"3.1,12.9 3.1,7.1 6.7,8.6 6.7,11.4\" fill=\"#059367\" /><polygon points=\"3.1,7.1 7.1,3.1 8.6,6.7 6.7,8.6\" fill=\"#12bb82\" /><polygon points=\"7.1,3.1 12.9,3.1 11.4,6.7 8.6,6.7\" fill=\"#59e0ac\" /><polygon points=\"12.9,3.1 16.9,7.1 13.3,8.6 11.4,6.7\" fill=\"#0db07b\" /><polygon points=\"16.9,7.1 16.9,12.9 13.3,11.4 13.3,8.6\" fill=\"#d1fae5\" /><polygon points=\"13.3,11.4 11.4,13.3 8.6,13.3 6.7,11.4 6.7,8.6 8.6,6.7 11.4,6.7 13.3,8.6\" fill=\"#6ae6b5\" stroke=\"#88fcba\" stroke-opacity=\".75\" stroke-width=\".4\" /></g>"
};;
// Canvas sanitizes inline HTML, so its copy uses an equivalent SVG image.
const CHASE_ART_AS_IMAGE = false;
let chaseTextContext: CanvasRenderingContext2D | null | undefined = undefined;
const chaseEscape = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
function chaseTextWidth(text: string, size: number, weight = 900, italic = false): number {
  if (chaseTextContext === undefined) {
    try { chaseTextContext = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d"); }
    catch { chaseTextContext = null; }
  }
  if (chaseTextContext) {
    chaseTextContext.font = `${italic ? "italic " : ""}${Math.min(900, weight)} ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
    return chaseTextContext.measureText(text).width;
  }
  return text.length * size * 0.72;
}

function ChaseFace(p: { card: Card; compact: boolean }): ReactNode {
  const card = p.card, compact = p.compact;
  const player = playerOf(card.playerId), team = player.team;
  const [instance] = useState(() => ++chaseInstance);
  const ref = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(compact ? 516 : 300);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        const h = Math.round(300 * el.clientHeight / el.clientWidth);
        setHeight(Math.abs(h - 300) <= 8 ? 300 : h);
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const id = "glc-" + card.uid.replace(/[^a-zA-Z0-9_-]/g, "_") + "-" + instance;
  const bright = (color: string): string => {
    const rgb = hexRgb(color), max = Math.max(...rgb);
    const boosted = "#" + rgb.map((v) => Math.min(255, Math.round(v * 235 / Math.max(1, max))).toString(16).padStart(2, "0")).join("");
    return lum(boosted) < 0.38 ? mixHex(boosted, "#ffffff", 0.32) : boosted;
  };
  const potwChase = isPotwChaseCard(card);
  const dark = potwChase ? "#03251d" : mixHex(team.primary, "#070b24", 0.72);
  const dark2 = mixHex(team.secondary, "#090c2c", 0.7);
  const badge = lum(team.primary) > 0.4 ? mixHex(team.primary, "#070b24", 0.58) : team.primary;
  const neb1 = bright(team.secondary), neb2 = bright(team.primary);
  const teamInk = lum(team.secondary) > 0.35 ? mixHex(team.secondary, "#000000", 0.62) : mixHex(team.secondary, "#000000", 0.18);
  const value = sellVal(card).toLocaleString("en-US");
  const H = height, portrait = H > 310;
  const num = String(player.num);
  const vars: Record<string, string> = {
    ID: id, PRIMARY: team.primary, SECONDARY: team.secondary,
    DARK: dark, DARK2: dark2, DARKMIX: mixHex(dark, team.primary, 0.22),
    NEB1: neb1, NEB1B: mixHex(neb1, team.primary, 0.35),
    NEB2: neb2, NEB2B: mixHex(neb2, team.primary, 0.45),
    INSET: mixHex(team.primary, "#0b123c", 0.72), BADGE: badge,
    TEAMLIGHT: mixHex(neb1, "#ffffff", 0.45), TEAMINK: teamInk,
    NUM: num, NUMSIZE: num.length <= 2 ? "99" : "76", NUMSPACE: num.length === 1 ? "0" : "-5",
  };
  if (potwChase) Object.assign(vars, {
    PRIMARY: "#059669", SECONDARY: "#10b981",
    DARK: "#03251d", DARK2: "#064e3b", DARKMIX: "#075b3d",
    NEB1: "#10b981", NEB1B: "#047857",
    NEB2: "#34d399", NEB2B: "#065f46",
    INSET: "#043d2e", BADGE: "#047857",
    TEAMLIGHT: "#a7f3d0", TEAMINK: "#022c22",
  });
  const packName = PB[originPack(card)].name.toUpperCase();
  const fields: [string, string, number, number, number, boolean][] = [
    ["YEAR", YEAR, 9, 40, 900, false],
    ["OVR", String(overallOf(player, card.rarity)), 15, 28, 950, false],
    ["ABBR", team.abbr, 13, 27, 950, false],
    ["POS", player.pos, 5.5, 25, 900, false],
    ["NAME", player.name.toUpperCase(), 23, 174, 1000, true],
    ["TEAMLINE", team.name.toUpperCase() + "  •  " + player.pos, 6.8, 169, 900, false],
    ["PACK", packName, 6.5, 92, 700, false],
    ["VALUE", value, 17, 62, 950, false],
  ];
  for (const [key, text, base, max, weight, italic] of fields) {
    const enlarged = portrait && ["YEAR", "ABBR", "POS", "TEAMLINE", "PACK", "VALUE"].includes(key) ? base * (key === "VALUE" ? 1.15 : 1.55) : base;
    const natural = chaseTextWidth(text, enlarged, weight, italic);
    const size = natural > max ? enlarged * max / natural : enlarged;
    vars[key] = chaseEscape(text);
    vars[key + "SIZE"] = size.toFixed(2);
    vars[key + "WIDTH"] = Math.max(1, Math.min(max, natural)).toFixed(2);
  }
  vars.FRAMEINK = potwChase ? "#065f46" : "#20356d";
  vars.COINX = (205 - Number(vars.VALUEWIDTH) - 9 - 145).toFixed(2);

  const C = potwChase ? CHASE_COSMOS_POTW : CHASE_COSMOS;
  let content: string;
  if (!portrait) {
    content =
      `<rect x="1" y="1" width="298" height="298" rx="13" fill="url(#__ID__-frame)"/>` +
      C.borderTop + C.borderRight + C.borderBottom + C.borderLeft +
      `<rect x="10" y="10" width="280" height="280" rx="6" fill="url(#__ID__-bg)" stroke="__FRAMEINK__" stroke-width="1.5"/>` +
      `<rect x="12.5" y="12.5" width="275" height="275" rx="4" fill="none" stroke="#ffffff" stroke-opacity=".65" stroke-width=".7"/>` +
      `<g clip-path="url(#__ID__-inner)">${C.galaxy}${C.diamond}${C.header}${C.badges}${C.footer}</g>` +
      C.gemTL + C.gemTR + C.gemBR + C.gemBL;
  } else {
    const footerY = H - 300;
    const availableTop = 52, availableBottom = H - 94;
    const scale = Math.min(1.16, (availableBottom - availableTop) / 174);
    const center = (availableTop + availableBottom) / 2;
    const dy = center - 124 * scale;
    content =
      `<rect x="1" y="1" width="298" height="${H - 2}" rx="13" fill="url(#__ID__-frame)"/>` +
      C.borderTop +
      `<g transform="translate(0 ${footerY})">${C.borderBottom}</g>` +
      `<g transform="scale(1 ${H / 300})">${C.borderRight}${C.borderLeft}</g>` +
      `<rect x="10" y="10" width="280" height="${H - 20}" rx="6" fill="url(#__ID__-bg)" stroke="__FRAMEINK__" stroke-width="1.5"/>` +
      `<rect x="12.5" y="12.5" width="275" height="${H - 25}" rx="4" fill="none" stroke="#ffffff" stroke-opacity=".65" stroke-width=".7"/>` +
      `<g clip-path="url(#__ID__-inner)">` +
      `<g transform="scale(1 ${H / 300})">${C.galaxy}</g>` +
      `<g transform="translate(${150 - 150 * scale} ${dy}) scale(${scale})">${C.diamond}</g>` +
      C.header + C.badges +
      `<g transform="translate(0 ${footerY})">${C.footer}</g></g>` +
      C.gemTL + C.gemTR +
      `<g transform="translate(0 ${footerY})">${C.gemBR}${C.gemBL}</g>`;
  }
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="${H}" viewBox="0 0 300 ${H}" font-family="ui-sans-serif,system-ui,-apple-system,Segoe UI,Arial,sans-serif" shape-rendering="geometricPrecision" text-rendering="geometricPrecision" style="display:block;width:100%;height:100%">` + C.defs + content + "</svg>";
  if (H !== 300) svg = svg.replace('<clipPath id="__ID__-inner"><rect x="11" y="11" width="278" height="278" rx="6" /></clipPath>', `<clipPath id="__ID__-inner"><rect x="11" y="11" width="278" height="${H - 22}" rx="6" /></clipPath>`);
  svg = svg.replace(/__([A-Z0-9]+)__/g, (_: string, key: string): string => vars[key] ?? "");

  const label = `${player.name}, ${team.name}, ${player.pos}, jersey ${num}, ${overallOf(player, card.rarity)} overall, chase 1 of 1, ${YEAR}, value ${value}`;
  return (
    <div ref={ref} className={"glc-card" + (compact ? " glc-compact" : "")} data-gl-chase-face="diamond-cosmos" data-gl-chase-theme={potwChase ? "potw" : "diamond"} role="img" aria-label={label + (potwChase ? ", Player of the Week" : "")} title={player.name}
      style={{ width: "100%", height: "100%", position: "relative", overflow: "hidden", borderRadius: compact ? 9 : 12, boxSizing: "border-box", isolation: "isolate", backgroundColor: dark }}>
      {CHASE_ART_AS_IMAGE
        ? <div className="glc-art" data-gl-chase-svg={id} style={{ position: "absolute", inset: 0, backgroundImage: `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" }} />
        : <div className="glc-art" data-gl-chase-svg={id} aria-hidden="true" style={{ position: "absolute", inset: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />}
      <div className="glc-sweep" aria-hidden="true" />
    </div>
  );
}

function CardFace(p: { card: Card; compact?: boolean }): ReactNode {
  const theme = useGrokTheme();
  const c = p.compact === true, card = p.card, player = playerOf(card.playerId), r = skin(card), team = player.team;
  const { wrap, inner } = chrome(card, c, theme.font.family);
  const foil = FOIL[card.rarity], fa = FOIL_ANIM[card.rarity];
  const row: CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: c ? 8 : 9, letterSpacing: 0.4, textTransform: "uppercase", color: r.ink };
  const vk = isVariant(card.rarity) ? card.rarity : null;
  const rv = revampOf(card);
  if (isChaseCard(card)) return <ChaseFace card={card} compact={c} />;
  if (card.rarity === "patch") return <PatchJerseyFace card={card} compact={c} />;
  if (card.rarity === "techno") return <TechnoFace card={card} compact={c} />;
  return (
    <div className={vk ? "glv-card glv-" + vk : undefined} data-gl-revamp={rv ? (rv.boom ? "boom-" : "") + card.rarity : undefined} style={wrap}>
      <div style={inner}>
        <div style={{ ...row, padding: c ? "3px 5px" : "5px 7px", fontWeight: theme.weight.semibold, opacity: 0.85, ...(rv ? { color: rv.ink, opacity: 1 } : {}), ...(rv?.boom ? { alignItems: "center", gap: 2 } : {}) }}><span>{SET}</span>{rv?.boom ? <span style={{ fontSize: c ? 6 : 8, fontWeight: 900, letterSpacing: c ? 0 : .5, padding: c ? "1px 3px" : "2px 5px", borderRadius: 3, background: isBust(card) ? "#403b36" : "#4a120b", color: isBust(card) ? "#e0d8cc" : "#ffe08a", lineHeight: 1, whiteSpace: "nowrap" }}>◆ BOOM OR BUST</span> : null}<span>{YEAR}</span></div>
        <div className="glv-artpanel" style={{ height: vk === "downtown" ? (c ? 62 : 138) : c && (vk === "patch" || vk === "rauto" || vk === "black") ? 46 : c ? (card.rarity === "auto" || card.rarity === "super" || card.rarity === "potw" ? 72 : 78) : 112, margin: c ? "0 5px" : "0 7px", borderRadius: 6, position: "relative", filter: isBust(card) ? "grayscale(0.85) sepia(0.2) brightness(0.88)" : undefined, background: "linear-gradient(160deg, " + team.primary + " 0%, " + team.primary + " 55%, " + team.secondary + " 100%)", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" , ...(rv ? { backgroundImage: rv.art, backgroundSize: "100% 100%", backgroundPosition: "center", backgroundRepeat: "no-repeat", border: rv.boom ? "2px solid " + rv.border : "1px solid " + rv.border, ...(isBust(card) ? { filter: "grayscale(1) sepia(.18) brightness(.72)" } : {}) } : {})}}>
          {vk ? <VariantArt card={card} compact={c} /> : null}
          {vk ? <div className={"glv-shine glv-shine-" + vk} /> : null}
          {card.rarity === "super" ? (
            <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, opacity: 0.45 }}>
              <defs><linearGradient id={"fg-" + card.uid} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#ff4d6d" /><stop offset="40%" stopColor="#ffd24a" /><stop offset="70%" stopColor="#4ad6ff" /><stop offset="100%" stopColor="#c44dff" /></linearGradient></defs>
              <polygon points="50,4 62,38 98,38 68,58 80,94 50,72 20,94 32,58 2,38 38,38" fill={"url(#fg-" + card.uid + ")"} />
            </svg>
          ) : null}
          {card.rarity === "potw" ? <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.35, background: "repeating-linear-gradient(0deg, rgba(255,255,255,0.55) 0 1px, transparent 1px 12px), radial-gradient(circle at 50% 45%, rgba(60,255,150,0.45), transparent 70%)" }} /> : null}
          {INSERT_ICON[card.rarity] ? <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: c ? 58 : 100, lineHeight: 1, color: "rgba(255,255,255,0.28)", fontWeight: 900 }}>{INSERT_ICON[card.rarity]}</div> : null}
          {isChaseCard(card) ? <div title="Chase 1/1" style={{ position: "absolute", left: "50%", top: c ? 4 : 5, marginLeft: c ? -9 : -12, zIndex: 3, width: c ? 18 : 24, height: c ? 18 : 24 }}><svg viewBox="0 0 24 24" width="100%" height="100%" aria-label="Chase card"><defs><linearGradient id={"cg-" + card.uid} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fff2a8" /><stop offset="100%" stopColor="#e0a21a" /></linearGradient></defs><circle cx="12" cy="12" r="11" fill="#2b1a02" stroke="#ffd76a" strokeWidth="1.5" /><polygon points="12,4 14.4,9.6 20.4,10.2 15.8,14.2 17.2,20 12,16.9 6.8,20 8.2,14.2 3.6,10.2 9.6,9.6" fill={"url(#cg-" + card.uid + ")"} /></svg></div> : null}
          <div style={{ position: "absolute", left: 5, top: 5, zIndex: 2, minWidth: c ? 22 : 26, height: c ? 22 : 26, padding: "0 4px", borderRadius: 4, background: "rgba(0,0,0,0.72)", border: "1px solid rgba(255,220,80,0.85)", color: "#ffe27a", fontWeight: 800, fontSize: c ? 10 : 12, display: "flex", alignItems: "center", justifyContent: "center" , ...(rv ? { background: rv.boom ? (isBust(card) ? "#403b36" : "#191419") : card.rarity === "base" ? "#fffaf1" : "rgba(15,23,32,.86)", border: "1px solid " + (!rv.boom && card.rarity === "base" ? "#cd7f32" : rv.border), color: isBust(card) ? "#e0d8cc" : rv.boom ? rv.border : card.rarity === "base" ? "#70441f" : card.rarity === "gold" ? "#ffe27a" : "#f4f6f8" } : {})}}>{overallOf(player, card.rarity)}</div>
          <div style={{ position: "relative", zIndex: 1, color: "#fff", fontSize: c ? 32 : 62, marginTop: c ? 4 : 0, fontWeight: 900, fontStyle: "italic", letterSpacing: c ? -1 : -2, lineHeight: 0.85, textShadow: "0 2px 0 rgba(0,0,0,0.35), 0 6px 14px rgba(0,0,0,0.4)", ...(vk === "patch" ? { marginRight: c ? 44 : 65 } : {}), ...(vk === "black" ? { color: "#ffe5a0" } : {}), ...(vk === "downtown" ? { fontSize: c ? 44 : 76, WebkitTextStroke: "1.5px rgba(35,15,50,.9)", textShadow: "0 3px 0 #35204f, 0 0 18px rgba(255,190,100,.85)" } : {}), ...(vk === "mosaic" ? { WebkitTextStroke: "1px #211537", textShadow: "0 3px 0 #211537, 0 0 12px rgba(20,8,40,.95)" } : {}) , ...(rv ? { color: rv.num, textShadow: rv.boom ? "0 2px 0 #32100b,0 3px 0 #32100b,0 5px 10px #000" : rv.shadow, ...(rv.boom ? { WebkitTextStroke: "1.5px #32100b" } : {}) } : {})}}>{player.num}</div>
          <div style={{ position: "absolute", left: 6, bottom: 5, zIndex: 2 }}><PosBadge pos={player.pos} compact={c} /></div>
          <div style={{ position: "absolute", right: 5, bottom: 4, zIndex: 2 }}><TeamBadge team={team} size={c ? 24 : 32} /></div>
          <div style={{ ...badgeStyle(card.rarity, c), ...(isBust(card) ? { background: "#b8aea2", color: "#2b2620" } : {}), position: "absolute", right: 5, top: 5, zIndex: 2, ...(c && card.rarity === "black" ? { fontSize: 7, padding: "1px 3px" } : {}) , ...(rv && !rv.boom ? { background: rv.badge, color: rv.badgeInk, border: "1px solid " + (card.rarity === "base" ? "#805126" : rv.border) } : {})}}>{isBust(card) ? "Bust" : card.rarity === "black" ? serialText(card) : RB[card.rarity].short}</div>
        </div>
        <div className="glv-info" style={{ padding: c && (vk === "patch" || vk === "rauto" || vk === "black" || vk === "downtown") ? "1px 6px 0" : c ? "5px 6px 4px" : "7px 8px 6px", textAlign: "center", flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" , ...(rv ? { color: rv.ink, ...(rv.boom ? { margin: c ? "3px 5px 2px" : "6px 10px 4px" } : {}) } : {})}}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
            <div style={{ fontSize: c ? 11 : 13, fontWeight: 700, lineHeight: 1.15 , ...(rv && !rv.boom ? { fontSize: c ? (card.rarity === "base" ? 11 : 12) : (card.rarity === "base" ? 13 : 15), fontWeight: 800, fontStyle: card.rarity === "silver" || card.rarity === "gold" ? "italic" : "normal", textTransform: "none" } : {})}}>{player.name}</div>
            <PosBadge pos={player.pos} compact />
          </div>
          <div style={{ fontSize: c ? 8 : 10, marginTop: 2, opacity: 0.8 }}>{team.name}</div>
          <div style={{ fontSize: c ? 7 : 9, marginTop: 3, fontWeight: 800, opacity: 0.95, lineHeight: 1.2 }}>Pull {formatPct(exactChance(card))} · {card.rarity === "black" ? serialText(card) : RB[card.rarity].short} {formatPct(rarityPct(card))}</div>
        </div>
        {isChaseCard(card) ? <div style={{ flexShrink: 0, margin: c ? "0 6px 2px" : "2px 8px 5px", padding: c ? "1px 3px" : "3px 6px", borderRadius: 6, background: RAINBOW, backgroundSize: "200% 100%", animation: "glRainbow " + sp("2.2s", "6s") + " linear infinite", border: "1px solid rgba(255,215,106,0.95)", color: "#1a0a2a", textAlign: "center", fontWeight: 900, fontSize: c ? 6.5 : 9, letterSpacing: c ? 0.3 : 0.8, lineHeight: 1.1, whiteSpace: "nowrap", textShadow: "0 0 4px rgba(255,255,255,0.8)" }}>★ CHASE 1/1 ★</div> : null}
        {card.rarity === "phenom" ? <div style={{ flexShrink: 0, margin: c ? "0 6px 2px" : "2px 8px 5px", padding: c ? "1px 3px" : "3px 6px", borderRadius: 6, background: "linear-gradient(90deg, #ff3b1f, #ffd24a, #ff3b6e, #7c2bff, #ff3b1f)", backgroundSize: "200% 100%", animation: "glRainbow " + sp("1.8s", "5s") + " linear infinite", border: "1px solid rgba(255,240,180,0.9)", color: "#2b0a00", textAlign: "center", fontWeight: 900, fontSize: c ? 6.5 : 9, letterSpacing: c ? 0.3 : 0.8, lineHeight: 1.1, whiteSpace: "nowrap" }}>✦ ROOKIE PHENOM ✦</div> : null}
        {card.rarity === "potw" ? <div style={{ flexShrink: 0, margin: c ? "0 6px 2px" : "2px 8px 5px", padding: c ? "1px 3px" : "3px 6px", borderRadius: 6, background: "linear-gradient(90deg, #0b6b3a, #1fd37a, #0b6b3a)", border: "1px solid rgba(255,255,255,0.7)", color: "#ffffff", textAlign: "center", fontWeight: 900, fontSize: c ? 6.5 : 9, letterSpacing: c ? 0.4 : 1, lineHeight: 1.1, whiteSpace: "nowrap" }}>★ PLAYER OF THE WEEK ★</div> : null}
        {card.rarity === "auto" || card.rarity === "super" ? <div style={{ flexShrink: 0, margin: c ? "0 6px 2px" : "2px 8px 5px", padding: c ? "0 3px" : "1px 6px", borderRadius: 6, background: "rgba(255,255,255,0.82)", border: "1px solid rgba(0,0,0,0.18)" , ...(rv && !rv.boom ? { background: "linear-gradient(115deg,#ffffff 0 75%,#e3eef8 100%)", border: "1px solid #c9dff1", borderRadius: "3px 10px 3px 10px", boxShadow: "inset 0 -3px 0 #a7c8e5", margin: c ? "0 6px 2px" : "2px 8px 6px" } : {})}}><Signature name={player.name} ink={rv && !rv.boom ? "#0756a8" : "#0b1f4a"} compact={c} blueInk={!!rv && !rv.boom} /></div> : null}
        {vk === "patch" ? <div className={"glv-patch-sign" + (c ? " glv-c" : "")} style={{ flexShrink: 0, margin: c ? "0 6px 2px" : "2px 8px 5px", padding: c ? "0 3px 1px" : "3px 6px 7px", borderRadius: 6, background: "rgba(255,255,255,.95)", border: "1px solid #e8c979" }}><Signature name={player.name} ink="#0b1f4a" compact={c} /></div> : null}
        {vk === "rauto" ? <div className={"glv-rookie-sign" + (c ? " glv-c" : "")}><div className="glv-rc-small">RC</div><div style={{ flex: 1, minWidth: 0 }}><Signature name={player.name} ink="#0b1f4a" compact={c} /></div><div className="glv-rookie-year">2026<br />ROOKIE</div></div> : null}
        {vk === "black" ? <div className={"glv-serial" + (c ? " glv-c" : "")}>{c ? null : <span>LIMITED EDITION</span>}<b>{serialText(card).replace("/", " / ")}</b></div> : null}
        {vk === "downtown" ? <div className={"glv-downtown-line" + (c ? " glv-c" : "")}>{c ? cityOf(team).toUpperCase() : <>DOWNTOWN <span>◆</span> {cityOf(team).toUpperCase()}</>}</div> : null}
        <div style={{ ...row, fontSize: c ? 7 : 9, letterSpacing: c ? 0.2 : 0.4, padding: c ? "3px 6px 5px" : "4px 8px 6px", fontWeight: 700, position: "relative", zIndex: 2 , ...(rv ? (rv.boom ? { background: isBust(card) ? "#56504a" : "repeating-linear-gradient(135deg,#4c160e 0 8px,#65200f 8px 16px)", color: isBust(card) ? "#fff" : rv.border, margin: c ? "0 5px 3px" : "0 7px 5px", padding: c ? "2px 4px" : "3px 6px", borderRadius: 4, borderTop: 0 } : { color: rv.ink, margin: c ? "0 5px" : "0 8px", padding: c ? "3px 2px 4px" : "5px 2px 6px", borderTop: "1px solid " + (card.rarity === "base" ? "#dcc4a8" : rv.border) }) : {})}}>
          <span style={{ whiteSpace: "nowrap", flexShrink: 0, ...(c && vk && r.name.length > 9 ? { fontSize: 6 } : {}) }}>{c && r.name.length > 9 ? r.short : r.name}</span><span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, marginLeft: 4, ...(c && vk ? { fontSize: 6 } : {}) }}>{isChaseCard(card) ? "CHASE 1 of 1" : card.rarity === "super" ? "1 of 1" : c ? PB[originPack(card)].name.replace(" Pack", "") : PB[originPack(card)].name}</span>
        </div>
        {foil && !rv ? <div style={{ ...ABS, ...foil, inset: 0, borderRadius: 7, zIndex: 3, animation: fa[0] + " " + sp(fa[1], fa[2]) + " infinite" }} /> : null}
      </div>
    </div>
  );
}

function CardStats(p: { card: Card; compact?: boolean }): ReactNode {
  const theme = useGrokTheme();
  const c = p.compact === true, card = p.card, player = playerOf(card.playerId), r = skin(card);
  const { wrap, inner } = chrome(card, c, theme.font.family);
  return (
    <div className={(card.rarity === "patch" ? "glj-stats" : "") + (c ? " gl-stats-compact" : " gl-stats-full")} data-gl-card-stats="1" style={wrap}>
      <div style={{ ...inner, padding: c ? "5px 6px 6px" : "7px 8px 8px", color: card.rarity === "techno" ? "#ffffff" : card.rarity === "patch" ? jerseyColors(player.team).ink : r.ink }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: c ? 8 : 9, fontWeight: theme.weight.semibold, letterSpacing: 0.4, textTransform: "uppercase", opacity: 0.85 }}><span>{c ? "GRIDIRON" : SET}</span><span>{YEAR}</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: c ? 6 : 8, marginTop: c ? 4 : 6 }}>
          <div style={{ minWidth: c ? 32 : 40, height: c ? 32 : 40, borderRadius: 8, background: "rgba(0,0,0,0.78)", border: "1px solid rgba(255,220,80,0.85)", color: "#ffe27a", fontWeight: 800, fontSize: c ? 14 : 18, display: "flex", alignItems: "center", justifyContent: "center" }}>{overallOf(player, card.rarity)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: c ? 11 : 13, fontWeight: 800, lineHeight: 1.15 }}>{player.name}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, flexWrap: "wrap" }}><PosBadge pos={player.pos} compact={c} /><span style={{ fontSize: c ? 9 : 11, fontWeight: 800 }}>#{player.num}</span></div>
          </div>
          <TeamBadge team={player.team} size={c ? 20 : 38} />
        </div>
        <div style={{ fontSize: c ? 8 : 10, marginTop: c ? 4 : 6, opacity: 0.85, lineHeight: 1.35 }}>
          <div>{c ? player.team.abbr : player.team.name}</div>
          {player.draft ? <div data-gl-draft="1" style={{ fontWeight: 800, lineHeight: 1.25, fontSize: c ? 7 : 10, marginTop: c ? 1 : 2, overflowWrap: "anywhere" }}>{player.draft}</div> : null}
          <div>{c ? <>{RB[card.rarity].short} · {PB[originPack(card)].name.replace(" Pack", "")}</> : <><span style={badgeStyle(card.rarity, c)}>{RB[card.rarity].short}</span> {r.name} · {PB[originPack(card)].name} · {overallOf(player, card.rarity)} OVR</>}</div>
          <div>{c ? <>Value {money(sellVal(card))}<MarketTag card={card} /></> : <>Value {money(sellVal(card))}<MarketTag card={card} /> · Pull chance {chanceText(card)}</>}</div>
        </div>
        <div style={{ marginTop: c ? 6 : 8, fontSize: c ? 8 : 9, fontWeight: 800, letterSpacing: 0.7, textTransform: "uppercase" }}>Game ratings</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: c ? 3 : 5, marginTop: 4 }}>
          {gameAttrs(player, card.rarity).map((a) => (
            <div key={a.label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ width: c ? 78 : 96, fontSize: c ? 8 : 10, fontWeight: 700, lineHeight: 1.15 }}>{a.label}</div>
              <div style={{ flex: 1, height: c ? 6 : 8, borderRadius: 99, background: "rgba(0,0,0,0.14)", overflow: "hidden" }}><div style={{ width: a.value + "%", height: "100%", borderRadius: 99, background: card.rarity === "techno" ? "#19f4ff" : card.rarity === "patch" ? jerseyColors(player.team).ink : r.ink }} /></div>
              <div style={{ width: 20, fontSize: c ? 9 : 11, fontWeight: 800, textAlign: "right" }}>{a.value}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: c ? 4 : 6, fontSize: c ? 7 : 8, lineHeight: 1.3, opacity: 0.75, fontWeight: 600 }}>{c ? "Simulated game ratings" : "Simulated video-game ratings, not official or career stats."}</div>
      </div>
    </div>
  );
}

function CardBack(p: { packId: PackId; season?: SeasonId }): ReactNode {
  const sk = p.packId === "season" ? SEASON_THEME[p.season ?? seasonOf()].skin : PCOL[p.packId];
  const theme = useGrokTheme();
  return (
    <div style={{ width: "100%", height: "100%", boxSizing: "border-box", borderRadius: 10, padding: 7, background: "linear-gradient(160deg, " + sk.b + " 0%, " + sk.a + " 55%, " + sk.b + " 100%)", boxShadow: "0 2px 8px rgba(0,0,0,0.25)", display: "flex" }}>
      <div style={{ flex: 1, borderRadius: 7, border: "2px solid " + sk.edge, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: sk.ink, fontFamily: theme.font.family, textAlign: "center", padding: 8, background: "repeating-linear-gradient(135deg, rgba(195,202,214,0.08) 0 6px, transparent 6px 12px)" }}>
        <div style={{ fontSize: 9, letterSpacing: 1.4, fontWeight: 700, color: sk.edge }}>{YEAR}</div>
        <div style={{ width: 36, height: 22, borderRadius: "18px 18px 8px 8px", border: "2px solid " + sk.edge, position: "relative" }}><div style={{ position: "absolute", left: 6, right: 6, top: 8, height: 4, borderRadius: 2, background: sk.edge }} /></div>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6 }}>{SET}</div>
      </div>
    </div>
  );
}

function FlipCard(p: { card: RCard; onFlip?: () => void; charged?: boolean; burst?: boolean; inspect?: boolean }): ReactNode {
  const [stats, setStats] = useState(false);
  const r = p.card.rarity;
  const flipped = p.inspect === true || p.card.flipped;
  useEffect(() => { setStats(false); }, [p.card.uid, flipped]);
  let motion: string | undefined = p.inspect ? undefined : "glDeal 0.35s ease both";
  if (!p.inspect && flipped && (r === "auto" || r === "super" || r === "potw")) motion = "glPopShake " + sp(r === "super" ? "0.85s" : "0.6s", "0.4s") + " ease";
  else if (!p.inspect && p.charged) motion = "glCardCharge " + sp("0.6s", "0.9s") + " ease-in-out infinite";
  const name = playerOf(p.card.playerId).name;
  const sweep = flipped && (r === "silver" || r === "gold" || r === "potw");
  return (
    <button
      type="button"
      className="gl-btn"
      onClick={() => { if (!flipped) { p.onFlip?.(); return; } setStats((v) => !v); }}
      aria-label={!flipped ? "Flip card" : stats ? "Flip back to the front of " + name : "Show game ratings for " + name}
      style={{ width: "100%", height: 300, position: "relative", zIndex: 2, animation: motion, borderRadius: 12 }}
    >
      <div className={"gl-scene" + (p.inspect && flipped && isChaseCard(p.card) ? " gl-scene-inspect-chase" : "")} style={{ width: "100%", height: "100%", borderRadius: 12, animation: flipped && isChaseCard(p.card) ? "glChaseGlow " + sp("1.2s", "2.4s") + " ease-in-out infinite" : flipped && r === "super" ? "glPulseFrame " + sp("1.15s", "2.2s") + " ease-in-out infinite" : flipped && r === "phenom" ? "glPhenomGlow " + sp("1.2s", "2.4s") + " ease-in-out infinite" : undefined }}>
        <div className={"gl-flip" + (flipped && stats ? " gl-stats" : flipped ? " gl-on" : "") + (r === "super" ? " gl-super" : "") + (p.inspect && flipped && isChaseCard(p.card) ? " gl-flip-flat-chase" : "")} style={{ width: "100%", height: "100%" }}>
          <div className="gl-face">{flipped ? <CardStats card={p.card} /> : <CardBack packId={originPack(p.card)} season={playerOf(p.card.playerId).season} />}</div>
          <div className="gl-face gl-front">
            <CardFace card={p.card} />
            {sweep ? <div style={{ ...ABS, inset: 0, borderRadius: 10, zIndex: 4, background: "linear-gradient(115deg, transparent 32%, " + (r === "gold" ? "rgba(255,255,230,0.85)" : r === "potw" ? "rgba(200,255,225,0.9)" : "rgba(255,255,255,0.85)") + " 50%, transparent 68%)", backgroundSize: "180% 100%", animation: (r === "gold" ? "glCoinShine " + sp("1.1s", "0.7s") + " ease-out 2" : "glHoloSweep " + sp("0.85s", "1.4s") + " linear 3") }} /> : null}
          </div>
        </div>
      </div>
      {p.burst && flipped ? (
        <div style={{ ...FX_CLIP, borderRadius: 12 }}>
          {r === "base" ? <>{ring("r", 110, "3px solid rgba(255,255,255,0.85)", "glRipple", sp("0.8s", "0.45s"))}<Burst kind="puff" seed={p.card.uid} count={8} /></> : <Burst kind="spark" seed={p.card.uid} count={r === "super" ? 16 : r === "auto" || r === "potw" ? 14 : r === "gold" ? 12 : 10} colors={r === "silver" ? SILVER : r === "gold" ? GOLDP : r === "potw" ? POTWP : undefined} />}
          {sourceOf(p.card) === "boom" && (r === "auto" || r === "super") ? <>{ring("bm", 170, "6px solid rgba(255,90,30,0.95)", "glBurstRing", sp("1s", "0.55s"))}<Burst kind="spark" seed={p.card.uid + "b"} count={28} colors={BOOMP} /></> : null}
        </div>
      ) : null}
    </button>
  );
}

// ---- packs ----
// Pack emblems: one inline SVG per pack, tinted to the pack's colors.
function PackEmblem(p: { id: PackId | "free" }): ReactNode {
  const g = "pe-" + p.id;
  const grad = (c1: string, c2: string): ReactNode => <defs><linearGradient id={g} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c1} /><stop offset="100%" stopColor={c2} /></linearGradient></defs>;
  const fill = "url(#" + g + ")";
  const star = "12,2.5 14.9,8.7 21.7,9.5 16.6,14.1 18,20.9 12,17.5 6,20.9 7.4,14.1 2.3,9.5 9.1,8.7";
  let body: ReactNode;
  if (p.id === "standard") body = <>{grad("#f4f7fa", "#8d98a4")}<path d="M12 2 L21 5.2 V12 C21 17.2 17 20.8 12 22.6 C7 20.8 3 17.2 3 12 V5.2 Z" fill={fill} stroke="#d3dae1" strokeWidth="1.2" /><path d="M12 5.5 V19 M6.5 11.5 H17.5" stroke="#5f6a76" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" /></>;
  else if (p.id === "rookie") body = <>{grad("#ffffff", "#7fb0ff")}<polygon points="12,1.5 14.2,6.4 19.6,7 15.6,10.6 16.7,15.9 12,13.2 7.3,15.9 8.4,10.6 4.4,7 9.8,6.4" fill={fill} stroke="#cfe2ff" strokeWidth="0.9" strokeLinejoin="round" /><path d="M12 15.5 L9.4 22.5 L12 20.4 L14.6 22.5 Z" fill="#9cc4ff" opacity="0.9" /><path d="M7.2 17 L6.2 21 M16.8 17 L17.8 21" stroke="#cfe2ff" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" /></>;
  else if (p.id === "stars") body = <>{grad("#fff0f3", "#ff5c7c")}<polygon points={star} fill={fill} stroke="#ffd0d8" strokeWidth="1" strokeLinejoin="round" /></>;
  else if (p.id === "legends") body = <>{grad("#fff3c0", "#f0b930")}<path d="M3 8 L7.5 12.5 L12 4.5 L16.5 12.5 L21 8 L19 19 H5 Z" fill={fill} stroke="#4a3408" strokeWidth="1.3" strokeLinejoin="round" /><rect x="5" y="19.5" width="14" height="2.4" rx="1" fill="#4a3408" /><circle cx="12" cy="4.2" r="1.4" fill="#fff3c0" stroke="#4a3408" strokeWidth="0.8" /></>;
  else if (p.id === "boom") body = <>{grad("#6e6e7c", "#0a0a0e")}<path d="M17.3 6.4 C18.4 4.9 19.4 4.6 20.6 5" fill="none" stroke="#ffd9a8" strokeWidth="1.5" strokeLinecap="round" /><polygon points="21.2,0.9 22.1,3.2 24,3.4 22.5,4.8 23,6.9 21.2,5.8 19.4,6.9 19.9,4.8 18.4,3.4 20.3,3.2" fill="#ffb000" stroke="#ff3b1f" strokeWidth="0.6" strokeLinejoin="round" /><circle cx="10.5" cy="14.2" r="8" fill={fill} stroke="#ff6a55" strokeWidth="1.3" /><rect x="13.9" y="6.4" width="4" height="3.2" rx="0.8" transform="rotate(45 15.9 8)" fill="#3a3a44" stroke="#ff6a55" strokeWidth="0.9" /><path d="M6.2 12.4 C6.7 10.8 8 9.8 9.5 9.6" fill="none" stroke="#ffffff" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" /></>;
  else if (p.id === "free") body = <>{grad("#ffe27a", "#1fd37a")}<rect x="5" y="9" width="14" height="12" rx="2" fill={fill} stroke="#fff6c8" strokeWidth="1.1" /><path d="M5 12 H19" stroke="#fff6c8" strokeWidth="1.2" /><path d="M12 9 V21" stroke="#0a4a2c" strokeWidth="1.3" /><path d="M8 9 C8 5.8 16 5.8 16 9" fill="none" stroke="#fff6c8" strokeWidth="1.3" strokeLinecap="round" /></>;
  else if (p.id === "season") {
    const sid = seasonOf();
    if (sid === "superbowl") body = <>{grad("#fff3c0", "#c9a227")}<path d="M7 4.2 H17 V9.2 C17 12.4 14.8 15 12 15.8 C9.2 15 7 12.4 7 9.2 Z" fill={fill} stroke="#fff3c0" strokeWidth="1" /><path d="M6.2 4.2 H17.8 M12 15.8 V18.6 M8 21 H16 V18.6 H8 Z" fill="#c9a227" stroke="#fff3c0" strokeWidth="1" strokeLinejoin="round" /><circle cx="12" cy="8.5" r="2" fill="#fff8dc" /></>;
    else if (sid === "rookies") body = <>{grad("#c8ffd9", "#1aa35a")}<polygon points="12,2 14.2,8 20.5,8.2 15.6,12 17.4,18 12,14.6 6.6,18 8.4,12 3.5,8.2 9.8,8" fill={fill} stroke="#c8ffd9" strokeWidth="0.9" /><circle cx="12" cy="21" r="1.6" fill="#c8ffd9" /></>;
    else if (sid === "halloween") body = <>{grad("#ffb04a", "#ef7a16")}<ellipse cx="12" cy="14" rx="8.2" ry="7.2" fill={fill} stroke="#ffc07a" strokeWidth="1" /><path d="M12 7 C12 7 14 3.2 16.2 4.6 C14.4 6 12 7 12 7 Z" fill="#3a8a2a" stroke="#c8ffd9" strokeWidth="0.6" /><path d="M8.4 13.2 L10.2 15.2 L8.2 15.6 M15.6 13.2 L13.8 15.2 L15.8 15.6 M9.2 18 Q12 20 14.8 18" fill="none" stroke="#2a0a12" strokeWidth="1.1" strokeLinecap="round" /></>;
    else if (sid === "thanksgiving") body = <>{grad("#ffd7a0", "#c45c12")}<ellipse cx="12" cy="14.5" rx="5.2" ry="4.4" fill={fill} stroke="#ffd7a0" strokeWidth="0.9" /><path d="M12 10.2 C10 6.5 7 5.5 5.5 7.2 C8.2 8 10.2 10.5 12 10.2 M12 10.2 C14 6.5 17 5.5 18.5 7.2 C15.8 8 13.8 10.5 12 10.2" fill="#e07020" stroke="#ffd7a0" strokeWidth="0.7" /><circle cx="12" cy="13.6" r="1.5" fill="#2a1408" /><path d="M12 18.8 V21.4 M10.2 21.4 H13.8" stroke="#ffd7a0" strokeWidth="1.1" strokeLinecap="round" /></>;
    else body = <>{grad("#ffe08a", "#1f8a4a")}<path d="M12 3 L13.6 9 H18.5 L14.6 12.4 L16.2 18.2 L12 14.8 L7.8 18.2 L9.4 12.4 L5.5 9 H10.4 Z" fill="#c81c2c" stroke="#ffe08a" strokeWidth="0.7" /><path d="M12 8 V22 M8.5 21.4 H15.5" stroke="#1f8a4a" strokeWidth="1.6" strokeLinecap="round" /><path d="M12 10 L7.2 16.5 M12 10 L16.8 16.5 M12 12 L8.6 18.5 M12 12 L15.4 18.5" stroke="#c8ffd0" strokeWidth="1.3" strokeLinecap="round" /></>;
  }
  else if (p.id === "rb1") body = <>{grad("#e2c8ff", "#8a3dff")}<path d="M12 3.2 L20 7.2 V13.6 C20 17.6 16.4 20.6 12 21.6 C7.6 20.6 4 17.6 4 13.6 V7.2 Z" fill={fill} stroke="#e2c8ff" strokeWidth="1" /><path d="M12 8.2 L13.5 11.4 H17 L14.4 13.4 L15.4 16.6 L12 14.8 L8.6 16.6 L9.6 13.4 L7 11.4 H10.5 Z" fill="#fff6c8" /></>;
  else if (p.id === "rb2") body = <>{grad("#ffd0a8", "#c41a3a")}<path d="M6 19 L8 8 L12 10.5 L16 8 L18 19 Z" fill={fill} stroke="#ffd0a8" strokeWidth="1" strokeLinejoin="round" /><path d="M9.2 8.2 C9.2 5.8 14.8 5.8 14.8 8.2" fill="none" stroke="#ffe9a8" strokeWidth="1.3" /><circle cx="12" cy="5.2" r="1.5" fill="#ffe9a8" /></>;
  else if (p.id === "rb3") body = <>{grad("#ffe9a8", "#d4b14a")}<polygon points="12,2.2 14.8,8.4 21.4,9 16.5,13.4 17.9,20 12,16.8 6.1,20 7.5,13.4 2.6,9 9.2,8.4" fill={fill} stroke="#fff6c8" strokeWidth="0.9" /><circle cx="12" cy="12" r="2.4" fill="#0a0a14" stroke="#fff6c8" strokeWidth="0.7" /></>;
  else body = <>{grad("#f2fff8", "#4fe39a")}<path d="M7 3 H17 V9 C17 12.3 14.8 14.5 12 14.5 C9.2 14.5 7 12.3 7 9 Z" fill={fill} stroke="#d6ffe9" strokeWidth="1" strokeLinejoin="round" /><path d="M7 5 H3.8 V7 C3.8 9 5.2 10.3 7.3 10.6 M17 5 H20.2 V7 C20.2 9 18.8 10.3 16.7 10.6" fill="none" stroke="#d6ffe9" strokeWidth="1.3" strokeLinecap="round" /><path d="M12 14.5 V18" stroke="#d6ffe9" strokeWidth="1.8" /><path d="M8 21.5 H16 V18.3 H8 Z" fill={fill} stroke="#d6ffe9" strokeWidth="1" strokeLinejoin="round" /></>;
  return <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" style={{ filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.4))" }}>{body}</svg>;
}
function PackThumb(p: { pack: Pack; locked?: boolean }): ReactNode {
  return (
    <div style={{ position: "relative", width: 70, height: 100, margin: "0 auto", flexShrink: 0 }}>
      <div style={{ width: 70, height: 100, borderRadius: 8, background: p.pack.bg, border: "2px solid " + p.pack.trim, boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#fff", boxShadow: "0 4px 10px rgba(0,0,0,0.35)", opacity: p.locked ? 0.42 : 1, filter: p.locked ? "grayscale(0.45) brightness(0.72)" : undefined }}>
        <div style={{ fontSize: 8, letterSpacing: 1, fontWeight: 700, opacity: 0.85 }}>{YEAR}</div>
        <div style={{ margin: "4px 0 3px", height: 34, display: "flex", alignItems: "center" }}><PackEmblem id={p.pack.id} /></div>
        <div style={{ fontSize: 11, fontWeight: 800, color: "#ffe27a" }}>{p.pack.hint}</div>
      </div>
      {p.locked ? <div aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", fontSize: 44, lineHeight: 1, filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.85))" }}>🔒</div> : null}
    </div>
  );
}

function PackArt(p: { tearing: boolean; packId: PackId; charged: boolean; disabled: boolean; short: boolean; onOpen: () => void }): ReactNode {
  const theme = useGrokTheme();
  const pack = PB[p.packId];
  const canOpen = !p.tearing && !p.disabled && !p.short;
  const half = (left: boolean): CSSProperties => ({
    position: "absolute", inset: 0, background: pack.bg, boxSizing: "border-box", padding: "22px 14px 16px", textAlign: "center",
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    clipPath: left ? "polygon(0 0, 54% 0, 46% 100%, 0 100%)" : "polygon(54% 0, 100% 0, 100% 100%, 46% 100%)",
    animation: p.tearing ? (left ? "glTearL" : "glTearR") + " 0.7s ease forwards" : undefined,
  });
  // Both halves carry the full face so the text reads whole and still tears.
  const face = (
    <>
      <div style={{ fontSize: 10, letterSpacing: 1.4, fontWeight: 700, color: pack.trim, width: "100%" }}>{YEAR} SET</div>
      <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.1, margin: "8px 0 6px", width: "100%" }}>{SET.split(" ").map((w) => <div key={w}>{w}</div>)}</div>
      <div style={{ width: 54, height: 32, flexShrink: 0, borderRadius: "22px 22px 12px 12px", border: "2px solid " + pack.trim, position: "relative", margin: "6px 0 10px" }}><div style={{ position: "absolute", left: 10, right: 10, top: 12, height: 5, borderRadius: 2, background: pack.trim }} /></div>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: pack.trim, width: "100%", lineHeight: 1.25 }}>{pack.name.split(" ").map((w) => <div key={w}>{w}</div>)}</div>
      <div style={{ fontSize: 10, marginTop: 6, opacity: 0.85, width: "100%" }}>1 card · {pack.hint}</div>
      {!p.tearing ? <div style={{ ...ABS, left: "14%", right: "14%", top: 10, height: 8, background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)", backgroundSize: "200% 100%", animation: "glShimmer 2.8s ease-in-out infinite" }} /> : null}
    </>
  );
  const shell = (
    <div className="gl-shell" style={{ width: "min(220px, 86vw)", height: 280, borderRadius: 14, position: "relative", overflow: "hidden", background: pack.bg, boxShadow: "0 10px 28px rgba(0,0,0,0.28)", border: "2px solid " + pack.trim, boxSizing: "border-box", fontFamily: theme.font.family, color: "#f6f3ea", animation: p.tearing ? undefined : p.charged ? "glPackCharge 0.7s ease-in-out infinite" : "glIdleWobble " + sp("2.6s", "5s") + " ease-in-out infinite" }}>
      <div style={half(true)}>{face}</div>
      <div style={half(false)}>{face}</div>
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 0 12px" }}>
      {canOpen ? <button type="button" className="gl-btn gl-pack-btn" onClick={() => { p.onOpen(); }} aria-label={"Open " + pack.name}>{shell}</button> : shell}
      {!p.tearing ? <div style={{ marginTop: 10, fontSize: theme.font.label.fontSize, fontWeight: theme.weight.semibold, letterSpacing: 0.6, textTransform: "uppercase", color: theme.text.secondary, fontFamily: theme.font.family }}>{p.disabled ? "Opening…" : p.short ? "Not enough funds" : "Tap to open · " + money(pack.price)}</div> : null}
    </div>
  );
}

function ChaseRow(p: { packId: PackId; supers: string[]; season?: SeasonId }): ReactNode {
  if (p.packId === "free") return null;
  const baseList = p.packId === "season" ? SEASON_CHASE[p.season ?? seasonOf()] : isRebirthPack(p.packId) ? RB_CHASE : p.packId === "boom" ? [] : chaseOf(p.packId);
  const list = baseList.filter((pl) => !POTW_CHASE_IDS.has(pl.id));
  if (list.length === 0) return null;
  const title = p.packId === "season" ? "Season Pack · " + SEASON_THEME[p.season ?? seasonOf()].name : isRebirthPack(p.packId) ? "Dynasty Pack" : packOf(p.packId).name;
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, textAlign: "center" }}>★ Chase 1/1s · {title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(" + Math.min(list.length, 3) + ", minmax(0, 124px))", gap: 10, justifyContent: "center" }}>
        {list.map((pl) => {
          const gone = p.supers.includes(pl.id);
          const locked = isRebirthPack(p.packId) && !POTW_CHASE_IDS.has(pl.id) && !isRebirthChaseUnlocked(pl.id);
          const home: PackId = isRebirthPack(p.packId) ? "rb1" : p.packId;
          const card: Card = { uid: "chase-" + pl.id, playerId: pl.id, rarity: "super", packId: home, seq: 0, ...(isRebirthPack(p.packId) ? { dyn: Math.min(10, dynastyTier()) } : {}) };
          return (
            <div key={pl.id} style={{ opacity: gone || locked ? 0.55 : 1, filter: gone || locked ? "grayscale(0.7)" : undefined }}>
              <div style={{ height: 196, borderRadius: 12, boxShadow: gone || locked ? "none" : "0 0 0 1px #ffd76a, 0 0 5px rgba(255,215,106,0.3)", animation: gone || locked ? undefined : "glChaseGlow " + sp("1.8s", "3.6s") + " ease-in-out infinite" }}><CardFace card={card} compact /></div>
              <div style={{ marginTop: 6, textAlign: "center", fontSize: 10, lineHeight: 1.35 }}>
                <div style={{ fontWeight: 800 }}><span style={{ color: "#ffd76a" }}>★</span> 1 of 1 · {gone ? "Pulled" : locked ? "Rebirth " + rebirthChaseUnlockAt(pl.id) + " to unlock" : "Available"}</div>
                <div style={{ opacity: 0.85 }}>{locked ? "Exclusive Rebirth chase" : money(sellVal(card)) + (cardMarketTag(card) ? " " + cardMarketTag(card) : "") + " · " + formatPct(pullChance(card))}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MiniCard(p: { upgrade?: ReactNode; card: Card; count?: number; onRemove?: (c: Card) => void; onInspect: (c: Card) => void; onQuickSell?: (c: Card) => void; quickConfirm?: boolean; onQuickCancel?: () => void }): ReactNode {
  const name = playerOf(p.card.playerId).name;
  return (
    <div style={{ position: "relative" }}>
      <button type="button" className="gl-btn" onClick={() => p.onInspect(p.card)} aria-label={"Enlarge " + name + " and flip for game ratings"} style={{ width: "100%", display: "block" }}>
        <div style={{ height: 196, borderRadius: 12, animation: isChaseCard(p.card) ? "glChaseGlow " + sp("1.8s", "3.6s") + " ease-in-out infinite" : p.card.rarity === "phenom" ? "glPhenomGlow " + sp("1.6s", "3.2s") + " ease-in-out infinite" : undefined }}><CardFace card={p.card} compact /></div>
      </button>
      {p.count !== undefined && p.count > 1 ? <div style={{ position: "absolute", top: -6, right: -4, minWidth: 22, height: 22, padding: "0 5px", borderRadius: 11, background: "#041E42", color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.3)" }}>×{p.count}</div> : null}
      <div style={{ fontSize: 10, textAlign: "center", marginTop: 4, lineHeight: 1.3, opacity: 0.85 }}>{name}<div style={{ fontSize: 9, marginTop: 2, opacity: 0.75 }}>Value {money(sellVal(p.card))}<MarketTag card={p.card} /> · Tap to enlarge</div><div style={{ fontSize: 9, marginTop: 2, fontWeight: 700, opacity: 0.9 }}>{chanceText(p.card)}</div></div>
      {p.upgrade}
      {p.onRemove ? <button type="button" className="gl-sell" onClick={() => p.onRemove?.(p.card)}>Remove</button> : null}
      {p.onQuickSell ? <button type="button" className="gl-sell" aria-label={(p.quickConfirm ? "Confirm sell " : "Sell ") + name + " for " + money(sellVal(p.card))} onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.onQuickSell?.(p.card); }}>{(p.quickConfirm ? "Confirm sell · " : "Sell ") + money(sellVal(p.card))}<MarketTag card={p.card} /></button> : null}
      {p.onQuickSell && p.quickConfirm ? <button type="button" className="gl-sell" onClick={(e: { stopPropagation: () => void }) => { e.stopPropagation(); p.onQuickCancel?.(); }}>Cancel</button> : null}
    </div>
  );
}

function InspectModal(p: { upgradeNote?: string; card: Card; onClose: () => void; onSell: (c: Card) => void; upgradeLabel?: string; onUpgrade?: (c: Card) => void; canUpgrade?: boolean; onNavigate?: (dir: -1 | 1) => void }): ReactNode {
  const [askUid, setAskUid] = useState<string | null>(null);
  const ask = askUid === p.card.uid;
  const setAsk = (v: boolean): void => setAskUid(v ? p.card.uid : null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const navigateRef = useRef(p.onNavigate);
  navigateRef.current = p.onNavigate;
  const navigable = !!p.onNavigate;
  const theme = useGrokTheme();
  const onClose = p.onClose;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const html = document.documentElement, body = document.body;
    const prevHtml = html.style.overflow, prevBody = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, [onClose]);
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !navigable) return;
    let start: { x: number; y: number; id: number } | null = null;
    let suppressClickUntil = 0;
    el.style.touchAction = "pan-y pinch-zoom";
    const onStart = (e: TouchEvent): void => {
      suppressClickUntil = 0;
      const target = e.target as Element | null;
      if (e.touches.length !== 1 || target?.closest?.('[data-gl-trend-scrub="1"]')) { start = null; return; }
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, id: t.identifier };
    };
    const onMove = (e: TouchEvent): void => {
      if (!start) return;
      if (e.touches.length !== 1) { start = null; return; }
      const t = e.touches[0];
      const dx = t.clientX - start.x, dy = t.clientY - start.y;
      if (Math.abs(dx) > 15 || Math.abs(dy) > 15) suppressClickUntil = Date.now() + 600;
      // Once the gesture is clearly vertical, leave it to scrolling for the rest of this touch.
      if (Math.abs(dy) > 15 && Math.abs(dy) > Math.abs(dx)) start = null;
    };
    const onEnd = (e: TouchEvent): void => {
      if (!start) return;
      const st = start;
      start = null;
      let end: Touch | undefined;
      for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === st.id) end = e.changedTouches[i];
      if (!end) return;
      const dx = end.clientX - st.x, dy = end.clientY - st.y;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        suppressClickUntil = Date.now() + 600;
        if (e.cancelable) e.preventDefault();
        navigateRef.current?.(dx < 0 ? 1 : -1);
      }
    };
    const onCancel = (): void => { start = null; };
    const onClick = (e: MouseEvent): void => {
      if (Date.now() < suppressClickUntil) {
        suppressClickUntil = 0;
        e.preventDefault(); e.stopPropagation();
      }
    };
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        navigateRef.current?.(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: false });
    el.addEventListener("touchcancel", onCancel, { passive: true });
    el.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onCancel);
      el.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [navigable]);

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={"Card details for " + playerOf(p.card.playerId).name} onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(4,14,24,0.82)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", overflowY: "auto", padding: "max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px))" }}>
      <div onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()} style={{ width: "min(300px, 92vw)", position: "relative", margin: "auto 0" }}>
        <FlipCard card={{ ...p.card, flipped: true }} inspect />
        <div style={{ textAlign: "center", marginTop: 10, color: "#eef7fb", fontSize: 12, fontWeight: 600, fontFamily: theme.font.family }}>Tap the card to flip between the front and game ratings</div>
        <PriceTrend card={p.card} />
        {p.upgradeNote ? <div data-gl-upgrade-note="1" style={{ textAlign: "center", marginTop: 10, color: "#eef7fb", fontSize: 12 }}>{p.upgradeNote}</div> : null}
        <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginTop: 10 }}>{p.onUpgrade && p.upgradeLabel ? <Button label={p.upgradeLabel} variant="primary" disabled={p.canUpgrade === false} onClick={() => p.onUpgrade?.(p.card)} /> : null}<Button label={(ask ? "Confirm sell · " : "Sell · ") + money(sellVal(p.card)) + (cardMarketTag(p.card) ? " " + cardMarketTag(p.card) : "")} onClick={() => { if (!ask) { setAsk(true); return; } p.onSell(p.card); }} />{ask ? <Button label="Cancel" onClick={() => setAsk(false)} /> : null}<Button label="Close" onClick={onClose} /></div>
      </div>
    </div>
  );
}

function lastFreeAt(raw: string): number {
  if (!raw) return 0;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 1e11) return n;
  if (Number.isFinite(n) && n > 1e9) return n * 1000;
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : 0;
}
function freeReadyAt(raw: string): number {
  const last = lastFreeAt(raw);
  return last === 0 ? 0 : last + freeCooldownMs();
}
// Side-channel cooldown stamp so a backup restore, collection reset, or stale tab cannot clear a claim that already started.
const FREE_AT_KEY = "gl-legends-2026-free-at";
let memFreeAt = 0;
let freeClaimArmed = false;
function readStoreFreeAt(): number {
  let t = 0;
  if (typeof window === "undefined") return t;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { t = Math.max(t, lastFreeAt(store.getItem(FREE_AT_KEY) || "")); } catch { /* blocked */ }
  }
  return t;
}
function persistFreeAt(ts: number): void {
  if (!(ts > 0)) return;
  memFreeAt = Math.max(memFreeAt, ts);
  if (ts < readStoreFreeAt()) return;
  if (typeof window === "undefined") return;
  const raw = String(ts);
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { store.setItem(FREE_AT_KEY, raw); } catch { /* blocked */ }
  }
}
function peekFreeAt(dailyRaw = ""): number {
  return Math.max(lastFreeAt(dailyRaw), memFreeAt, readStoreFreeAt());
}
function isFreeNaturallyReady(dailyRaw = "", now = Date.now()): boolean {
  const last = peekFreeAt(dailyRaw);
  return last === 0 || now >= last + freeCooldownMs();
}
function isFreeReady(dailyRaw = "", now = Date.now()): boolean {
  if (freeClaimArmed) return false;
  return isFreeNaturallyReady(dailyRaw, now) || liveBoosts.freeSkips > 0;
}
// Stamp the cooldown synchronously and arm a one-shot token that startOpen("free") must consume.
function armFreeClaim(dailyRaw = "", now = Date.now()): boolean {
  if (!isFreeReady(dailyRaw, now)) return false;
  memFreeAt = Math.max(memFreeAt, now);
  persistFreeAt(now);
  freeClaimArmed = true;
  return true;
}
function consumeFreeClaim(): boolean {
  if (!freeClaimArmed) return false;
  freeClaimArmed = false;
  return true;
}
function mergeFreeMeta(m: Meta): Meta {
  const last = peekFreeAt(m.daily);
  const cur = lastFreeAt(m.daily);
  if (last > cur) return { ...m, daily: String(last) };
  if (cur > 0) persistFreeAt(cur);
  return m;
}
function resetFreeClaimForTests(): void {
  memFreeAt = 0;
  freeClaimArmed = false;
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { store.removeItem(FREE_AT_KEY); } catch { /* blocked */ }
  }
}

// Season pack: 15 opens per local calendar day. A side-channel stamp (plus meta.seasonDay / seasonN) means a backup restore, collection reset, stale tab, or clock rollback cannot rewind today's count.
const SEASON_DAILY_LIMIT = 15;
const SEASON_DAY_KEY = "gl-legends-2026-season-day";
let memSeasonDay = "";
let memSeasonN = 0;
let memSeasonAt = 0;
let seasonClaimArmed = 0;
function parseSeasonStamp(raw: string | null): { day: string; n: number; at: number } {
  if (!raw) return { day: "", n: 0, at: 0 };
  const parts = raw.split("|");
  const day = parts[0] ?? "";
  const n = Math.max(0, Math.floor(Number(parts[1]) || 0));
  const at = Number(parts[2]) || 0;
  return { day, n, at: Number.isFinite(at) && at > 0 ? at : 0 };
}
function readStoreSeasonStamp(): { day: string; n: number; at: number } {
  let best = { day: memSeasonDay, n: memSeasonN, at: memSeasonAt };
  if (typeof window === "undefined") return best;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const st = parseSeasonStamp(store.getItem(SEASON_DAY_KEY));
      if (st.at > best.at || (st.at === best.at && st.n > best.n)) best = st;
    } catch { /* blocked */ }
  }
  return best;
}
function persistSeasonStamp(day: string, n: number, at: number): void {
  const cur = readStoreSeasonStamp();
  // Never lower the same day's count, and never rewind a later stamp (clock rollback / stale restore).
  if (cur.at > at) return;
  if (cur.day === day && cur.n > n && cur.at >= at) return;
  memSeasonDay = day;
  memSeasonN = n;
  memSeasonAt = Math.max(memSeasonAt, at);
  if (typeof window === "undefined") return;
  const raw = day + "|" + n + "|" + memSeasonAt;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { store.setItem(SEASON_DAY_KEY, raw); } catch { /* blocked */ }
  }
}
function peekSeasonUsed(metaDay = "", metaN = 0, now = Date.now()): { day: string; n: number } {
  const today = localDay(new Date(now));
  const st = readStoreSeasonStamp();
  const metaAt = 0;
  const cand = [
    { day: st.day, n: st.n, at: st.at },
    { day: memSeasonDay, n: memSeasonN, at: memSeasonAt },
    { day: metaDay, n: metaN, at: metaAt },
  ];
  let best = { day: "", n: 0, at: 0 };
  for (const c of cand) {
    if (!c.day) continue;
    if (c.at > best.at || (c.at === best.at && (c.day > best.day || (c.day === best.day && c.n > best.n)))) best = c;
  }
  // Clock rollback: if "now" is earlier than the last stamp, keep the stamped day's count.
  if (best.at > 0 && now < best.at) return { day: best.day, n: best.n };
  if (best.day === today) return { day: today, n: best.n };
  return { day: today, n: 0 };
}
function seasonUsedToday(meta: Meta, now = Date.now()): number {
  return peekSeasonUsed(meta.seasonDay, meta.seasonN, now).n + seasonClaimArmed;
}
function seasonLimitToday(boosts: Boosts = liveBoosts, now = Date.now()): number {
  const today = localDay(new Date(now));
  const bonus = boosts.seasonBonusDay === today ? boosts.seasonBonus : 0;
  return SEASON_DAILY_LIMIT + bonus + rebirthSeasonBonus();
}
function seasonLeftToday(meta: Meta, now = Date.now()): number {
  return Math.max(0, seasonLimitToday(liveBoosts, now) - seasonUsedToday(meta, now));
}
function armSeasonClaim(meta: Meta, count = 1, now = Date.now()): boolean {
  if (count <= 0 || seasonClaimArmed > 0) return false;
  if (seasonLeftToday(meta, now) < count) return false;
  const used = peekSeasonUsed(meta.seasonDay, meta.seasonN, now);
  const nextN = used.n + count;
  persistSeasonStamp(used.day, nextN, now);
  seasonClaimArmed = count;
  return true;
}
function consumeSeasonClaim(): number {
  const n = seasonClaimArmed;
  seasonClaimArmed = 0;
  return n;
}
function mergeSeasonMeta(m: Meta): Meta {
  const peek = peekSeasonUsed(m.seasonDay, m.seasonN);
  if (peek.day && (peek.day !== m.seasonDay || peek.n > (m.seasonN ?? 0))) {
    persistSeasonStamp(peek.day, peek.n, memSeasonAt || Date.now());
    return { ...m, seasonDay: peek.day, seasonN: peek.n };
  }
  if ((m.seasonN ?? 0) > 0 && m.seasonDay) persistSeasonStamp(m.seasonDay, m.seasonN, memSeasonAt || Date.now());
  return m;
}
function applySeasonOpen(meta: Meta, count: number, now = Date.now()): Meta {
  const used = peekSeasonUsed(meta.seasonDay, meta.seasonN, now);
  const next = { ...meta, seasonDay: used.day, seasonN: used.n + Math.max(0, count) };
  persistSeasonStamp(next.seasonDay, next.seasonN, now);
  return next;
}
function resetSeasonClaimForTests(): void {
  memSeasonDay = "";
  memSeasonN = 0;
  memSeasonAt = 0;
  seasonClaimArmed = 0;
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try { store.removeItem(SEASON_DAY_KEY); } catch { /* blocked */ }
  }
}
function FreeClock(p: { until: number; onReady: () => void }): ReactNode {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= p.until) p.onReady();
    }, 250);
    return () => window.clearInterval(t);
  }, [p.until, p.onReady]);
  const left = Math.max(0, p.until - now);
  const two = (n: number): string => String(n).padStart(2, "0");
  return <span style={{ fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{two(Math.floor(left / 60000))}:{two(Math.floor((left % 60000) / 1000))}</span>;
}

function SetRow(p: { def: SetDef; n: number; claimed: boolean; onClaim: () => void; hl?: boolean }): ReactNode {
  const theme = useGrokTheme();
  const d = p.def, total = d.players.length, done = p.n >= total;
  return (
    <div id={"set-" + d.id} className={p.hl ? "gl-hi" : undefined} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid " + (p.claimed ? "#d9a521" : theme.border.default), background: p.claimed ? "rgba(240,196,64,0.12)" : undefined }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>{p.claimed ? "🏅 " : ""}{d.name}</div>
        <div style={{ fontSize: 12, fontWeight: 800, whiteSpace: "nowrap" }}>{p.n}/{total}</div>
      </div>
      <div style={{ height: 8, borderRadius: 99, background: "rgba(128,128,128,0.25)", overflow: "hidden", marginTop: 6 }}><div style={{ width: Math.round((p.n / total) * 100) + "%", height: "100%", borderRadius: 99, background: p.claimed ? "#d9a521" : done ? "#1f9d55" : "#4a7bd8" }} /></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 6, fontSize: 12, flexWrap: "wrap" }}>
        <span style={{ opacity: 0.8 }}>{p.claimed ? "Completed ✓ reward claimed" : "Reward " + money(d.reward)}</span>
        {done && !p.claimed ? <Button label={"Claim " + money(d.reward)} variant="primary" onClick={p.onClaim} /> : null}
      </div>
    </div>
  );
}

// ---- tabs ----
type TabId = "store" | "shop" | "collection" | "stats" | "trade" | "achievements" | "movers" | "savecode";
const TABS: [TabId, string][] = [["store", "Store"], ["shop", "Coin Shop"], ["collection", "Collection"], ["stats", "Stats"], ["trade", "Trade"], ["achievements", "Achievements"], ["movers", "Top Movers"], ["savecode", "Save Code"]];
const TAB_KEY = "gl-legends-tab";
const FILTER_KEY = "gl-legends-filters";
interface BinderFilters { team: string; rarity: string; pack: string; query: string }
const ALL_FILTERS = (): BinderFilters => ({ team: "ALL", rarity: "ALL", pack: "ALL", query: "" });
function readFilters(): BinderFilters {
  const parse = (raw: string | null): BinderFilters | null => {
    if (!raw) return null;
    try {
      const o = JSON.parse(raw) as Record<string, unknown>;
      return { team: parseTeamFilter(o.team), rarity: parseRarityFilter(o.rarity), pack: parsePackFilter(o.pack), query: typeof o.query === "string" ? o.query : "" };
    } catch { return null; }
  };
  try { const f = parse(window.localStorage.getItem(FILTER_KEY)); if (f) return f; } catch { /* blocked */ }
  try { const f = parse(window.sessionStorage.getItem(FILTER_KEY)); if (f) return f; } catch { /* blocked */ }
  return ALL_FILTERS();
}
function writeFilters(f: BinderFilters, hideAll: boolean): void {
  const out = hideAll ? ALL_FILTERS() : f;
  const raw = JSON.stringify(out);
  try { window.localStorage.setItem(FILTER_KEY, raw); } catch { /* blocked */ }
  try { window.sessionStorage.setItem(FILTER_KEY, raw); } catch { /* blocked */ }
}
// A toast links to the tab and element it is about (an achievement card or a set row), found by element id.
interface AppToast { text: string; token: number; tab: TabId; target: string }
const isTab = (v: unknown): v is TabId => TABS.some((t) => t[0] === v);
// 2.55.00: the Chase Cards tab moved into Collection > Chase Binder. Someone whose last tab was "chase" lands there.
let openChaseBinderOnLoad = false;
function readTab(): TabId {
  let v: string | null = null;
  try { v = window.localStorage.getItem(TAB_KEY); } catch { /* blocked */ }
  if (!v) { try { v = window.sessionStorage.getItem(TAB_KEY); } catch { /* blocked */ } }
  if (v === "chase") { openChaseBinderOnLoad = true; return "collection"; }
  return isTab(v) ? v : "store";
}

// ---- page ----
const PULLED_RARITY_ORDER: RarityId[] = ["base", "silver", "holo", "gold", "mosaic", "auto", "rauto", "patch", "downtown", "techno", "black", "super", "potw", "kings", "walls", "phenom"];

function PulledRarities(p: { count: (r: RarityId) => number; chases: number }): ReactNode {
  const theme = useGrokTheme();
  const rarities = PULLED_RARITY_ORDER.map((id) => RB[id]).concat(RARITIES.filter((r) => !PULLED_RARITY_ORDER.includes(r.id)));
  const rows = rarities.map((r) => ({
    id: r.id as string,
    label: r.id === "super" ? "★ Chase 1/1" : r.name,
    value: p.count(r.id),
    swatch: r.id === "base" ? "linear-gradient(135deg, #CD7F32, #8C5A2B)" : r.id === "super" ? RAINBOW : (VARIANT[r.id]?.frame ?? r.frame),
    color: r.frame,
  }));
  const sum = rows.reduce((n, r) => n + r.value, 0);
  // The chase wheel slice includes saved historical pulls; the separate list shows currently owned chase cards.
  // Paint from the last slice backward: each cumulative sector covers the area before the next slice, leaving no gaps.
  let acc = 0;
  const slices = rows.filter((r) => r.value > 0).map((r) => {
    const start = (acc / (sum || 1)) * 360;
    acc += r.value;
    const end = Math.min(360, (acc / (sum || 1)) * 360);
    // Fit the fill to this slice's own bounds so the whole gradient is visible in the slice.
    const xs = [60], ys = [60];
    const steps = Math.max(1, Math.ceil((end - start) / 2));
    for (let i = 0; i <= steps; i++) {
      const a = (start + (end - start) * i / steps) * Math.PI / 180;
      xs.push(60 + 60 * Math.sin(a));
      ys.push(60 - 60 * Math.cos(a));
    }
    const x = Math.min(...xs), y = Math.min(...ys);
    const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
    return { id: r.id, swatch: r.swatch, end, x, y, w, h };
  });
  const sector = (end: number): string => {
    const points = ["50% 50%"];
    const steps = Math.max(1, Math.ceil(end / 4));
    for (let i = 0; i <= steps; i++) {
      const a = (end * i / steps) * Math.PI / 180;
      points.push(`${(50 + 72 * Math.sin(a)).toFixed(3)}% ${(50 - 72 * Math.cos(a)).toFixed(3)}%`);
    }
    return `polygon(${points.join(", ")})`;
  };
  const display: (typeof rows[number] | { id: string; label: string; value: number; swatch: string; color: string })[] = [];
  for (const r of rows) {
    if (r.id === "super") display.push({ id: "chase", label: "★ Chase 1/1", value: p.chases, swatch: RAINBOW, color: r.color });
    else display.push(r);
  }
  return (
    <div data-gl-pulled-rarities="1" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", margin: "8px 0 14px", minWidth: 0 }}>
      <div data-gl-pulled-wheel="1" style={{ position: "relative", overflow: "hidden", width: 120, height: 120, borderRadius: "50%", background: slices.length > 0 ? undefined : theme.border.default, flexShrink: 0 }} aria-label="Pulled rarities">
        {slices.map((slice, i) => (
          <div key={slice.id} data-gl-pulled-slice={slice.id} style={{ position: "absolute", inset: 0, background: slice.swatch, backgroundSize: `${slice.w}px ${slice.h}px`, backgroundPosition: `${slice.x}px ${slice.y}px`, backgroundRepeat: "no-repeat", clipPath: i === slices.length - 1 ? undefined : sector(slice.end) }} />
        )).reverse()}
      </div>
      <div style={{ flex: "1 1 220px", minWidth: 0, fontSize: 12, lineHeight: 1.6 }}>
        <div style={{ fontWeight: 800, marginBottom: 4 }}>Pulled rarities</div>
        {display.map((r) => (
          <div key={r.id} data-gl-pulled-rarity={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "2px 0", borderTop: `1px solid ${theme.border.default}` }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: r.swatch, flexShrink: 0 }} />
              {r.label}
            </span>
            <span style={{ fontWeight: 700 }}>{r.value}</span>
          </div>
        ))}
        <div style={{ marginTop: 4, color: theme.text.secondary }}>★ Chase 1/1s in this list are the chase cards currently in your Chase Binder. The matching wheel slice counts pulls, including earlier pulls.</div>
      </div>
    </div>
  );
}

export default function GridironLegends() {
  const theme = useGrokTheme();
  const bootRef = useRef<Save | null>(null);
  if (bootRef.current === null) bootRef.current = loadSave();
  const boot = bootRef.current;
  const [packId, setPackId] = useState<PackId>(boot.readyPack?.packId ?? "rookie");
  const [stage, setStage] = useState<Stage>("idle");
  const [reveal, setRevealState] = useState<RCard | null>(null);
  const revealRef = useRef<RCard | null>(null);
  const [multi, setMulti] = useState<Card[]>([]);
  const [collection, setCollection] = useState<Card[]>(boot.collection);
  const [balance, setBalance] = useState(boot.balance);
  const [pulls, setPulls] = useState<Record<string, number>>(boot.pulls);
  const [supers, setSupers] = useState<string[]>(boot.supers);
  const [meta, setMeta] = useState<Meta>(boot.meta);
  const achDone = useRef(new Set<string>(boot.meta.ach));
  const [toastQ, setToastQ] = useState<AppToast[]>([]);
  const toast = toastQ[0] ?? null;
  const [hi, setHi] = useState("");
  const [, setDayTick] = useState(0);
  const [tab, setTab] = useState<TabId>(readTab);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const ripRef = useRef<HTMLDivElement | null>(null);
  const scrollTopNow = (): void => { try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch { /* ignore */ } };
  const pickTab = (t: TabId, toTop = true): void => {
    setTab(t);
    try { window.localStorage.setItem(TAB_KEY, t); } catch { /* blocked */ }
    try { window.sessionStorage.setItem(TAB_KEY, t); } catch { /* blocked */ }
    if (toTop) {
      try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch { /* ignore */ }
    }
  };
  useEffect(() => {
    const c = tabsRef.current;
    if (!c) return;
    const el = Array.from(c.children).find((x) => x.getAttribute("aria-selected") === "true") as HTMLElement | undefined;
    if (el) c.scrollLeft = Math.max(0, el.offsetLeft - (c.clientWidth - el.offsetWidth) / 2);
  }, [tab]);
  useEffect(() => {
    try {
      const meta = document.querySelector("meta[name='viewport']");
      if (!meta) return;
      const c = meta.getAttribute("content") || "width=device-width, initial-scale=1";
      if (!/maximum-scale/.test(c)) meta.setAttribute("content", c + ", maximum-scale=1");
    } catch { /* ignore */ }
  }, []);
  const [rebirth, setRebirth] = useState(boot.rebirth);
  const [bestPull, setBestPull] = useState<BestPull | null>(boot.bestPull);
  const [bestCollection, setBestCollection] = useState(boot.bestCollection);
  const [boosts, setBoosts] = useState<Boosts>(boot.boosts);
  const [stats, setStats] = useState<LifeStats>(boot.stats);
  const [portfolio, setPortfolio] = useState<Portfolio>(boot.portfolio ?? {});
  const stockRefundRef = useRef<number | undefined>(boot.stockRefund);
  const [achFilter, setAchFilter] = useState<"todo" | "done">("todo");
  const [binderView, setBinderView] = useState<"mine" | "chase">(() => (openChaseBinderOnLoad ? "chase" : "mine"));
  const [moversTab, setMoversTab] = useState<"up" | "down">("up");
  const [tradeMode, setTradeMode] = useState<"dup" | "all">("dup");
  const [tradeKey, setTradeKey] = useState("");
  const [tradeCopy, setTradeCopy] = useState("");
  const [tradeSeed, setTradeSeed] = useState(0);
  const [confirmLastTrade, setConfirmLastTrade] = useState("");
  const [confirmRebirth, setConfirmRebirth] = useState(false);
  const confirmRebirthTarget = useRef(0);
  const [locked, setLocked] = useState(boot.locked);
  const [savedAt, setSavedAt] = useState<{ t: number; manual: boolean } | null>(null);
  const [backupCode, setBackupCode] = useState("");
  const [restoreText, setRestoreText] = useState("");
  const [pendingRestore, setPendingRestore] = useState<Save | null>(null);
  const codeRef = useRef<HTMLTextAreaElement | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [marketAsOf, setMarketAsOf] = useState(liveMarket.asOf);
  const [marketSettled, setMarketSettled] = useState(false);
  const [potwRevision, setPotwRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    try {
      if (typeof fetch !== "function") return;
      fetch("./potw.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d: unknown) => {
        if (alive && applyPotwData(d)) setPotwRevision(potwRevisionGlobal);
      }).catch(() => { /* offline: keep the bundled Players of the Week */ });
    } catch { /* ignore */ }
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    try {
      if (typeof fetch !== "function") return;
      fetch("./market.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d: unknown) => {
        if (alive && isMarketData(d) && setLiveMarket(d)) setMarketAsOf(liveMarket.asOf + "#" + Date.now());
      }).catch(() => { /* offline: keep the bundled market */ }).then(() => { if (alive) setMarketSettled(true); });
      fetch("./market-history.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d: unknown) => {
        if (alive && isMarketHistory(d) && setLiveHistory(d)) setMarketAsOf(liveMarket.asOf + "#h" + Date.now());
      }).catch(() => { /* offline: keep the bundled history */ });
    } catch { /* ignore */ }
    return () => { alive = false; };
  }, []);
  const [confirmSell, setConfirmSell] = useState("");
  const [quickSellAsk, setQuickSellAsk] = useState("");
  const [openedCounts, setOpenedCounts] = useState<Record<PackId, number>>(boot.openedCounts);
  const [readyPack, setReadyPack] = useState<{ packId: PackId } | null>(boot.readyPack);
  const [selectedPack, setSelectedPack] = useState<PackId | null>(boot.readyPack?.packId ?? null);
  const [oddsPack, setOddsPack] = useState<PackId | null>(null);
  const [persistOk, setPersistOk] = useState(true);
  const [persistReady, setPersistReady] = useState(false);
  const latestRef = useRef<Save>(boot);
  const persistReadyRef = useRef(false);
  const [cowboysHit, setCowboysHit] = useState(0);
  const [multiN, setMultiN] = useState(10);
  const [openQty, setOpenQty] = useState(10);
  const [confirmReset, setConfirmReset] = useState(false);
  const [teamFilter, setTeamFilter] = useState(() => readFilters().team);
  const [rarityFilter, setRarityFilter] = useState(() => readFilters().rarity);
  const [packFilter, setPackFilter] = useState(() => readFilters().pack);
  const [sortKey, setSortKey] = useState("valueHi");
  const [sortAsc, setSortAsc] = useState(false);
  const [query, setQuery] = useState(() => readFilters().query);
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(boot.soundOn); // Preserve the saved field; the game no longer uses it.
  const [fx, setFx] = useState<{ token: number; rarity: RarityId; boom?: boolean; bust?: boolean; chase?: boolean } | null>(null);
  const [teamFx, setTeamFx] = useState<{ token: number; team: Team; rarity: RarityId } | null>(null);
  const [chargeUid, setChargeUid] = useState<string | null>(null);
  const [burstUid, setBurstUid] = useState<string | null>(null);
  const [tearHot, setTearHot] = useState(false);
  const [ascensionNav, setAscensionNav] = useState(0);
  const [ascensionHi, setAscensionHi] = useState(false);
  const [inspectCard, setInspectCard] = useState<Card | null>(null);
  const [upgradeAsk, setUpgradeAsk] = useState<{ card: Card; choosePack: boolean } | null>(null);
  latestRef.current = { v: 2, collection, openedCounts, soundOn, cardSeq, readyPack, balance, pulls, supers, locked, meta, rebirth, bestPull, bestCollection, boosts, stats, portfolio, ...(stockRefundRef.current !== undefined ? { stockRefund: stockRefundRef.current } : {}) };
  setLiveBoosts(boosts);
  setLiveRebirth(rebirth);
  setLiveHeldRebirthChase(collection.filter(isRebirthChaseCard).map((c) => c.playerId));
  const busyRef = useRef(false);
  const genRef = useRef(0);

  const setReveal = (c: RCard | null): void => { revealRef.current = c; setRevealState(c); };
  const clearBusy = useCallback(() => { busyRef.current = false; setBusy(false); }, []);

  useEffect(() => {
    let asked = false;
    const on = (): void => {
      if (asked) return;
      asked = true;
      void askStorageAccess().then((granted) => {
        if (granted && persistReadyRef.current) {
          const ok = writeSave(latestRef.current);
          setPersistOk(ok);
          if (ok) setSavedAt({ t: Date.now(), manual: false });
        }
      });
    };
    const opts: AddEventListenerOptions = { capture: true, passive: true };
    const evs = ["pointerdown", "touchend", "click"];
    for (const e of evs) window.addEventListener(e, on, opts);
    return () => { for (const e of evs) window.removeEventListener(e, on, opts); };
  }, []);

  useEffect(() => {
    if (!persistReady) return;
    const ok = writeSave({ v: 2, collection, openedCounts, soundOn, cardSeq, readyPack, balance, pulls, supers, locked, meta, rebirth, bestPull, bestCollection, boosts, stats, portfolio, ...(stockRefundRef.current !== undefined ? { stockRefund: stockRefundRef.current } : {}) });
    setPersistOk(ok);
    if (ok) setSavedAt({ t: Date.now(), manual: false });
    void lastIdbWrite.then((idb) => {
      if (!idb) return;
      setPersistOk(true);
      setSavedAt((prev) => prev ?? { t: Date.now(), manual: false });
    });
  }, [persistReady, collection, openedCounts, soundOn, readyPack, balance, pulls, supers, locked, meta, rebirth, bestPull, bestCollection]);

  // 2.62.00: refund legacy holdings once, after the current market has loaded (or failed, leaving the bundled market).
  useEffect(() => {
    if (marketSettled) return;
    const t = window.setTimeout(() => setMarketSettled(true), typeof fetch === "function" ? 3000 : 0);
    return () => window.clearTimeout(t);
  }, [marketSettled]);
  useEffect(() => {
    if (!persistReady || !marketSettled) return;
    const cur = latestRef.current;
    const pf = cur.portfolio ?? {};
    if (Object.keys(pf).length === 0) return;
    const already = stockRefundRef.current !== undefined;
    const refund = already ? 0 : portfolioRefund(pf);
    const total = already ? stockRefundRef.current : refund;
    stockRefundRef.current = total;
    const nextBal = cur.balance + refund;
    const next: Save = { ...cur, balance: nextBal, portfolio: {}, stockRefund: total };
    latestRef.current = next;
    setPortfolio({});
    setBalance((b) => b + refund);
    const ok = writeSave(next);
    setPersistOk(ok);
    if (ok) setSavedAt({ t: Date.now(), manual: false });
    if (!already) setNotice("Stock Trader removed: +" + Math.round(refund).toLocaleString("en-US") + " coins refunded");
    // Persist the cleared portfolio even when the refund itself is zero.
    setDayTick((n) => n + 1);
  }, [persistReady, marketSettled, portfolio]);

  const filtersBooted = useRef(false);
  useEffect(() => {
    const pack = parsePackFilter(packFilter);
    const team = parseTeamFilter(teamFilter);
    const rarity = parseRarityFilter(rarityFilter);
    if (pack !== packFilter) setPackFilter(pack);
    if (team !== teamFilter) setTeamFilter(team);
    if (rarity !== rarityFilter) setRarityFilter(rarity);
    const q = query.trim().toLowerCase();
    const any = collection.some((c) => {
      const pl = playerOf(c.playerId);
      return (team === "ALL" || pl.team.abbr === team) && (rarity === "ALL" || c.rarity === rarity) && (pack === "ALL" || originPack(c) === pack) && (!q || pl.name.toLowerCase().includes(q));
    });
    const hideAll = collection.length > 0 && !any;
    if (!filtersBooted.current) {
      filtersBooted.current = true;
      if (hideAll) {
        setPackFilter("ALL"); setTeamFilter("ALL"); setRarityFilter("ALL"); setQuery("");
        writeFilters(ALL_FILTERS(), true);
        return;
      }
    }
    writeFilters({ team, rarity, pack, query }, hideAll);
  }, [collection, packFilter, teamFilter, rarityFilter, query]);

  useEffect(() => {
    const flush = (): void => { if (persistReadyRef.current) writeSave(latestRef.current); };
    const onVis = (): void => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    const refresh = (): void => setDayTick((n) => n + 1);
    const onStor = (e: StorageEvent): void => { if (e.key === FREE_AT_KEY || e.key === SEASON_DAY_KEY || e.key === SAVE_KEY) refresh(); };
    const onVis = (): void => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("storage", onStor);
    document.addEventListener("visibilitychange", onVis);
    const now = new Date();
    const nextMid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const mid = window.setTimeout(refresh, Math.max(250, nextMid.getTime() - now.getTime()));
    return () => {
      window.removeEventListener("storage", onStor);
      document.removeEventListener("visibilitychange", onVis);
      window.clearTimeout(mid);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  // Regular 1/1s stay used up forever once pulled. Chase 1/1s are only taken while one is in the collection: sell it and it goes back into the pot.
  const heldSupers = useMemo(() => collection.filter((c) => c.rarity === "super").map((c) => c.playerId), [collection]);
  // Chase lists and counters show "Pulled" only for ★ chase copies currently in the collection. Rebirth chase players can also drop as
  // regular 1/1s from other packs, and owning one of those regular 1/1s must not mark the Rebirth chase as pulled (2.51.00).
  const heldChaseSupers = useMemo(() => collection.filter((c) => isChaseCard(c)).map((c) => c.playerId), [collection, potwRevision]);
  // 2.56.00: the Chase Binder shows only ★ chase copies currently in the collection (isChaseCard keeps the 2.51.00 rule,
  // so an ordinary 1/1 of a Rebirth chase player is not a chase). Grouped like the old Chase Cards tab; past seasons included.
  const ownedChaseCards = useMemo(() => collection.filter((c) => isChaseCard(c)), [collection, potwRevision]);
  const ownedChaseGroups = useMemo(() => {
    type G = { key: string; title: string; label: string; detail: string; cards: Card[]; stacks: { card: Card; count: number }[] };
    const seasonIdOf = (c: Card): SeasonId | null => { for (const id of SEASON_IDS) if (SEASON_CHASE[id].some((pl) => pl.id === c.playerId)) return id; return null; };
    const groups: G[] = [];
    const add = (key: string, title: string, label: string, detail: string, cards: Card[]): void => {
      if (cards.length === 0) return;
      const map = new Map<string, { card: Card; count: number }>();
      for (const c of cards) { const k = c.playerId + "|" + c.rarity; const prev = map.get(k); if (prev) { prev.count += 1; if (c.seq > prev.card.seq) prev.card = c; } else map.set(k, { card: c, count: 1 }); }
      groups.push({ key, title, label, detail, cards, stacks: Array.from(map.values()) });
    };
    const cur = seasonOf();
    add("season", "Season Pack · " + SEASON_THEME[cur].name, "Season chase 1/1s", SEASON_THEME[cur].name + " · owned", ownedChaseCards.filter((c) => seasonIdOf(c) === cur));
    add("potw", "Players of the Week", "POTW chase 1/1s", "Owned", ownedChaseCards.filter((c) => isPotwChaseCard(c)));
    for (const h of HOME) add(h, packOf(h).name, packOf(h).name.replace(" Pack", "") + " chase 1/1s", "Owned", ownedChaseCards.filter((c) => HOME_CHASE_IDS.has(c.playerId) && playerOf(c.playerId).packId === h));
    add("legacy", "Earlier chase 1/1s", "Earlier chase 1/1s", "Owned", ownedChaseCards.filter((c) => LEGACY_HOME_CHASE_IDS.has(c.playerId)));
    add("rb", "Rebirth Packs", "Rebirth chase 1/1s", "Owned", ownedChaseCards.filter((c) => isRebirthChaseCard(c)));
    for (const id of SEASON_IDS) if (id !== cur) add("season-" + id, "Season Pack · " + SEASON_THEME[id].name, SEASON_THEME[id].name + " chase 1/1s", "Past season · owned", ownedChaseCards.filter((c) => seasonIdOf(c) === id));
    const placed = new Set(groups.flatMap((g) => g.cards.map((c) => c.uid)));
    add("other", "Other chase 1/1s", "Other chase 1/1s", "Owned", ownedChaseCards.filter((c) => !placed.has(c.uid)));
    return groups;
  }, [ownedChaseCards]);
  const takenSuper = useMemo(() => {
    const s = new Set<string>();
    for (const id of supers) if (!CHASE_IDS.has(id)) s.add(id);
    for (const id of heldSupers) s.add(id);
    return s;
  }, [supers, heldSupers, potwRevision]);

  const triggerFx = useCallback((rarity: RarityId, uid?: string, boom = false, bust = false, chase = false) => {
    const token = Date.now();
    setFx({ token, rarity, boom, bust, chase });
    if (uid) setBurstUid(uid);
    const wait = { base: 1300, silver: 1700, kings: 1800, walls: 1800, phenom: 2800, gold: 2000, potw: 2400, auto: 2600, super: 3200, holo: 1800, mosaic: 2100, rauto: 2600, patch: 2700, downtown: 2700, techno: 2800, black: 3000 }[rarity] + (boom ? 700 : 0);
    window.setTimeout(() => {
      setFx((prev) => (prev && prev.token === token ? null : prev));
      if (uid) setBurstUid((cur) => (cur === uid ? null : cur));
    }, wait);
  }, []);
  useEffect(() => {
    const w = window as Window & { __glForceFx?: (r: RarityId, boom?: boolean, bust?: boolean, chase?: boolean) => void };
    w.__glForceFx = (r, boom, bust, chase) => triggerFx(r, undefined, boom === true, bust === true, chase === true);
    return () => { delete w.__glForceFx; };
  }, [triggerFx]);

  const teamSeen = useRef(new Set<string>());
  const triggerTeam = useCallback((card: Card) => {
    if (isBust(card) || teamSeen.current.has(card.uid)) return;
    teamSeen.current.add(card.uid);
    const team = playerOf(card.playerId).team;
    const token = Date.now();
    setTeamFx({ token, team, rarity: card.rarity });
    window.setTimeout(() => {
      setTeamFx((prev) => (prev && prev.token === token ? null : prev));
    }, Math.round(teamDur(card.rarity) * 1000) + 80);
  }, []);

  const flipNow = useCallback(() => {
    const cur = revealRef.current;
    if (!cur || cur.flipped) return;
    const card: RCard = { ...cur, flipped: true };
    revealRef.current = card;
    setRevealState(card);
    setChargeUid(null);
    setTearHot(false);
    triggerFx(card.rarity, card.uid, sourceOf(card) === "boom" && (card.rarity === "auto" || card.rarity === "super"), isBust(card), isChaseCard(card));
    triggerTeam(card);
    if (isDal(card)) setCowboysHit(1);
    clearBusy();
  }, [triggerFx, triggerTeam, clearBusy]);

  // Multi-open shows every card face up, so a Boom or Bust bust "reveals" when you tap it open: play the bust effect once per card. Team effects play once for the best card, or on first tap-to-enlarge for the others.
  const bustSeen = useRef(new Set<string>());
  useEffect(() => {
    if (!inspectCard || stage !== "multi") return;
    if (isBust(inspectCard)) {
      if (bustSeen.current.has(inspectCard.uid)) return;
      bustSeen.current.add(inspectCard.uid);
      triggerFx("base", undefined, false, true);
      return;
    }
    triggerTeam(inspectCard);
  }, [inspectCard, stage, triggerFx, triggerTeam]);

  const resetView = (): void => {
    setReveal(null); setMulti([]); setKept([]); setFx(null); setTeamFx(null); setChargeUid(null); setBurstUid(null); setTearHot(false); setCowboysHit(0); setNotice(""); setConfirmSell(""); teamSeen.current = new Set();
  };

  const startOpen = (want?: PackId): void => {
    const fromFree = want === "free";
    const paid = typeof want === "string" && want !== "free" && want in PB;
    if (busyRef.current || (!fromFree && !paid && !readyPack)) return;
    const id: PackId = fromFree ? "free" : paid ? want as PackId : (readyPack?.packId ?? "standard");
    if (id === "potw") { setReadyPack(null); setSelectedPack(null); setPackId("standard"); setNotice("The Player of the Week Pack has been retired. Its players are now more common in other packs."); return; }
    if (id === "free") {
      // Only claimDaily may open a Free Pack, and only by consuming the one-shot token it just armed.
      if (!fromFree || !consumeFreeClaim()) return;
    }
    if (!isPackUnlocked(id, latestRef.current.rebirth)) { setNotice("Rebirth " + packUnlockAt(id) + " to unlock the " + PB[id].name + "."); return; }
    const price = fromFree ? 0 : packPrice(id);
    if (balance < price) { setNotice("Not enough funds — the " + PB[id].name + " costs " + money(price) + " and you have " + money(balance) + ". Sell cards from your binder to get more."); return; }
    if (id === "season") {
      if (!armSeasonClaim(latestRef.current.meta, 1)) { setNotice("The Season pack is limited to " + seasonLimitToday() + " opens per day. Come back after midnight."); setDayTick((n) => n + 1); return; }
      consumeSeasonClaim();
      const used = peekSeasonUsed(latestRef.current.meta.seasonDay, latestRef.current.meta.seasonN);
      const nextMeta = { ...latestRef.current.meta, seasonDay: used.day, seasonN: used.n };
      latestRef.current = { ...latestRef.current, meta: nextMeta };
      setMeta(nextMeta);
    }
    resetView();
    setConfirmReset(false);
    setConfirmRebirth(false);
    const b0 = latestRef.current.boosts;
    let card: Card;
    try { card = drawCard(id, new Set(takenSuper), { luck: b0.luckPacks > 0, chase: b0.chasePacks > 0 }); } catch { return; }
    if (b0.luckPacks > 0 || b0.chasePacks > 0) {
      const nextBoosts: Boosts = { ...b0, luckPacks: Math.max(0, b0.luckPacks - (b0.luckPacks > 0 ? 1 : 0)), chasePacks: Math.max(0, b0.chasePacks - (b0.chasePacks > 0 ? 1 : 0)) };
      setBoosts(nextBoosts);
      setLiveBoosts(nextBoosts);
      latestRef.current = { ...latestRef.current, boosts: nextBoosts };
    }
    let life = latestRef.current.stats;
    if (b0.luckPacks > 0) life = addBoostUses(life, "luck", 1);
    if (b0.chasePacks > 0) life = addBoostUses(life, "chase", 1);
    if (id === "season") {
      const usedBefore = seasonUsedToday(latestRef.current.meta);
      // This open is already armed; usedBefore includes it if consume already ran. Count a bonus use when the pre-open count was at or over the base daily limit.
      const pre = Math.max(0, usedBefore - 1);
      if (pre >= SEASON_DAILY_LIMIT) life = addBoostUses(life, "season", 1);
    }
    const rareHit = RB[card.rarity].rank >= RB.gold.rank ? 1 : 0;
    life = bumpDaily(life, { packs: 1, rares: rareHit });
    setStats(life); latestRef.current = { ...latestRef.current, stats: life };
    genRef.current += 1;
    const gen = genRef.current;
    busyRef.current = true;
    setBusy(true);
    setReadyPack(null);
    setPackId(id);
    const nextCol = latestRef.current.collection.concat([card]);
    const rec = nextBests(latestRef.current, [card], nextCol);
    setCollection(nextCol);
    setBestPull(rec.bestPull);
    setBestCollection(rec.bestCollection);
    latestRef.current = { ...latestRef.current, collection: nextCol, bestPull: rec.bestPull, bestCollection: rec.bestCollection };
    setBalance((b) => b - price);
    addPulls([card]);
    setOpenedCounts((s) => ({ ...s, [id]: (s[id] ?? 0) + 1 }));
    setTearHot(card.rarity === "super");
    setReveal({ ...card, flipped: false });
    setStage("tearing");
    try { ripRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* ignore */ }
    window.setTimeout(() => { if (persistReadyRef.current) writeSave(latestRef.current); }, 0);
    window.setTimeout(() => { if (genRef.current === gen) { setTearHot(false); setStage("reveal"); } }, rm() ? 120 : 720);
    // Safety net: if anything stalls, show the card and unlock the UI.
    window.setTimeout(() => {
      if (genRef.current !== gen || !busyRef.current) return;
      setStage("reveal");
      flipNow();
      clearBusy();
    }, 8000);
  };

  const openMany = (n: number): void => {
    const id = readyPack?.packId ?? selectedPack;
    if (busyRef.current || !id || id === "free" || id === "potw") return;
    const qty = Math.max(1, Math.min(MULTI_MAX, Math.floor(n)));
    if (!isPackUnlocked(id, latestRef.current.rebirth)) { setNotice("Rebirth " + packUnlockAt(id) + " to unlock the " + PB[id].name + "."); return; }
    if (qty === 1) { startOpen(); return; }
    if (balance < packPrice(id) * qty) { setNotice("Not enough funds — " + qty + " " + PB[id].name + "s cost " + money(packPrice(id) * qty) + " and you have " + money(balance) + "."); return; }
    if (id === "season") {
      if (seasonLeftToday(latestRef.current.meta) < qty) { setNotice("Not enough Season opens left today — " + seasonLeftToday(latestRef.current.meta) + " of " + seasonLimitToday() + " remaining. Come back after midnight, or open fewer packs."); setDayTick((n) => n + 1); return; }
      if (!armSeasonClaim(latestRef.current.meta, qty)) { setNotice("The Season pack is limited to " + seasonLimitToday() + " opens per day. Come back after midnight."); setDayTick((n) => n + 1); return; }
      consumeSeasonClaim();
      const used = peekSeasonUsed(latestRef.current.meta.seasonDay, latestRef.current.meta.seasonN);
      const nextMeta = { ...latestRef.current.meta, seasonDay: used.day, seasonN: used.n };
      latestRef.current = { ...latestRef.current, meta: nextMeta };
      setMeta(nextMeta);
    }
    resetView();
    setConfirmReset(false);
    setConfirmRebirth(false);
    genRef.current += 1;
    const taken = new Set(takenSuper);
    const cards: Card[] = [];
    const b0 = latestRef.current.boosts;
    try {
      let chaseDropped = false;
      for (let i = 0; i < qty; i++) {
        const card = drawCard(id, taken, { luck: b0.luckPacks > i, chase: b0.chasePacks > i, ...(chaseDropped ? { suppressChase: true } : {}) });
        cards.push(card);
        if (isChaseCard(card)) chaseDropped = true;
      }
    } catch { return; }
    if (b0.luckPacks > 0 || b0.chasePacks > 0) {
      const used = cards.length;
      const nextBoosts: Boosts = { ...b0, luckPacks: Math.max(0, b0.luckPacks - used), chasePacks: Math.max(0, b0.chasePacks - used) };
      setBoosts(nextBoosts);
      setLiveBoosts(nextBoosts);
      latestRef.current = { ...latestRef.current, boosts: nextBoosts };
    }
    let life = latestRef.current.stats;
    life = addBoostUses(life, "luck", Math.min(cards.length, b0.luckPacks));
    life = addBoostUses(life, "chase", Math.min(cards.length, b0.chasePacks));
    if (id === "season") {
      const usedAfter = seasonUsedToday(latestRef.current.meta);
      const usedBefore = Math.max(0, usedAfter - cards.length);
      const bonusUses = Math.max(0, Math.min(cards.length, usedBefore + cards.length - SEASON_DAILY_LIMIT));
      life = addBoostUses(life, "season", bonusUses);
    }
    if (qty >= MULTI_MAX) life = { ...life, multi20: life.multi20 + 1 };
    const rareHits = cards.filter((c) => RB[c.rarity].rank >= RB.gold.rank).length;
    life = bumpDaily(life, { packs: qty, rares: rareHits });
    setStats(life); latestRef.current = { ...latestRef.current, stats: life };
    setReadyPack(null);
    setPackId(id);
    const nextCol = latestRef.current.collection.concat(cards);
    const rec = nextBests(latestRef.current, cards, nextCol);
    setCollection(nextCol);
    setBestPull(rec.bestPull);
    setBestCollection(rec.bestCollection);
    latestRef.current = { ...latestRef.current, collection: nextCol, bestPull: rec.bestPull, bestCollection: rec.bestCollection };
    setBalance((b) => b - packPrice(id) * qty);
    addPulls(cards);
    setOpenedCounts((s) => ({ ...s, [id]: (s[id] ?? 0) + qty }));
    setMulti(cards);
    setMultiN(qty);
    setStage("multi");
    try { ripRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* ignore */ }
    setCowboysHit(cards.filter(isDal).length);
    const top = cards.reduce((a, b) => (RB[b.rarity].rank > RB[a.rarity].rank ? b : a));
    triggerFx(top.rarity, undefined, id === "boom" && (top.rarity === "auto" || top.rarity === "super"), false, cards.some(isChaseCard));
    triggerTeam(top);
    window.setTimeout(() => { if (persistReadyRef.current) writeSave(latestRef.current); }, 0);
  };

  // Auto-reveal after the tear; rarer cards charge up longer first.
  useEffect(() => {
    if (stage !== "reveal" || !reveal || reveal.flipped) return;
    const gen = genRef.current;
    const r = reveal.rarity;
    setChargeUid(r === "gold" || isIns(r) || r === "potw" || r === "auto" || r === "super" ? reveal.uid : null);
    const delay = rm() ? (r === "super" || r === "phenom" ? 700 : 280) : { base: 620, silver: 700, kings: 820, walls: 820, phenom: 1400, gold: 800, potw: 900, auto: 950, super: 2000, holo: 750, mosaic: 820, rauto: 950, patch: 1000, downtown: 1000, techno: 1100, black: 1200 }[r] + (sourceOf(reveal) === "boom" && (r === "auto" || r === "super") ? 500 : 0);
    const t = window.setTimeout(() => { if (genRef.current === gen) flipNow(); }, delay);
    return () => window.clearTimeout(t);
  }, [stage, reveal, flipNow]);

  const opening = stage === "tearing" || (stage === "reveal" && busy);
  const freeAt = (() => { const last = peekFreeAt(meta.daily); return last === 0 ? 0 : last + freeCooldownMs(); })();
  const dailyReady = isFreeReady(meta.daily);
  // One Free Pack with a 5-minute cooldown. It is its own pack: the pool is every obtainable card except Boom or Bust, rolled on the Free Pack odds table.
  const claimDaily = (): void => {
    if (opening || busyRef.current) return;
    const now = Date.now();
    const dailyRaw = latestRef.current.meta.daily;
    const natural = isFreeNaturallyReady(dailyRaw, now);
    // Re-read storage (other tabs / reloads) and stamp the cooldown BEFORE the reveal starts.
    if (!armFreeClaim(dailyRaw, now)) { setDayTick((n) => n + 1); return; }
    if (!natural && latestRef.current.boosts.freeSkips > 0) {
      const nextBoosts: Boosts = { ...latestRef.current.boosts, freeSkips: Math.max(0, latestRef.current.boosts.freeSkips - 1) };
      const nextStats = addBoostUses(latestRef.current.stats, "skip", 1);
      setBoosts(nextBoosts);
      setLiveBoosts(nextBoosts);
      setStats(nextStats);
      latestRef.current = { ...latestRef.current, boosts: nextBoosts, stats: nextStats };
    }
    const nextMeta = { ...latestRef.current.meta, daily: String(now), dailyN: latestRef.current.meta.dailyN + 1 };
    latestRef.current = { ...latestRef.current, meta: nextMeta };
    setMeta(nextMeta);
    if (persistReadyRef.current) writeSave(latestRef.current);
    setDayTick((n) => n + 1);
    setNotice("🎁 Free Pack is on us. Next one in 5:00.");
    startOpen("free");
  };
  const claimSet = (s: SetDef, n: number): void => {
    if (meta.sets.includes(s.id) || n < s.players.length) return;
    setMeta((m) => ({ ...m, sets: m.sets.concat([s.id]) }));
    setBalance((b) => b + s.reward);
    setToastQ((q) => q.concat([{ text: "🏅 Set complete: " + s.name + " +" + money(s.reward), token: Date.now() + Math.random(), tab: "collection", target: "set-" + s.id }]));
  };

  const pickPack = (id: PackId): void => {
    if (id === "potw") return;
    setSelectedPack(id);
    setOddsPack(null);
    setConfirmReset(false);
    setConfirmRebirth(false);
    if (!isPackUnlocked(id, latestRef.current.rebirth)) {
      setReadyPack(null);
      setPackId(id);
      if (stage !== "idle" && !opening) { genRef.current += 1; setStage("idle"); resetView(); }
      return;
    }
    if (opening) return;
    setReadyPack({ packId: id });
    setPackId(id);
    if (stage !== "idle") { genRef.current += 1; setStage("idle"); resetView(); }
  };

  const backToStore = (again: boolean): void => {
    if (opening) return;
    genRef.current += 1;
    setStage("idle");
    resetView();
    clearBusy();
    // "Open another" after a Free Pack goes back to the store; it must not reopen or queue a free pack.
    if (again && packId !== "free") { setReadyPack({ packId }); setSelectedPack(packId); }
  };

  const resetCollection = (): void => {
    if (locked) return;
    if (!confirmReset) { setConfirmReset(true); return; }
    genRef.current += 1;
    cardSeq = 0;
    setCollection([]);
    setOpenedCounts(zeroCounts());
    setBalance(START_BAL);
    setLocked(true);
    setPulls({});
    setSupers([]);
    setMeta((m) => ({ ...defaultMeta(), daily: m.daily, dailyN: m.dailyN }));
    achDone.current = new Set<string>();
    setReadyPack(null);
    setStage("idle");
    resetView();
    setConfirmReset(false);
    clearBusy();
    setSelectedPack(null);
    setOddsPack(null);
    setInspectCard(null);
    setRebirth(0);
    setBestPull(null);
    setBestCollection(0);
    setConfirmRebirth(false);
    setLiveRebirth(0);
    setLiveHeldRebirthChase([]);
    setBoosts(defaultBoosts());
    setLiveBoosts(defaultBoosts());
    setStats(defaultLifeStats());
    const reset = defaultSave();
    const keptMeta = mergeSeasonMeta(mergeFreeMeta({ ...reset.meta, daily: latestRef.current.meta.daily, dailyN: latestRef.current.meta.dailyN, seasonDay: latestRef.current.meta.seasonDay, seasonN: latestRef.current.meta.seasonN }));
    writeSave({ ...reset, meta: keptMeta }, true);
  };

  const resetAll = (): void => {
    const go = typeof window !== "undefined" && window.confirm("Reset All wipes every bit of progress — your cards, coins, rebirths, achievements, records, free-pack cooldown, and Season daily opens — from this browser. This cannot be undone.\n\nCopy a backup code first if you may want this save back.\n\nContinue?");
    if (!go) return;
    const typed = typeof window !== "undefined" ? window.prompt("Type RESET to permanently wipe all progress.") : null;
    if (typed !== "RESET") {
      if (typed != null) setNotice("Reset cancelled — you must type RESET exactly.");
      return;
    }
    const fresh = defaultSave();
    fresh.soundOn = latestRef.current.soundOn;
    genRef.current += 1;
    cardSeq = 0;
    latestRef.current = fresh;
    setCollection(fresh.collection);
    setOpenedCounts(fresh.openedCounts);
    setBalance(fresh.balance);
    setLocked(fresh.locked);
    setPulls(fresh.pulls);
    setSupers(fresh.supers);
    setMeta(fresh.meta);
    achDone.current = new Set<string>();
    setReadyPack(null);
    setStage("idle");
    resetView();
    setConfirmReset(false);
    setConfirmRebirth(false);
    clearBusy();
    setSelectedPack(null);
    setOddsPack(null);
    setInspectCard(null);
    setRebirth(0);
    setBestPull(null);
    setBestCollection(0);
    setLiveRebirth(0);
    setLiveHeldRebirthChase([]);
    setBoosts(fresh.boosts);
    setLiveBoosts(fresh.boosts);
    setStats(fresh.stats);
    setPortfolio({});
    stockRefundRef.current = fresh.stockRefund;
    setPendingRestore(null);
    setRestoreText("");
    setBackupCode("");
    setConfirmSell("");
    setKept([]);
    setDayTick((n) => n + 1);
    void wipeAllProgress(fresh).then((ok) => {
      setPersistOk(ok);
      if (ok) setSavedAt({ t: Date.now(), manual: true });
      setNotice("All progress has been reset.");
    });
  };

  const addPulls = (cards: Card[]): void => {
    const sc = cards.filter((c) => c.rarity === "super").map((c) => c.playerId);
    if (sc.length > 0) setSupers((prev) => Array.from(new Set(prev.concat(sc))));
    setPulls((prev) => {
      const n = { ...prev };
      for (const c of cards) { const k = c.packId + "|" + c.rarity; n[k] = (n[k] ?? 0) + 1; }
      return n;
    });
  };

  const flushSave = (patch: Partial<Save>, force = false): void => {
    const next: Save = { ...latestRef.current, ...patch };
    latestRef.current = next;
    if (!persistReadyRef.current) return;
    const ok = writeSave(next, force);
    setPersistOk(ok);
    if (ok) setSavedAt({ t: Date.now(), manual: false });
  };

  const sellCards = (cards: Card[]): void => {
    if (cards.length === 0) return;
    const ids = new Set(cards.map((c) => c.uid));
    let left = latestRef.current.boosts.coinSells;
    let total = 0;
    let boosted = 0;
    for (const c of cards) {
      const use = left > 0 && !isChaseCard(c);
      const live: Boosts = { ...latestRef.current.boosts, coinSells: use ? left : 0 };
      total += sellVal(c, live);
      if (use) { left -= 1; boosted += 1; }
    }
    const first = cards[0];
    const upCount = cards.filter((c) => cardMarketChange(c) > 0).length;
    const nextCol = latestRef.current.collection.filter((c) => !ids.has(c.uid));
    const nextBal = Math.round(latestRef.current.balance + total);
    const nextBoosts: Boosts = { ...latestRef.current.boosts, coinSells: left };
    {
      let nextStats = boosted > 0 ? addBoostUses(latestRef.current.stats, "coin", boosted) : latestRef.current.stats;
      if (upCount > 0) nextStats = { ...nextStats, soldUp: nextStats.soldUp + upCount };
      nextStats = bumpDaily(nextStats, { sells: cards.length, soldUp: upCount });
      if (boosted > 0) { setBoosts(nextBoosts); setLiveBoosts(nextBoosts); }
      setStats(nextStats);
      latestRef.current = { ...latestRef.current, boosts: nextBoosts, stats: nextStats };
    }
    setCollection(nextCol);
    setMulti((prev) => prev.filter((c) => !ids.has(c.uid)));
    setBalance(nextBal);
    setConfirmSell("");
    setNotice("Sold ✓ " + (first && cards.length === 1 ? playerOf(first.playerId).name : cards.length + " cards") + " for " + money(total) + (boosted ? " (Coin Boost)" : "") + ".");
    // A sale shrinks the binder, which lowers saveScore; force the write so sold cards don't come back on reload.
    flushSave({ collection: nextCol, balance: nextBal, boosts: nextBoosts }, true);
  };

  const claimDailyChallenge = (ch: DailyChallenge): void => {
    const day = localDay();
    const cur = dailyOf(latestRef.current.stats, day);
    if (cur.claimed.includes(ch.id) || ch.value(cur) < ch.target) return;
    const nextDc: DailyState = { ...cur, claimed: cur.claimed.concat([ch.id]) };
    const nextStats: LifeStats = { ...latestRef.current.stats, dc: nextDc };
    const nextBal = Math.round(latestRef.current.balance + ch.reward);
    setStats(nextStats);
    setBalance(nextBal);
    latestRef.current = { ...latestRef.current, stats: nextStats, balance: nextBal };
    setNotice("Daily challenge claimed ✓ +" + money(ch.reward) + " (" + ch.name + ")");
    flushSave({ stats: nextStats, balance: nextBal }, true);
  };

  const requestUpgrade = (sample: Card, choosePack = false): void => {
    if (!upgradeInfoOf(sample)) { setNotice(upgradeBlockedText(sample)); return; }
    setInspectCard(null);
    setUpgradeAsk({ card: sample, choosePack });
  };
  const upgradeCard = (sample: Card, expected?: string): void => {
    const plan = upgradePlan(sample, latestRef.current.collection, latestRef.current.supers);
    if (!plan) return;
    if (plan.blocked) { setNotice(plan.blocked); return; }
    if (plan.count < plan.need) { setNotice("Need " + plan.need + " copies to ascend."); return; }
    const signature = plan.used.map((c) => c.uid).join(",") + "|" + plan.fee;
    if (expected !== signature) {
      setUpgradeAsk({ card: sample, choosePack: false });
      return;
    }
    if (latestRef.current.balance < plan.fee) { setNotice("Not enough coins — Ascension costs " + money(plan.fee) + "."); return; }
    const drop = new Set(plan.used.map((c) => c.uid));
    const pl = playerOf(sample.playerId);
    const made = makeDrawn(pl, plan.to, plan.sample.packId, plan.sample.via);
    if (isRebirthPack(sourceOf(sample))) {
      if (plan.result.dyn === undefined) delete made.dyn;
      else made.dyn = plan.result.dyn;
    }
    const nextCol = latestRef.current.collection.filter((c) => !drop.has(c.uid)).concat([made]);
    const nextBal = Math.round(latestRef.current.balance - plan.fee);
    const nextStats = bumpDaily(latestRef.current.stats, { upgrades: 1 });
    const rec = nextBests(latestRef.current, [made], nextCol);
    setCollection(nextCol);
    setMulti((prev) => prev.filter((c) => !drop.has(c.uid)));
    setBalance(nextBal);
    setStats(nextStats);
    setBestPull(rec.bestPull);
    setBestCollection(rec.bestCollection);
    setInspectCard(null);
    setUpgradeAsk(null);
    const nextSupers = made.rarity === "super" ? Array.from(new Set(latestRef.current.supers.concat([made.playerId]))) : latestRef.current.supers;
    if (made.rarity === "super") {
      setSupers((prev) => Array.from(new Set(prev.concat([made.playerId]))));
      setLiveHeldRebirthChase(nextCol.filter(isRebirthChaseCard).map((c) => c.playerId));
    }
    latestRef.current = { ...latestRef.current, collection: nextCol, balance: nextBal, stats: nextStats, bestPull: rec.bestPull, bestCollection: rec.bestCollection, supers: nextSupers };
    setNotice("Ascended ✓ " + pl.name + " → " + RB[plan.to].name + (plan.fee > 0 ? " (-" + money(plan.fee) + ")" : "") + ".");
    flushSave({ collection: nextCol, balance: nextBal, stats: nextStats, bestPull: rec.bestPull, bestCollection: rec.bestCollection, supers: nextSupers }, true);
  };

  function collectionUpgradeButton(c: Card, count: number): ReactNode {
    if (count < 2) return null;
    const info = upgradeInfoOf(c);
    if (!info) return c.rarity === "super" && !isChaseCard(c) ? <div data-gl-upgrade-max="1" style={{ marginTop: 5, fontSize: 10, textAlign: "center", opacity: 0.75 }}>Max Ascension rarity</div> : null;
    const groups = upgradeGroups(c, collection, supers);
    const ready = groups.find((g) => g.count >= g.need && !g.blocked);
    const blocked = groups.some((g) => g.blocked);
    const have = Math.max(0, ...groups.map((g) => g.count));
    return <button type="button" className="gl-sell" data-gl-card-upgrade={c.playerId + "|" + c.rarity} aria-label={"Ascend " + playerOf(c.playerId).name + " " + RB[c.rarity].short} onClick={() => requestUpgrade(c, true)} style={{ marginTop: 5, width: "100%", fontWeight: 800, background: ready ? "#f6d160" : undefined, color: ready ? "#1a1200" : undefined, borderColor: ready ? "#f6d160" : undefined }}>⬆️ Ascend → {RB[info.to].short}{blocked ? " (1/1 already obtained)" : ready ? "" : " (" + have + "/" + info.need + ")"}</button>;
  }

  const executeTrade = (offered: Card, receive: Card): void => {
    if (offered.rarity === "super" || isChaseCard(offered) || receive.rarity === "super" || isChaseCard(receive)) return;
    const srcPk = sourceOf(offered);
    const copies = latestRef.current.collection.filter((c) => tradeCardKey(c) === tradeCardKey(offered) && isTradeable(c));
    const give = copies.find((c) => c.uid === offered.uid);
    if (!give) { setConfirmLastTrade(""); return; }
    const key = tradeCardKey(offered) + "|" + srcPk + "->" + receive.playerId + "|" + receive.rarity + "|" + receive.packId;
    if (copies.length <= 1 && confirmLastTrade !== key) { setConfirmLastTrade(key); return; }
    // 2.58.00: only accept a card the Collector is actually offering for this card right now.
    const day = localDay();
    const offerSeed = hashStr(day) + tradeSeed;
    const ownedNow = new Set(latestRef.current.collection.map((c) => c.playerId));
    const listed = tradeListedCards(latestRef.current.collection, tradeMode);
    const betterIds = betterDealIds(listed, day, tradeMode);
    const isBetterPlayer = betterIds.has(give.playerId) && listed.some((c) => tradeCardKey(c) === tradeCardKey(give));
    const betterOpen = isBetterPlayer && betterDealsUsedToday(latestRef.current.meta, day) < BETTER_DEALS_PER_DAY;
    const shown = betterOpen ? betterOffers(give, ownedNow, latestRef.current.rebirth, offerSeed, dealCapMult(projectedPct(playerOf(give.playerId).name))) : collectorOffers(give, ownedNow, latestRef.current.rebirth, offerSeed);
    if (!shown.some((o) => o.playerId === receive.playerId && o.rarity === receive.rarity && o.packId === receive.packId)) return;
    const betterDeal = cardVal(receive) > cardVal(give);
    if (betterDeal && (!betterOpen || cardVal(receive) > cardVal(give) * DEAL_MAX_MULT)) return;
    const plIn = playerOf(receive.playerId);
    const made = makeDrawn(plIn, receive.rarity, receive.packId);
    const nextCol = latestRef.current.collection.filter((c) => c.uid !== give.uid).concat([made]);
    const nextStats = bumpDaily(latestRef.current.stats, { trades: 1 });
    let nextMeta = latestRef.current.meta;
    if (betterDeal) {
      const used = betterDealsUsedToday(nextMeta, day);
      nextMeta = { ...nextMeta, dealDay: day, dealN: used + 1 };
      writeDealStamp(day, used + 1);
      setMeta(nextMeta);
    }
    const rec = nextBests(latestRef.current, [made], nextCol);
    setCollection(nextCol);
    setStats(nextStats);
    setBestPull(rec.bestPull);
    setBestCollection(rec.bestCollection);
    setConfirmLastTrade("");
    setTradeSeed((n) => n + 1);
    if (copies.length <= 1) setTradeKey("");
    latestRef.current = { ...latestRef.current, collection: nextCol, stats: nextStats, bestPull: rec.bestPull, bestCollection: rec.bestCollection, meta: nextMeta };
    setNotice((betterDeal ? "Good deal ✓ " : "Traded ✓ ") + "Gave " + playerOf(give.playerId).name + " (" + RB[give.rarity].short + ") for " + plIn.name + " (" + RB[made.rarity].short + ").");
    flushSave({ collection: nextCol, stats: nextStats, bestPull: rec.bestPull, bestCollection: rec.bestCollection, meta: nextMeta }, true);
  };

  const quickSellKey = (c: Card): string => c.playerId + "|" + c.rarity;
  const quickSellOne = (card: Card): void => {
    const key = quickSellKey(card);
    const copies = latestRef.current.collection.filter((c) => c.playerId === card.playerId && c.rarity === card.rarity);
    if (copies.length === 0) { setQuickSellAsk(""); return; }
    const target = copies.find((c) => c.uid === card.uid) ?? copies.slice().sort((a, b) => b.seq - a.seq)[0];
    if (!target) return;
    const needsConfirm = isChaseCard(target) || target.rarity === "super" || copies.length <= 1;
    if (needsConfirm && quickSellAsk !== key) { setQuickSellAsk(key); return; }
    setQuickSellAsk("");
    sellCards([target]);
  };

  const sellRevealed = (): void => {
    if (!reveal || !reveal.flipped) return;
    sellCards([reveal]);
    genRef.current += 1;
    setStage("idle"); setReveal(null); setFx(null); setTeamFx(null); setChargeUid(null); setBurstUid(null); setCowboysHit(0);
    setReadyPack({ packId }); setSelectedPack(packId);
  };

  // Pulled cards are already in the binder; Keep just confirms it and moves on.
  const keepRevealed = (): void => {
    genRef.current += 1;
    setStage("idle"); setReveal(null); setFx(null); setTeamFx(null); setChargeUid(null); setBurstUid(null); setCowboysHit(0); setConfirmSell("");
    setReadyPack({ packId }); setSelectedPack(packId);
    setNotice("Added to binder ✓");
  };

  // Keep in a 10-pack puts the card in the binder immediately (and writes the save), so it is not lost if the batch is closed mid-way.
  const keepOne = (c: Card): void => {
    const nextCol = latestRef.current.collection.some((x) => x.uid === c.uid) ? latestRef.current.collection : latestRef.current.collection.concat([c]);
    setCollection(nextCol);
    setKept((k) => (k.includes(c.uid) ? k : k.concat([c.uid])));
    setNotice("Kept ✓ " + playerOf(c.playerId).name);
    flushSave({ collection: nextCol, cardSeq: latestRef.current.cardSeq });
  };

  const keepAll = (): void => {
    const n = multi.length;
    genRef.current += 1;
    setStage("idle"); setMulti([]); setFx(null); setTeamFx(null); setCowboysHit(0); setConfirmSell("");
    setReadyPack({ packId }); setSelectedPack(packId);
    setNotice("Added " + n + " cards to binder ✓");
    if (persistReadyRef.current) writeSave(latestRef.current);
  };

  const sellAllMulti = (): void => {
    if (multi.length === 0) return;
    sellCards(multi);
    genRef.current += 1;
    setStage("idle"); setFx(null); setTeamFx(null); setCowboysHit(0);
    setReadyPack({ packId }); setSelectedPack(packId);
  };

  const snapshot = (): Save => ({ v: 2, collection, openedCounts, soundOn, cardSeq, readyPack, balance, pulls, supers, locked, meta, rebirth, bestPull, bestCollection, boosts, stats, portfolio, ...(stockRefundRef.current !== undefined ? { stockRefund: stockRefundRef.current } : {}) });

  useEffect(() => {
    let live = true;
    void idbBootRead().then((json) => {
      if (!live) return;
      const idbSave = json ? loadSave(json) : null;
      const syncSave = loadSave();
      const best = [syncSave, idbSave, memSave, latestRef.current].reduce((a, b) => {
        if (!b) return a;
        if (!a || saveScore(b) > saveScore(a) || (saveScore(b) === saveScore(a) && migratedOverStale(b, a))) return b;
        return a;
      }, null as Save | null) ?? defaultSave();
      if (saveScore(best) > saveScore(boot) || (best.collection.length > 0 && boot.collection.length === 0) || (saveScore(best) === saveScore(boot) && migratedOverStale(best, boot))) applyRestore(best, true);
      persistReadyRef.current = true;
      setPersistReady(true);
    });
    return () => { live = false; };
  }, []);

  const saveNow = (): void => {
    let data = snapshot();
    if (stage === "multi" || stage === "reveal" || stage === "tearing") {
      // All pulled cards are already stored in the collection. Finish the reveal without adding them again.
      genRef.current += 1;
      const ready = { packId };
      setStage("idle"); setReveal(null); setMulti([]); setKept([]); setFx(null); setTeamFx(null);
      setChargeUid(null); setBurstUid(null); setTearHot(false); setCowboysHit(0); setConfirmSell(""); setInspectCard(null);
      clearBusy();
      setReadyPack(ready); setSelectedPack(packId);
      data = { ...latestRef.current, readyPack: ready };
      latestRef.current = data;
    }
    const ok = writeSave(data, true);
    setPersistOk(ok);
    const t = Date.now();
    if (ok) { setSavedAt({ t, manual: true }); setNotice("Saved ✓"); }
    else {
      void askStorageAccess().then((granted) => {
        if (!granted) return;
        const ok2 = writeSave(latestRef.current, true);
        setPersistOk(ok2);
        if (ok2) { setSavedAt({ t: Date.now(), manual: true }); setNotice("Saved ✓"); }
      });
      copyBackup("Backup code copied");
    }
  };

  const copyBackup = (msg?: string): void => {
    const okMsg = typeof msg === "string" ? msg : "Backup code copied ✓ Keep it somewhere safe.";
    const code = encodeBackup(snapshot());
    setBackupCode(code);
    try {
      if (legacyCopy(code)) setNotice(okMsg);
      else void navigator.clipboard.writeText(code).then(() => setNotice(okMsg)).catch(() => setNotice("Couldn't copy automatically — select the code below and copy it."));
    } catch { setNotice("Couldn't copy automatically — select the code below and copy it."); }
  };

  const shareBackup = (): void => {
    const code = encodeBackup(snapshot());
    setBackupCode(code);
    try { void navigator.share({ title: "Gridiron Legends backup", text: code }).catch(() => undefined); } catch { setNotice("Couldn't share from here — use Copy backup code instead."); }
  };

  const startRestore = (): void => {
    const json = decodeBackup(restoreText);
    if (!json) { setNotice("Couldn't restore — that isn't a valid backup code."); return; }
    setPendingRestore(loadSave(json));
  };

  const applyRestore = (s: Save, silent = false): void => {
    genRef.current += 1;
    cardSeq = Math.max(cardSeq, s.cardSeq);
    const restored: Save = { ...s, meta: mergeSeasonMeta(mergeFreeMeta(s.meta)), readyPack: s.readyPack && s.readyPack.packId !== "free" && s.readyPack.packId !== "potw" && isPackUnlocked(s.readyPack.packId, s.rebirth) ? s.readyPack : null };
    setCollection(restored.collection); setOpenedCounts(restored.openedCounts); setBalance(restored.balance); setPulls(restored.pulls); setSupers(restored.supers); setSoundOn(restored.soundOn); setLocked(restored.locked); setMeta(restored.meta); achDone.current = new Set(restored.meta.ach);
    setRebirth(restored.rebirth); setBestPull(restored.bestPull); setBestCollection(restored.bestCollection); setConfirmRebirth(false);
    setLiveRebirth(restored.rebirth);
    setLiveHeldRebirthChase(restored.collection.filter(isRebirthChaseCard).map((c) => c.playerId));
    const restoredBoosts = loadBoosts(restored.boosts);
    setBoosts(restoredBoosts);
    setLiveBoosts(restoredBoosts);
    setStats(loadLifeStats(restored.stats, restoredBoosts));
    stockRefundRef.current = restored.stockRefund;
    setPortfolio(restored.stockRefund !== undefined ? {} : loadPortfolio(restored.portfolio));
    setReadyPack(null); setStage("idle"); resetView(); clearBusy(); setSelectedPack(null); setOddsPack(null); setInspectCard(null);
    setPendingRestore(null); setRestoreText(""); setBackupCode("");
    setTeamFilter("ALL"); setRarityFilter("ALL"); setPackFilter("ALL"); setQuery("");
    writeFilters(ALL_FILTERS(), false);
    if (!silent) setNotice("Restored " + s.collection.length + " cards and " + money(s.balance) + " from your backup.");
  };

  const buyShop = (item: ShopItem): void => {
    if (opening || busyRef.current) return;
    if (shopHeld(item.id, latestRef.current.boosts) >= SHOP_CAP[item.id]) { setNotice(item.name + " is already at its cap."); return; }
    if (latestRef.current.balance < item.price) { setNotice("Not enough funds — " + item.name + " costs " + money(item.price) + " and you have " + money(balance) + "."); return; }
    const nextBoosts = applyShopBuy(item.id, latestRef.current.boosts);
    const nextBal = latestRef.current.balance - item.price;
    setBoosts(nextBoosts);
    setLiveBoosts(nextBoosts);
    setBalance(nextBal);
    const nextStats: LifeStats = { ...latestRef.current.stats, shopBuys: latestRef.current.stats.shopBuys + 1, shopSpent: latestRef.current.stats.shopSpent + item.price, shopBought: { ...latestRef.current.stats.shopBought, [item.id]: (latestRef.current.stats.shopBought[item.id] ?? 0) + 1 } };
    setStats(nextStats);
    latestRef.current = { ...latestRef.current, boosts: nextBoosts, balance: nextBal, stats: nextStats };
    setNotice("Bought ✓ " + item.name + " for " + money(item.price) + ".");
    if (persistReadyRef.current) writeSave(latestRef.current);
    setDayTick((n) => n + 1);
  };

  const bailout = (): void => {
    setBalance((b) => b + BAILOUT);
    setNotice("Added a " + money(BAILOUT) + " bailout.");
  };

  // ---- stats ----
  const totalPacks = PIDS.reduce((n, id) => n + openedCounts[id], 0);
  const packMix = PACKS.concat([FREE_PACK]).filter((p) => openedCounts[p.id] > 0).map((p) => openedCounts[p.id] + " " + (p.id === "potw" ? "Earlier Player of the Week packs (retired)" : p.name)).join(" · ") || "None yet";
  const best = collection.length === 0 ? null : collection.reduce((a, b) => {
    const d = RB[b.rarity].rank - RB[a.rarity].rank;
    return d !== 0 ? (d > 0 ? b : a) : cardOvr(b) > cardOvr(a) ? b : a;
  });
  const uniquePlayers = new Set(collection.map((c) => c.playerId)).size;
  const pulledOf = (r: RarityId): number => PIDS.reduce((n, id) => n + (packFilter === "ALL" || packFilter === id ? pulls[id + "|" + r] ?? 0 : 0), 0);
  const totalPulled = Object.keys(pulls).reduce((n, k) => n + (pulls[k] ?? 0), 0);
  const binderValue = sellTotal(collection);
  const shownBestPull = (() => {
    if (!bestPull) return 0;
    const matches = collection.filter((c) => c.playerId === bestPull.playerId && c.rarity === bestPull.rarity && (c.packId === bestPull.packId || c.via === bestPull.packId));
    if (matches.length > 0) return Math.max(...matches.map((c) => sellVal(c)));
    // A card that has left the binder keeps its recorded market value.
    return bestPull.value;
  })();
  const achievementBinderValue = collection.reduce((s, c) => s + cardVal(c), 0);
  // Average rating per pull: the card's overall (as shown on the card) over every card still in the binder, overall and by the pack it came from. Sold cards are not in the history, so they are not counted.
  const ovrBy: Record<string, [number, number]> = {};
  let ovrSum = 0;
  for (const c of collection) { const o = cardOvr(c); ovrSum += o; const en = ovrBy[c.packId] ?? [0, 0]; en[0] += o; en[1] += 1; ovrBy[c.packId] = en; }
  const avgOvr = collection.length === 0 ? "—" : (ovrSum / collection.length).toFixed(1);
  const ovrRows = PACKS.filter((p) => ovrBy[p.id]).map((p) => { const en = ovrBy[p.id] ?? [0, 1]; return [p.name, String(en[1]), (en[0] / en[1]).toFixed(1)]; });
  const dupList: Card[] = [];
  const seenKeys = new Set<string>();
  for (const c of collection.slice().sort((a, b) => a.seq - b.seq)) { if (isChaseCard(c)) continue; const k = c.playerId + "|" + c.rarity; if (seenKeys.has(k)) dupList.push(c); else seenKeys.add(k); }
  const dupTotal = sellTotal(dupList);
  const baseList = collection.filter((c) => c.rarity === "base");
  const baseTotal = sellTotal(baseList);
  const statsCards = RARITIES.reduce((n, r) => n + pulledOf(r.id), 0);
  const rateRows = RARITIES.map((r) => {
    let expected = 0;
    for (const id of PIDS) if (packFilter === "ALL" || packFilter === id) {
      const t = id === "free" ? (r.id === "techno" ? technoTenths(id) : r.id === "rauto" ? RB.auto.tenths[id] * rookieAutoShareOf(id) : r.id === "auto" ? RB.auto.tenths[id] * (1 - rookieAutoShareOf(id)) : Math.max(0, RB[r.id].tenths[id] - (r.id === (RB.base.tenths[id] > 0 ? "base" : "silver") ? technoTenths(id) : 0))) : r.id === "rauto" ? packTenths(id, "rauto") + packTenths(id, "auto") * rookieAutoShareOf(id) : r.id === "auto" ? packTenths(id, "auto") * (1 - rookieAutoShareOf(id)) : packTenths(id, r.id);
      expected += (openedCounts[id] * t) / 1000;
    }
    const pulled = pulledOf(r.id);
    return [r.id === "super" ? "★ Chase 1/1 (includes earlier pulls)" : r.name, statsCards === 0 ? "—" : formatPct((expected / statsCards) * 100), expected === 0 ? "—" : expected.toFixed(1), String(pulled), statsCards === 0 ? "—" : formatPct((pulled / statsCards) * 100)];
  });

  const setProg = useMemo(() => {
    const any = new Set(collection.map((c) => c.playerId));
    const by: Record<string, Set<string>> = {};
    for (const c of collection) { const s = by[c.rarity] ?? new Set<string>(); s.add(c.playerId); by[c.rarity] = s; }
    return Object.fromEntries(SETS.map((s) => { const own = s.need ? by[s.need] : any; return [s.id, own ? s.players.filter((id) => own.has(id)).length : 0]; })) as Record<string, number>;
  }, [collection]);
  const rebirthCost = rebirthReq(rebirth);
  const canRebirth = balance >= rebirthCost;
  const rebirthShort = Math.max(0, rebirthCost - balance);
  const nextRebirth = nextRebirthLevel(rebirth, collection);
  const nextRebirthUnlocks = rebirthUnlocksBetween(rebirth, nextRebirth);
  const nextRebirthBundle = rebirthBundleBetween(rebirth, nextRebirth);
  const doRebirth = (): void => {
    if (opening || busyRef.current) return;
    const current = latestRef.current;
    if (current.rebirth !== rebirth) { setConfirmRebirth(false); return; }
    if (!canRebirth || current.balance < rebirthCost) { setConfirmRebirth(false); setNotice("Rebirth costs " + money(rebirthCost) + ". You have " + money(current.balance) + " — need " + money(Math.max(0, rebirthCost - current.balance)) + " more."); return; }
    const next = nextRebirthLevel(current.rebirth, current.collection.filter((c) => collection.some((x) => x.uid === c.uid)));
    if (!confirmRebirth) { confirmRebirthTarget.current = next; setConfirmRebirth(true); return; }
    if (confirmRebirthTarget.current !== next) {
      confirmRebirthTarget.current = next;
      setNotice("Your Rebirth chase cards changed. Please confirm Rebirth " + next + ".");
      return;
    }
    const gained = rebirthUnlocksBetween(rebirth, next);
    const chaseNow = unlockedRebirthChases(next).filter((p) => !unlockedRebirthChases(rebirth).some((q) => q.id === p.id));
    // 2.59.00: immediate Rebirth bundle, stacked on top of any boosts you already have.
    const bundle = rebirthBundleBetween(rebirth, next);
    const nextBal = Math.max(START_BAL, current.balance - rebirthCost) + bundle.coins;
    const b0 = current.boosts;
    const nextBoosts: Boosts = { ...b0, luckPacks: b0.luckPacks + bundle.luck, chasePacks: b0.chasePacks + bundle.chase, coinSells: b0.coinSells + bundle.coin, freeSkips: b0.freeSkips + bundle.skip };
    setConfirmRebirth(false);
    setRebirth(next);
    setLiveRebirth(next);
    setBalance(nextBal);
    setBoosts(nextBoosts);
    setLiveBoosts(nextBoosts);
    setReadyPack(null);
    setSelectedPack(null);
    setOddsPack(null);
    if (stage !== "idle") { genRef.current += 1; setStage("idle"); resetView(); }
    const bits: string[] = [];
    if (gained.length) bits.push(gained.map((id) => PB[id].name).join(", "));
    if (chaseNow.length) bits.push(chaseNow.length + " Rebirth chase 1/1s (" + chaseNow.map((p) => p.name).join(", ") + ")");
    setNotice("🎉 Rebirth " + next + "! Paid " + money(rebirthCost) + ", cards kept. Bundle: " + bundleText(bundle) + ". Perks now: Free Pack cooldown " + cooldownText(freeCooldownMs(next)) + ", " + (SEASON_DAILY_LIMIT + rebirthSeasonBonus(next)) + " Season Packs a day, Dynasty Pack Tier " + dynastyTier(next) + "." + (bits.length ? " Unlocked: " + bits.join(" · ") + "." : ""));
    latestRef.current = { ...latestRef.current, rebirth: next, balance: nextBal, readyPack: null, boosts: nextBoosts };
    if (persistReadyRef.current) writeSave(latestRef.current);
  };
  const seasonLeft = seasonLeftToday(meta);
  const seasonLimit = seasonLimitToday(boosts);
  const achCtx: AchCtx = { packs: totalPacks, opened: openedCounts, cards: collection, value: achievementBinderValue, unique: uniquePlayers, sets: meta.sets.length, daily: meta.dailyN, rebirth, stats };
  const revealPending = stage === "tearing" || (stage === "reveal" && reveal !== null && !reveal.flipped);
  useEffect(() => {
    if (revealPending) return;
    const fresh = ACH.filter((d) => !achDone.current.has(d.id) && d.ok(achCtx));
    if (fresh.length === 0) return;
    for (const d of fresh) achDone.current.add(d.id);
    const coins = fresh.reduce((s, d) => s + d.reward, 0);
    setMeta((m) => ({ ...m, ach: Array.from(new Set(m.ach.concat(fresh.map((d) => d.id)))) }));
    setBalance((b) => b + coins);
    const items: AppToast[] = fresh.map((d, i) => ({ text: "🏆 " + d.name + " +" + d.reward, token: Date.now() + i + Math.random(), tab: "achievements", target: "ach-" + d.id }));
    window.setTimeout(() => { setToastQ((q) => q.concat(items)) }, 700);
  }, [collection, openedCounts, meta, revealPending, rebirth]);
  useEffect(() => {
    if (!toast) return;
    // Queued toasts show one after another, a little faster when more are waiting.
    const t = window.setTimeout(() => setToastQ((q) => q.slice(1)), toastQ.length > 1 ? 2800 : 4200);
    return () => window.clearTimeout(t);
  }, [toast?.token, toastQ.length > 1]);
  const goToAscension = (): void => {
    setBinderView("mine");
    setTeamFilter("ALL");
    setRarityFilter("ALL");
    setPackFilter("ALL");
    setQuery("");
    setInspectCard(null);
    pickTab("collection", false);
    setAscensionNav((n) => n + 1);
  };
  useEffect(() => {
    if (!ascensionNav || tab !== "collection" || binderView !== "mine") return;
    let frame = 0, highlightTimer = 0, landed = false, stable = 0;
    let lastTop = -1;
    const started = Date.now();
    const scroll = (): boolean => {
      const el = document.getElementById("gl-card-upgrades");
      if (!el || el.getClientRects().length === 0) return false;
      const r = el.getBoundingClientRect();
      let top = 0;
      let container: HTMLElement | null = null;
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        const cs = window.getComputedStyle(parent);
        if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && parent.scrollHeight > parent.clientHeight + 1 && parent !== document.body && parent !== document.documentElement) {
          container = parent;
          break;
        }
      }
      for (const node of Array.from(document.querySelectorAll("body *")) as HTMLElement[]) {
        if (node.contains(el) || el.contains(node)) continue;
        const cs = window.getComputedStyle(node);
        if (cs.position !== "fixed" && cs.position !== "sticky") continue;
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const nr = node.getBoundingClientRect();
        if (nr.width > 0 && nr.height > 0 && nr.top < 100 && nr.bottom > 0 && nr.left < r.right && nr.right > r.left) top = Math.max(top, nr.bottom);
      }
      const save = document.querySelector(".gl-top-save");
      if (save) top = Math.max(top, save.getBoundingClientRect().bottom);
      const spacer = document.getElementById("gl-ascension-space");
      if (spacer) {
        const sc = container || document.scrollingElement || document.documentElement;
        const desired = sc.scrollTop + r.top - Math.max(top, container ? container.getBoundingClientRect().top : 0) - 10;
        const missing = desired - (sc.scrollHeight - sc.clientHeight);
        if (missing > 1) {
          spacer.style.display = "block";
          spacer.style.height = (spacer.getBoundingClientRect().height + Math.ceil(missing)) + "px";
        }
      }
      if (container) {
        const cr = container.getBoundingClientRect();
        container.scrollTop += r.top - Math.max(top, cr.top) - 10;
      } else {
        window.scrollTo({ top: Math.max(0, window.scrollY + r.top - top - 10), behavior: "auto" });
      }
      return true;
    };
    const tick = (): void => {
      const el = document.getElementById("gl-card-upgrades");
      if (el && el.getClientRects().length > 0) {
        if (!landed) {
          landed = scroll();
          setAscensionHi(true);
          highlightTimer = window.setTimeout(() => setAscensionHi(false), 1800);
        } else {
          const absolute = el.getBoundingClientRect().top + window.scrollY;
          if (lastTop < 0 || Math.abs(absolute - lastTop) > 1) scroll();
          lastTop = absolute;
          stable += 1;
        }
      }
      // Keep the panel aligned while Collection finishes laying out.
      if (stable < 12 && Date.now() - started < 2000) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(highlightTimer);
      setAscensionHi(false);
    };
  }, [ascensionNav, tab, binderView]);

  // Tapping a toast dismisses it, switches to its tab, smooth-scrolls to the item and pulses it for about 1.5s.
  const openToast = (t: AppToast): void => {
    setToastQ((q) => q.filter((x) => x.token !== t.token));
    if (t.tab === "achievements" && t.target.slice(0, 4) === "ach-") {
      const id = t.target.slice(4);
      setAchFilter(latestRef.current.meta.ach.includes(id) || achDone.current.has(id) ? "done" : "todo");
    }
    pickTab(t.tab, false);
    let tries = 0;
    const go = (): void => {
      const el = document.getElementById(t.target);
      if (el) {
        el.scrollIntoView({ behavior: rm() ? "auto" : "smooth", block: "center" });
        setHi(t.target);
        window.setTimeout(() => setHi((cur) => (cur === t.target ? "" : cur)), 1700);
        return;
      }
      tries += 1;
      if (tries < 12) window.setTimeout(go, 60);
    };
    window.setTimeout(go, 60);
  };

  const binder = useMemo(() => {
    const map = new Map<string, { card: Card; count: number; newest: number }>();
    for (const c of collection) {
      if (isChaseCard(c)) continue; // 2.56.00: chase cards live only in the ★ Chase Binder
      const key = c.playerId + "|" + c.rarity;
      const prev = map.get(key);
      if (prev) { prev.count += 1; if (c.seq >= prev.newest) { prev.newest = c.seq; prev.card = c; } } else map.set(key, { card: c, count: 1, newest: c.seq });
    }
    const q = query.trim().toLowerCase();
    const list = Array.from(map.values()).filter((e) => {
      const pl = playerOf(e.card.playerId);
      const pack = parsePackFilter(packFilter);
      const team = parseTeamFilter(teamFilter);
      const rarity = parseRarityFilter(rarityFilter);
      return (team === "ALL" || pl.team.abbr === team) && (rarity === "ALL" || e.card.rarity === rarity) && (pack === "ALL" || originPack(e.card) === pack) && (!q || pl.name.toLowerCase().includes(q));
    });
    const dir = sortAsc ? 1 : -1;
    list.sort((a, b) => {
      const pa = playerOf(a.card.playerId), pb = playerOf(b.card.playerId);
      const ca = isChaseCard(a.card) ? 0 : 1, cb = isChaseCard(b.card) ? 0 : 1;
      if (ca !== cb) return ca - cb;
      if (sortKey === "valueHi" || sortKey === "valueLo") {
        const d = sellVal(a.card) - sellVal(b.card);
        if (d !== 0) return sortKey === "valueHi" ? -d : d;
        const rr = RB[b.card.rarity].rank - RB[a.card.rarity].rank;
        return rr !== 0 ? rr : pa.name.localeCompare(pb.name);
      }
      const cmp = sortKey === "rarity" ? RB[a.card.rarity].rank - RB[b.card.rarity].rank
        : sortKey === "rating" ? cardOvr(a.card) - cardOvr(b.card)
        : sortKey === "newest" ? a.newest - b.newest
        : sortKey === "name" ? pa.name.localeCompare(pb.name)
        : sortKey === "team" ? pa.team.name.localeCompare(pb.team.name)
        : sortKey === "pos" ? pa.pos.localeCompare(pb.pos)
        : sortKey === "pack" ? PIDS.indexOf(originPack(a.card)) - PIDS.indexOf(originPack(b.card))
        : a.count - b.count;
      return cmp !== 0 ? cmp * dir : pa.name.localeCompare(pb.name);
    });
    return list;
  }, [collection, teamFilter, rarityFilter, packFilter, sortKey, sortAsc, query, rebirth, boosts.coinSells, marketAsOf]);
  const shownKeys = new Set(binder.map((e) => e.card.playerId + "|" + e.card.rarity));
  const shownList = collection.filter((c) => !isChaseCard(c) && shownKeys.has(c.playerId + "|" + c.rarity));
  const shownTotal = sellTotal(shownList);
  const filtersOn = teamFilter !== "ALL" || rarityFilter !== "ALL" || packFilter !== "ALL" || query.trim() !== "";

  const packOptions = [{ value: "ALL", label: "All packs" }, ...PACKS.filter((p) => p.id !== "rb1" && p.id !== "rb3" && (p.id !== "potw" || packUsedIn(openedCounts, collection, null, "potw"))).concat([FREE_PACK]).map((p) => ({ value: p.id, label: p.id === "potw" ? "Earlier Player of the Week cards (retired pack)" : p.name }))];
  const oddsFocus = oddsPack ?? selectedPack ?? packId;
  const multiTop: RarityId | null = multi.length ? multi.reduce((a, b) => (RB[b.rarity].rank > RB[a.rarity].rank ? b : a)).rarity : null;
  const cowboyCard = reveal && reveal.flipped && isDal(reveal) ? reveal : multi.find(isDal);
  // The Cowboys banner follows the Dallas cards actually on screen, so selling them clears it.
  const dalShown = stage === "reveal" ? (reveal && reveal.flipped && isDal(reveal) ? 1 : 0) : stage === "multi" ? multi.filter(isDal).length : 0;
  const selected = selectedPack ? packOf(selectedPack) : null;
  const curPack = packOf(readyPack?.packId ?? packId);
  const packReady = isPackUnlocked(curPack.id, rebirth) && (curPack.id !== "season" || seasonLeft > 0);
  const canBuy1 = packReady && balance >= packPrice(curPack.id);
  const multiUnlocked = totalPacks >= MULTI_UNLOCK;
  const maxOpenQty = curPack.id === "free" || packPrice(curPack.id) <= 0 ? 1 : Math.max(0, Math.min(MULTI_MAX, Math.floor(balance / packPrice(curPack.id)), curPack.id === "season" ? seasonLeft : MULTI_MAX));
  const qty = Math.max(1, Math.min(openQty, Math.max(1, maxOpenQty)));
  const canBuyN = packReady && qty >= 1 && qty <= MULTI_MAX && balance >= packPrice(curPack.id) * qty && (curPack.id !== "season" || seasonLeft >= qty);
  const multiTotal = sellTotal(multi);
  const savedText = savedAt ? (savedAt.manual ? "Saved ✓ at " : "Last saved ") + timeStr(savedAt.t) + (savedAt.manual ? "" : " (autosave on)") : "";
  const shake = fx && (fx.rarity === "super" || fx.rarity === "auto" || fx.rarity === "potw") ? (fx.rarity === "super" && !rm() ? "glBigShake 0.75s ease" : "glScreenShake 0.45s ease") : undefined;

  return (
    <Page title="Gridiron Legends 27" width="column">
      <style>{CSS}</style>
      {fx ? <ScreenFx r={fx.rarity} token={fx.token} dal={cowboysHit > 0} boom={fx.boom === true} bust={fx.bust === true} chase={fx.chase === true} /> : null}
      {teamFx ? <TeamFx team={teamFx.team} rarity={teamFx.rarity} token={teamFx.token} /> : null}
      <button type="button" className="gl-top-save" onClick={saveNow} aria-label="Save the game">💾 Save</button>
      <div style={{ marginTop: -6, paddingRight: 104 }}>
        <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15, letterSpacing: 0.3, color: "#d4920a" }}>Version {VERSION}</div>
        <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, letterSpacing: 0.2, color: "#ffe27a" }}>{"Rebirth, Records & Chase Odds"}</div>
        <div style={{ marginTop: 6, fontSize: 12, lineHeight: 1.4, opacity: 0.6 }}>Fan-made simulator. Not affiliated with the NFL or any card company.</div>
      </div>
      {inspectCard ? (() => {
        const ui = upgradeInfoOf(inspectCard);
        const groups = ui ? upgradeGroups(inspectCard, collection, supers) : [];
        const ready = groups.some((g) => g.count >= g.need && !g.blocked);
        const count = collection.filter((c) => c.playerId === inspectCard.playerId && c.rarity === inspectCard.rarity).length;
        const uLabel = ui && count > 1 ? (groups.some((g) => g.blocked) ? "Ascend (1/1 already obtained)" : ready ? "Ascend → " + RB[ui.to].short : "Ascend (" + Math.max(0, ...groups.map((g) => g.count)) + "/" + ui.need + ")") : undefined;
        const inCollection = tab === "collection";
        const inspectList = inCollection ? (binderView === "chase" ? ownedChaseGroups.flatMap((g) => g.stacks.map((st) => st.card)) : binder.map((e) => e.card)) : [];
        const idx = inspectList.findIndex((c) => c.uid === inspectCard.uid);
        const navigate = (dir: -1 | 1): void => {
          if (idx < 0) return;
          const next = inspectList[idx + dir];
          if (next) setInspectCard(next);
        };
        const sellInspected = (c: Card): void => {
          if (!inCollection) { sellCards([c]); setInspectCard(null); return; }
          if (!latestRef.current.collection.some((x) => x.uid === c.uid)) return;
          sellCards([c]);
          const remaining = latestRef.current.collection;
          const isRemaining = (x: Card): boolean => x.uid !== c.uid && remaining.some((r) => r.uid === x.uid);
          const next = idx >= 0 ? inspectList[idx + 1] : undefined;
          if (next && isRemaining(next)) { setInspectCard(next); return; }
          // At the last position, show the previous card; close only when the current view is empty.
          const previous = idx > 0 ? inspectList[idx - 1] : undefined;
          if (previous && isRemaining(previous)) { setInspectCard(previous); return; }
          const duplicate = remaining.slice().reverse().find((x) => x.playerId === c.playerId && x.rarity === c.rarity && isChaseCard(x) === isChaseCard(c));
          setInspectCard(duplicate ?? null);
        };
        return <InspectModal card={inspectCard} onNavigate={inCollection && idx >= 0 ? navigate : undefined} upgradeNote={ui ? undefined : upgradeBlockedText(inspectCard)} onClose={() => setInspectCard(null)} onSell={sellInspected} upgradeLabel={uLabel} canUpgrade={true} onUpgrade={(c: Card) => requestUpgrade(c, true)} />;
      })() : null}
      {upgradeAsk && upgradeInfoOf(upgradeAsk.card) ? (() => {
        const c = upgradeAsk.card;
        const single = upgradeAsk.choosePack ? null : upgradePlan(c, collection, supers);
        const plans = single ? [single] : upgradeGroups(c, collection, supers);
        return (
          <div role="dialog" aria-modal="true" aria-label={"Ascend " + playerOf(c.playerId).name} data-gl-upgrade-dialog="1" onClick={() => setUpgradeAsk(null)} onKeyDown={(e: { key: string }) => { if (e.key === "Escape") setUpgradeAsk(null); }} style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(4,14,24,0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, overflowY: "auto" }}>
            <div onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()} style={{ width: "min(400px, 100%)", maxHeight: "90vh", overflowY: "auto", boxSizing: "border-box", background: "#101f2e", color: "#eef7fb", border: "1px solid rgba(246,209,96,0.5)", borderRadius: 14, padding: 16, fontSize: 13, lineHeight: 1.45 }}>
              <div style={{ fontSize: 18, fontWeight: 900, marginBottom: 8 }}>Ascend {playerOf(c.playerId).name}</div>
              <div style={{ marginBottom: 10 }}>Combine copies of the same player and rarity from the same pack. The copies used are removed and become one card of the next rarity.</div>
              {locked ? <div style={{ marginBottom: 10, color: "#ffe27a" }}>Your collection lock is on. Confirm only if you want to use these cards for Ascension.</div> : null}
              {plans.length === 0 ? <div>You no longer have this card.</div> : null}
              {plans.map((plan) => {
                const ready = plan.count >= plan.need && !plan.blocked;
                const signature = plan.used.map((x) => x.uid).join(",") + "|" + plan.fee;
                const remaining = Math.max(0, plan.count - plan.need);
                return (
                  <div key={sourceOf(plan.sample)} data-gl-upgrade-group={sourceOf(plan.sample)} style={{ padding: "10px 0", borderTop: "1px solid rgba(255,255,255,0.16)" }}>
                    <div style={{ fontWeight: 800 }}>{PB[sourceOf(plan.sample)].name}: {plan.need}× {RB[c.rarity].name} → 1× {RB[plan.to].name}</div>
                    {ready && isChaseCard(plan.result) ? <div style={{ marginTop: 4, color: "#ffe27a" }}>This player's 1/1 is a ★ Chase card and will go into your Chase Binder.</div> : null}
                    {plan.blocked ? <div data-gl-upgrade-blocked="1" style={{ marginTop: 6, color: "#ffe27a" }}>{plan.blocked}</div> : ready ? <>
                      <div>Copies used: {money(sellTotal(plan.used))}</div>
                      <div>Ascended card value: {money(sellVal(plan.result))}</div>
                      <div>Ascension fee: {plan.fee > 0 ? money(plan.fee) : "Free"}</div>
                      <div style={{ marginTop: 4, opacity: 0.85 }}>{remaining === 0 ? "This uses all " + plan.count + " of your " + RB[c.rarity].short + " copies from this pack." : "You will have " + remaining + " " + RB[c.rarity].short + (remaining === 1 ? " copy" : " copies") + " left from this pack."}</div>
                      {balance < plan.fee ? <div style={{ color: "#fca5a5" }}>You need {money(plan.fee - balance)} more for this Ascension.</div> : null}
                      <div style={{ marginTop: 8 }}><Button label={plans.length > 1 ? "Confirm Ascension · " + PB[sourceOf(plan.sample)].name.replace(" Pack", "") : "Confirm Ascension"} variant="primary" disabled={balance < plan.fee} onClick={() => upgradeCard(plan.sample, signature)} /></div>
                    </> : <div>You have {plan.count} of {plan.need} copies needed. Get {plan.need - plan.count} more {RB[c.rarity].short} {plan.need - plan.count === 1 ? "copy" : "copies"} from this pack or trade for this player's card.</div>}
                  </div>
                );
              })}
              <div style={{ marginTop: 6, marginBottom: 12, fontSize: 11, opacity: 0.75 }}>Black Gold /10 is the highest Ascension rarity.</div>
              <Button label="Cancel Ascension" onClick={() => setUpgradeAsk(null)} />
            </div>
          </div>
        );
      })() : null}
      <div ref={tabsRef} className="gl-tabs" role="tablist" aria-label="Sections">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="gl-tab" onClick={() => pickTab(id)}>{label}</button>)}
      </div>
      {(tab === "store") ? (
      <>
      <Section heading="Store">
        <div className="gl-store">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <button type="button" onClick={resetAll} disabled={opening} aria-label="Reset all progress" style={{ appearance: "none", minHeight: 44, padding: "8px 14px", borderRadius: 10, border: "1px solid #ffb4b4", background: "linear-gradient(180deg,#e24b4b,#b91c1c)", color: "#fff", font: "inherit", fontSize: 14, fontWeight: 800, cursor: opening ? "default" : "pointer", opacity: opening ? 0.55 : 1, touchAction: "manipulation" }}>Reset All</button>
              <Toggle label={locked ? "Collection locked" : "Collection unlocked"} value={locked} onChange={(v: boolean) => { setLocked(v); if (v) setConfirmReset(false); }} />
              {locked ? null : <Button label={confirmReset ? "Confirm reset" : "Reset collection"} onClick={resetCollection} disabled={opening} />}
              {confirmReset ? <Button label="Cancel" onClick={() => setConfirmReset(false)} /> : null}
              <span style={{ fontSize: 12, opacity: 0.8 }}>{savedText}</span>
            </div>
          </div>
          {!persistOk && persistReady ? (
            <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, background: "rgba(90,30,0,0.55)", border: "1px solid rgba(255,180,80,0.55)", color: "#ffe9c8", fontSize: 13, lineHeight: 1.4 }}>
              This page couldn't keep a durable save in this browser, which can happen in iPhone Safari. Tap Save at the top right and copy a backup code on the Save Code tab, then paste it into Restore the next time you open the game, or your progress may be lost when you close the page.
            </div>
          ) : null}
          {balance < MIN_PRICE && collection.length === 0 ? <div style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><span style={{ fontSize: 13 }}>You can't afford a pack and have no cards to sell.</span><Button label={"Get " + money(BAILOUT) + " bailout"} variant="primary" onClick={bailout} /></div> : null}
          {(() => { const nx = nextSeasonChange(); return <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 12, background: "rgba(0,0,0,0.22)", border: "1px solid " + SEASON_THEME[seasonOf()].trim, fontSize: 13, lineHeight: 1.4 }}><div style={{ fontWeight: 800, fontStyle: "italic", textTransform: "uppercase" }}>🎟 Season pack · {SEASON_THEME[seasonOf()].name}</div><div style={{ opacity: 0.85, marginTop: 3 }}>Active now ({SEASON_THEME[seasonOf()].range}). Changes to {SEASON_THEME[nx.id].name} on {formatLongDate(nx.at)}. Pulled Season cards stay in your collection after it switches, and only this season's 3 ★ chase 1/1s can be pulled until then. Limited to {seasonLimit} opens per day{rebirth > 0 ? " (15 + " + rebirthSeasonBonus(rebirth) + " from Rebirth " + rebirth + ")" : ""} (resets at midnight).</div></div>; })()}
          {(() => {
            const day = localDay();
            const dc = dailyOf(stats, day);
            const list = dailyChallengesOf(day);
            const doneCount = list.filter((ch) => dc.claimed.includes(ch.id)).length;
            return (
              <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, background: "rgba(246,209,96,0.08)", border: "1px solid rgba(246,209,96,0.4)", fontSize: 13, lineHeight: 1.4 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ fontWeight: 800, color: "#ffe27a" }}>🎯 Daily Challenges · {doneCount}/{list.length}</div>
                  <div style={{ fontSize: 11, opacity: 0.75 }}>Resets at midnight</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                  {list.map((ch) => {
                    const val = Math.min(ch.target, ch.value(dc));
                    const claimed = dc.claimed.includes(ch.id);
                    const ready = !claimed && val >= ch.target;
                    const pct = Math.round((val / ch.target) * 100);
                    return (
                      <div key={ch.id} style={{ padding: "8px 10px", borderRadius: 10, background: "rgba(0,0,0,0.38)", border: "1px solid " + (ready ? "rgba(255,226,122,0.75)" : "rgba(255,255,255,0.12)") }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <div>
                            <div style={{ fontWeight: 800 }}>{ch.name} <span style={{ color: "#ffe27a", fontSize: 12 }}>+{money(ch.reward)}</span></div>
                            <div style={{ fontSize: 11, opacity: 0.8 }}>{ch.desc} ({val}/{ch.target})</div>
                          </div>
                          {claimed ? <span style={{ fontSize: 12, fontWeight: 800, color: "#4ade80" }}>Claimed ✓</span> : ready ? <Button label={"Claim +" + money(ch.reward)} variant="primary" onClick={() => claimDailyChallenge(ch)} /> : <span style={{ fontSize: 11, opacity: 0.65 }}>{pct}%</span>}
                        </div>
                        <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,0.12)", marginTop: 6, overflow: "hidden" }}>
                          <div style={{ width: pct + "%", height: "100%", background: claimed ? "#4ade80" : "linear-gradient(90deg,#ffe27a,#ffc83a)" }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
          <div className="gl-grid3" style={{ marginTop: 16 }}>
            <div className="gl-packcell">
              <button type="button" className={"gl-tile" + (dailyReady ? " gl-sel" : "")} onClick={() => { if (!opening && !busyRef.current && isFreeReady(latestRef.current.meta.daily)) claimDaily(); }} disabled={opening || !dailyReady} aria-label={dailyReady ? "Claim free pack" : "Free pack on cooldown"} style={{ opacity: dailyReady ? 1 : 0.82 }}>
                <div style={{ width: 70, height: 100, borderRadius: 8, margin: "0 auto", background: "linear-gradient(165deg, #05261a 0%, #1fd37a 45%, #0a4a2c 100%)", border: "2px solid #d6ffe9", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#fff", boxShadow: "0 4px 10px rgba(0,0,0,0.35)", flexShrink: 0 }}>
                  <div style={{ fontSize: 8, letterSpacing: 1, fontWeight: 700, opacity: 0.85 }}>{YEAR}</div>
                  <div style={{ margin: "4px 0 3px", height: 34, display: "flex", alignItems: "center" }}><PackEmblem id="free" /></div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#ffe27a" }}>{dailyReady ? "FREE" : <FreeClock until={freeAt} onReady={() => setDayTick((n) => n + 1)} />}</div>
                </div>
                <div className="gl-tile-name">Free Pack</div>
                <div className="gl-blurb">{FREE_PACK.blurb}{meta.dailyN ? " · " + meta.dailyN + " claimed" : ""}</div>
                <div className="gl-tile-price" style={{ color: dailyReady ? "#9effc4" : "#ffe27a" }}>{dailyReady ? "FREE" : <><FreeClock until={freeAt} onReady={() => setDayTick((n) => n + 1)} /> <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.75 }}>cooldown</span></>}</div>
              </button>
              <button type="button" className="gl-odds" onClick={() => { setOddsPack(oddsPack === "free" ? null : "free"); setSelectedPack(null); }}>Odds</button>
            </div>
            {storePacksOf(false).map((pack) => (
              <div key={pack.id} className="gl-packcell">
                <button type="button" className={"gl-tile" + (selectedPack === pack.id ? " gl-sel" : "")} onClick={() => pickPack(pack.id)} style={{ opacity: isPackUnlocked(pack.id, rebirth) ? 1 : 0.78 }}>
                  <PackThumb pack={pack} locked={!isPackUnlocked(pack.id, rebirth)} />
                  <div className="gl-tile-name">{pack.id === "season" ? "Season · " + SEASON_THEME[seasonOf()].name : pack.name}</div>
                  <div className="gl-blurb">{isPackUnlocked(pack.id, rebirth) ? pack.blurb : "Rebirth " + packUnlockAt(pack.id) + " to unlock."}</div>
                  <div className="gl-tile-price">{!isPackUnlocked(pack.id, rebirth) ? <span style={{ color: "#ffe27a" }}>Rebirth {packUnlockAt(pack.id)} to unlock</span> : pack.id === "season" ? <span>{money(packPrice(pack.id))} <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.75 }}>per pack · {seasonLeft}/{seasonLimit} today</span></span> : <span>{money(packPrice(pack.id))} <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.75 }}>per pack</span></span>}</div>
                </button>
                <button type="button" className="gl-odds" onClick={() => { setOddsPack(oddsPack === pack.id ? null : pack.id); setSelectedPack(pack.id); }}>Odds</button>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 20, fontWeight: 800, fontStyle: "italic", textTransform: "uppercase", letterSpacing: 0.8, fontSize: 13 }}>Rebirth Pack</div>
          <div className="gl-grid3" style={{ marginTop: 10 }}>
            {storePacksOf(true).map((pack) => (
              <div key={pack.id} className="gl-packcell">
                <button type="button" className={"gl-tile" + (selectedPack === pack.id ? " gl-sel" : "")} onClick={() => pickPack(pack.id)} style={{ opacity: isPackUnlocked(pack.id, rebirth) ? 1 : 0.78 }}>
                  <PackThumb pack={{ ...pack, hint: rebirth >= 1 ? "Tier " + dynastyTier(rebirth) : "R1" }} locked={!isPackUnlocked(pack.id, rebirth)} />
                  <div className="gl-tile-name">{pack.id === "season" ? "Season · " + SEASON_THEME[seasonOf()].name : pack.name}</div>
                  <div className="gl-blurb" data-gl-dynasty="1">{isPackUnlocked(pack.id, rebirth) ? "Tier " + dynastyTier(rebirth) + " · Rebirth " + rebirth + " · " + dynastyMinOvr(rebirth) + "+ overall " + dynastyPoolName(rebirth) + ". " + pack.blurb : "Rebirth 1 to unlock."}</div>
                  {isPackUnlocked(pack.id, rebirth) ? <div className="gl-blurb" style={{ color: "#ffe27a", fontWeight: 700 }}>Next: Rebirth {rebirth + 1} → Tier {dynastyTier(rebirth + 1)} · {dynastyMinOvr(rebirth + 1)}+ overall · ★ chase odds {formatPct(dynastyTenths(rebirth).super / 10)} → {formatPct(dynastyTenths(rebirth + 1).super / 10)}</div> : null}
                  <div className="gl-tile-price">{!isPackUnlocked(pack.id, rebirth) ? <span style={{ color: "#ffe27a" }}>Rebirth {packUnlockAt(pack.id)} to unlock</span> : pack.id === "season" ? <span>{money(packPrice(pack.id))} <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.75 }}>per pack · {seasonLeft}/{seasonLimit} today</span></span> : <span>{money(packPrice(pack.id))} <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.75 }}>per pack</span></span>}</div>
                </button>
                <button type="button" className="gl-odds" onClick={() => { setOddsPack(oddsPack === pack.id ? null : pack.id); setSelectedPack(pack.id); }}>Odds</button>
              </div>
            ))}
          </div>
          {selected ? (
            <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: "rgba(0,0,0,0.28)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div style={{ fontWeight: 800, fontStyle: "italic", textTransform: "uppercase" }}>{selected.name}</div>
              <div style={{ fontSize: 13, opacity: 0.85, marginTop: 4 }}>{!isPackUnlocked(selected.id, rebirth) ? "Rebirth " + packUnlockAt(selected.id) + " to unlock this pack. Rebirth costs " + money(rebirthCost) + "; you keep leftover coins (at least " + money(START_BAL) + ") and all of your cards." : selected.blurb + " 1 card · " + selected.hint + " · " + money(packPrice(selected.id)) + " per pack (10 packs " + money(packPrice(selected.id) * 10) + ")." + (selected.id === "season" ? " " + seasonLeft + "/" + seasonLimit + " opens today (resets at midnight)." : "")}</div>
              <div style={{ marginTop: 10, fontSize: 13 }}>{!isPackUnlocked(selected.id, rebirth) ? "Rebirth costs " + money(rebirthCost) + ". Pay it to unlock this pack; you keep leftover coins (at least " + money(START_BAL) + ") and all of your cards." : readyPack && readyPack.packId === selected.id ? "Your " + selected.name + " is ready below — tap the sealed pack to open it." : "Tap the tile to get a pack, then rip it below."}</div>
              {selected.id !== "free" ? <ChaseRow packId={selected.id} supers={heldChaseSupers} /> : null}
              {isRebirthPack(selected.id) && isPackUnlocked(selected.id, rebirth) ? <div data-gl-dynasty-info="1" style={{ marginTop: 10, fontSize: 12, lineHeight: 1.45 }}>
                <div><b style={{ color: "#ffe27a" }}>Tier {dynastyTier(rebirth)} · Rebirth {rebirth}</b> · players {dynastyMinOvr(rebirth)}+ overall ({dynastyPoolName(rebirth)}) · ★ Rebirth chase 1/1s unlocked: {unlockedRebirthChases(rebirth).length} of {RB_CHASE.length}</div>
                <div style={{ color: "#ffe27a" }}>At Rebirth {rebirth + 1}: Tier {dynastyTier(rebirth + 1)} · {dynastyMinOvr(rebirth + 1)}+ overall ({dynastyPoolName(rebirth + 1)}) · ★ chase odds {formatPct(chaseSlotPct(DYNASTY_ID))} → {formatPct((dynastyTenths(rebirth + 1).super / 10) * chaseShareOf(DYNASTY_ID, rebirth + 1))}</div>
              </div> : null}
              {selected.id === "boom" ? <div style={{ marginTop: 10, fontSize: 12, opacity: 0.8 }}>A ★ Chase 1/1 here can be any of the {HOME_CHASE_IDS.size} ★ home chase 1/1s or an eligible POTW chase 1/1 (see the Chase Binder in Collection). Seasonal chase cards are only in the Season Pack and the Free Pack.</div> : selected.id === "season" ? <div style={{ marginTop: 10, fontSize: 12, opacity: 0.8 }}>Active season: {SEASON_THEME[seasonOf()].name} ({SEASON_THEME[seasonOf()].range}). Changes to {SEASON_THEME[nextSeasonChange().id].name} on {formatLongDate(nextSeasonChange().at)}. This season's 3 ★ chase 1/1s can be pulled now, along with the 3 ★ POTW chase 1/1s.</div>: null}
              <div data-gl-potw-info="1" style={{ marginTop: 10, fontSize: 12, opacity: 0.8 }}>{potwOddsText(selected.id, false)}</div>
            </div>
          ) : <div style={{ marginTop: 12, fontSize: 13, opacity: 0.8 }}>Tap a pack to select it.</div>}
          {oddsPack ? (
            <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: "#fbf8f1", color: "#1a140c" }}>
              <div style={{ fontWeight: 800, marginBottom: 8 }}>Odds for the {PB[oddsFocus].name}</div>
              {RARITIES.filter((r) => r.id === "super" ? false : r.id === "rauto" ? packTenths(oddsFocus, "rauto") > 0 || (packTenths(oddsFocus, "auto") > 0 && rookieAutoShareOf(oddsFocus) > 0) : packTenths(oddsFocus, r.id) > 0).map((r) => (
                <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "5px 0", borderTop: "1px solid rgba(0,0,0,0.08)", fontSize: 13 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: r.id === "super" ? RAINBOW : (VARIANT[r.id]?.frame ?? r.frame) }} />{r.id === "rauto" ? "Rookie Auto (2026 rookies)" : r.name}</span>
                  <span style={{ fontWeight: 700 }}>{formatOddsPct(r.id === "rauto" ? (packTenths(oddsFocus, "rauto") + packTenths(oddsFocus, "auto") * rookieAutoShareOf(oddsFocus)) / 10 : r.id === "auto" ? (packTenths(oddsFocus, "auto") / 10) * (1 - rookieAutoShareOf(oddsFocus)) : packTenths(oddsFocus, r.id) / 10)}</span>
                </div>
              ))}
              {directRookieAuto(oddsFocus) ? <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>Rookie Autos in this pack are 2026 rookies. Black Gold /10 cards are numbered 01/10 to 10/10.</div> : packTenths(oddsFocus, "auto") > 0 && rookieAutoShareOf(oddsFocus) > 0 ? <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>Rookie Auto replaces {Math.round(rookieAutoRate(oddsFocus) * 100)}% of Autograph pulls when the player is a 2026 rookie. Black Gold /10 cards are numbered 01/10 to 10/10.</div> : null}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "5px 0", borderTop: "1px solid rgba(0,0,0,0.08)", fontSize: 13 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: RAINBOW }} />★ Chase 1/1</span>
                <span style={{ fontWeight: 700 }}>{chaseSlotPct(oddsFocus) === 0 ? (isRebirthPack(oddsFocus) && currentRebirth() < 3 ? "Unlocks at Rebirth 3" : "None") : Number(chaseSlotPct(oddsFocus).toFixed(4)).toString() + "%"}</span>
              </div>
              <div data-gl-chase-values="1" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.45 }}>{oddsFocus === "free" ? "" : "★ Chase 1/1s can be pulled while any remain unpulled. "}Current-player chase 1/1s are worth 7,000–20,000 coins; Legends chase 1/1s are worth 20,000–75,000. Values rise or fall with each player's weekly market change, within those limits.</div>
              <div data-gl-potw-odds="1" style={{ marginTop: 8, fontSize: 12, lineHeight: 1.45 }}>{potwOddsText(oddsFocus, false)}</div>
              <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700 }}>{oddsFocus === "free" ? <>Free · average card value {money(packSellAvg("free"))}</> : <>Price {money(packPrice(oddsFocus))} · average card value {money(packSellAvg(oddsFocus))} ({Math.round((packSellAvg(oddsFocus) / packPrice(oddsFocus)) * 100)}% of price)</>}</div>
              <div style={{ fontSize: 12, marginTop: 8, opacity: 0.75 }}>{isRebirthPack(oddsFocus) ? (() => {
                const dyn = Math.min(10, dynastyTier(rebirth));
                const pool = poolOf(oddsFocus);
                const values = pool.map((pl) => sellVal({ uid: "odds", playerId: pl.id, rarity: "base", packId: oddsFocus, seq: 0, dyn }));
                const ones = pool.map((pl) => { const c: Card = { uid: "odds", playerId: pl.id, rarity: "black", packId: oddsFocus, seq: 0, dyn }; return c; });
                const oneVals = ones.map((c) => sellVal(c));
                return "Chance per pack. Each pack draws from the Dynasty player pool. The cheapest Base card is worth " + money(Math.min(...values)) + ". Black Gold /10 cards are worth " + money(Math.min(...oneVals)) + " to " + money(Math.max(...oneVals)) + ". Values are what the cards sell for now, including any active Coin Boost. Cards pulled before version 2.64.00 keep their previous pricing.";
              })() : oddsFocus === "free" ? "Chance per pack. The Free Pack can pull any card obtainable in Standard, Rising Stars, Stars, Legends, and the current Season pack, including inserts, green Player of the Week cards, the 3 ★ POTW chase 1/1s, and this season's 3 ★ chase 1/1s. It cannot pull Boom or Bust cards. Mostly Base and Silver. Rookie Phenoms are a 0.01% sliver here (they mainly drop in Rising Stars). Card values match the source pack. Owned chase 1/1s cannot be pulled again." : <>Chance per pack. The cheapest card in this pack is worth {money(Math.min(...poolOf(oddsFocus).map((p) => previewSell(p, oddsFocus === "potw" ? "silver" : "base", oddsFocus))))}{oddsFocus === "potw" ? "." : " and every Black Gold /10 is worth at least " + money(Math.min(...poolOf(oddsFocus).map((p) => previewSell(p, "black", oddsFocus)))) + "."} Card values swing widely: most pulls are worth less than the pack, and a rare hit is worth far more. {oddsFocus === "standard" ? "The Standard pack draws from every player in the set. Green Player of the Week cards drop here at " + formatPct(packTenths("standard", "potw") / 10) + ". The rarity list above shows this pack's chances." : oddsFocus === "potw" ? "Silver cards come from every player in the set; Player of the Week cards come from this season's weekly award winners. A small share of pulls are ★ Chase 1/1s. Player of the Week cards drop at " + formatPct(packTenths("potw", "potw") / 10) + "." : oddsFocus === "boom" ? "Boom or Bust draws from every player in the set. Base is the Bust, worth only a few coins. An Autograph or ★ Chase 1/1 is the Boom: every Auto is worth at least " + money(Math.min(...poolOf("boom").map((p) => previewSell(p, "auto", "boom")))) + ". Green Player of the Week cards drop here at " + formatPct(packTenths("boom", "potw") / 10) + "." : oddsFocus === "season" ? "The Season pack draws from this season's themed player list. Base cards drop at " + formatPct(packTenths("season", "base") / 10) + ". Its three seasonal ★ chase 1/1s are unique to this season and cannot be pulled after the season changes (cards you already pulled stay in your binder). Green Player of the Week cards drop here at " + formatPct(packTenths("season", "potw") / 10) + "." : "Each pack draws only from its own player pool, never shared with the other packs, except Rookie Phenoms, which are always the top young Rising Stars players. Rising Stars has a " + formatPct(packTenths("rookie", "phenom") / 10) + " shot at a Rookie Phenom; this pack has a " + formatPct(packTenths(oddsFocus, "phenom") / 10) + " shot. The Stars pack has a " + formatPct(packTenths("stars", "kings") / 10) + " shot at Gridiron Kings and a " + formatPct(packTenths("stars", "walls") / 10) + " shot at Defensive Walls. Green Player of the Week cards drop here at " + formatPct(packTenths(oddsFocus, "potw") / 10) + "."}</>}</div>
            </div>
          ) : null}
        </div>
      </Section>

      <Section heading="The rip">
        <div ref={ripRef} data-gl-stage={stage} className="gl-rip" style={{ animation: shake }}>
          {stage === "tearing" || (stage === "idle" && readyPack) ? (
            <>
              <PackArt tearing={stage === "tearing"} packId={readyPack?.packId ?? packId} charged={tearHot && stage === "tearing"} disabled={opening || !packReady} short={!canBuy1 && packReady} onOpen={() => startOpen()} />
              {stage === "idle" ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                    <Button label={"Open pack · " + money(packPrice(curPack.id))} variant="primary" onClick={() => startOpen()} disabled={!canBuy1} />
                    {curPack.id !== "free" && multiUnlocked ? <Button label={"Open " + qty + " at once · " + money(packPrice(curPack.id) * qty)} onClick={() => openMany(qty)} disabled={!canBuyN} /> : null}
                  </div>
                  {curPack.id !== "free" && !multiUnlocked ? <Text>Open 500 packs to unlock: {Math.min(totalPacks, MULTI_UNLOCK)}/{MULTI_UNLOCK}</Text> : null}
                  {curPack.id !== "free" && multiUnlocked ? <div style={{ width: "min(260px, 90%)", marginTop: 2 }}><Select label="Packs at once" options={Array.from({ length: Math.max(1, maxOpenQty) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} value={String(qty)} onChange={(v: string) => setOpenQty(Number(v))} /></div> : null}
                  {!isPackUnlocked(curPack.id, rebirth) ? <Text>Rebirth {packUnlockAt(curPack.id)} to unlock the {curPack.name}.</Text> : curPack.id === "season" && seasonLeft <= 0 ? <Text>The Season pack is limited to {seasonLimit} opens per day. You are at {seasonLimit}/{seasonLimit} today. It resets at midnight.</Text> : !canBuy1 ? <Text>Not enough funds — a {curPack.name} costs {money(packPrice(curPack.id))} and you have {money(balance)}. Sell cards from your binder to get more.</Text> : multiUnlocked && !canBuyN && curPack.id !== "free" ? <Text>{curPack.id === "season" && seasonLeft < qty ? "Season opens left today: " + seasonLeft + "/" + seasonLimit + ". Choose a smaller number, or wait until midnight." : "Not enough funds to open " + qty + " — that costs " + money(packPrice(curPack.id) * qty) + " and you have " + money(balance) + "."}</Text> : null}
                </div>
              ) : null}
            </>
          ) : stage === "idle" ? <Text>Pick a pack from the Store to start a rip. Your binder is saved on this device.</Text> : null}

          {stage === "reveal" && reveal ? (
            <div className="gl-reveal" style={{ minHeight: 420, padding: "28px 8px 20px" }}>
              <Backdrop r={reveal.rarity} charged={chargeUid === reveal.uid} burst={!!fx} token={fx?.token ?? 1} />
              <div style={{ position: "relative", zIndex: 2, display: "flex", justifyContent: "center" }}>
                <div style={{ width: "min(78%, 240px)" }}><FlipCard card={reveal} onFlip={flipNow} charged={chargeUid === reveal.uid} burst={burstUid === reveal.uid} /></div>
              </div>
              {fx && (fx.rarity === "auto" || fx.rarity === "super" || fx.rarity === "potw" || isIns(fx.rarity)) ? (
                <div aria-live="polite" style={{ position: "relative", zIndex: 5, margin: "14px auto 0", width: "min(92%, 320px)", textAlign: "center", padding: fx.boom || fx.rarity === "super" ? 12 : "9px 12px", borderRadius: 12, pointerEvents: "none", fontFamily: theme.font.family, fontWeight: 800, letterSpacing: 1.4, fontSize: fx.boom ? 32 : fx.rarity === "super" ? 26 : 18, lineHeight: 1.1, color: "#fff", textShadow: "0 2px 8px rgba(0,0,0,0.45)", background: fx.boom ? "linear-gradient(90deg, #4a0000, #ff3b1f, #ffb000, #ff3b1f, #4a0000)" : fx.rarity === "super" ? "linear-gradient(90deg, #ff4d6d, #ffb000, #3dff8a, #3dc6ff, #c44dff)" : isIns(fx.rarity) ? "linear-gradient(90deg, rgba(0,0,0,0.4), " + RB[fx.rarity].frame + ", rgba(0,0,0,0.4))" : fx.rarity === "potw" ? "linear-gradient(90deg, #0b6b3a, #1fd37a, #0b6b3a)" : "linear-gradient(90deg, #0b5c4a, #1fa88a, #0b5c4a)", animation: "glBannerIn " + sp("0.55s", "0.35s") + " ease both" }}>
                  {fx.boom ? <>💥 BOOM! 💥<div style={{ fontSize: 13, letterSpacing: 2, marginTop: 4 }}>{reveal && isChaseCard(reveal) ? "★ CHASE 1 OF 1 ★" : fx.rarity === "super" ? "1 OF 1" : "AUTOGRAPH"}</div></> : fx.rarity === "super" ? (reveal && isChaseCard(reveal) ? "★ CHASE 1 OF 1! ★" : "1 OF 1!") : fx.rarity === "potw" ? "PLAYER OF THE WEEK!" : isIns(fx.rarity) ? RB[fx.rarity].name.toUpperCase() + "!" : "AUTOGRAPH!"}
                </div>
              ) : null}
              {reveal.flipped && isBust(reveal) ? <div style={{ position: "relative", zIndex: 2, textAlign: "center", marginTop: 6, fontSize: 11, fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", opacity: 0.5 }}>Bust</div> : null}
              {reveal.flipped ? <div style={{ position: "relative", zIndex: 2, textAlign: "center", marginTop: 8, fontSize: 12, fontWeight: 600, color: theme.text.secondary }}>Value {money(sellVal(reveal))}<MarketTag card={reveal} /> · {chanceText(reveal)}</div> : null}
              <div style={{ position: "relative", zIndex: 2, display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12, justifyContent: "center" }}>
                {reveal.flipped ? <div style={{ display: "flex", gap: 8, justifyContent: "center", width: "100%", flexWrap: "wrap" }}><Button label="✓ Keep" variant="primary" onClick={keepRevealed} /><Button label={(confirmSell === "rev" ? "Confirm sell · " : "Sell · ") + money(sellVal(reveal)) + (cardMarketTag(reveal) ? " " + cardMarketTag(reveal) : "")} onClick={() => { if (confirmSell !== "rev") { setConfirmSell("rev"); return; } sellRevealed(); }} /></div> : null}
                {packId !== "free" ? <Button label="Open another" onClick={() => backToStore(true)} disabled={opening} /> : null}
                <Button label="Back to store" onClick={() => backToStore(false)} disabled={opening} />
              </div>
            </div>
          ) : null}

          {stage === "multi" ? (
            <div className="gl-reveal" style={{ padding: "16px 6px 8px" }}>
              {multiTop ? <Backdrop r={multiTop} charged={false} burst={!!fx} token={fx?.token ?? 1} /> : null}
              <div style={{ position: "relative", zIndex: 2 }}>
                <Text>{PB[packId].name} · {multiN} packs opened · {multi.length === 0 ? "no cards" : multi.length + (multi.length === 1 ? " card" : " cards")} in this batch{kept.length ? " · " + kept.length + " kept ✓" : ""}{multiN > multi.length ? " · " + (multiN - multi.length) + " sold" : ""}. Keep or sell each card now — it is saved right away. Tap any card to enlarge and flip it.</Text>
                <div className="gl-cards" style={{ marginTop: 8 }}>
                  {multi.map((c) => <div key={c.uid} style={{ animation: RB[c.rarity].rank >= 3 ? "glGlowPulse 1.6s ease-in-out 2" : undefined }}><MiniCard card={c} onInspect={setInspectCard} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <button type="button" className="gl-sell" disabled={kept.includes(c.uid)} style={{ background: "#1f9d55", color: "#ffffff", opacity: kept.includes(c.uid) ? 0.7 : 1 }} onClick={() => keepOne(c)}>{kept.includes(c.uid) ? "Kept ✓" : "✓ Keep"}</button>
                      <button type="button" className="gl-sell" onClick={() => sellCards([c])}>Sell {money(sellVal(c))}<MarketTag card={c} /></button>
                    </div>
                  </div>)}
                </div>
                <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 10, textAlign: "center", fontWeight: 800, letterSpacing: 0.3, fontFamily: theme.font.family, color: multi.some(isChaseCard) ? "#2b1a02" : "#1a140c", background: multi.some(isChaseCard) ? "linear-gradient(90deg, #ff4d6d, #ffb000, #3dff8a)" : "rgba(255,255,255,0.86)", border: "1px solid rgba(0,0,0,0.12)" }}>{multi.filter(isChaseCard).length ? "★ CHASE PULLED: " + multi.filter(isChaseCard).map((c) => playerOf(c.playerId).name).join(", ") : "No chase cards this time"}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12, justifyContent: "center" }}>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center", width: "100%", flexWrap: "wrap" }}>
                    <Button label="✓ Keep all" variant="primary" onClick={keepAll} disabled={multi.length === 0} />
                    <Button label={confirmSell === "all" ? "Confirm sell all · " + money(multiTotal) : "Sell all · " + money(multiTotal)} onClick={() => { if (confirmSell !== "all") { setConfirmSell("all"); return; } sellAllMulti(); }} disabled={multi.length === 0} />
                  </div>
                  {packId !== "free" ? <Button label="Open another" onClick={() => backToStore(true)} /> : null}
                  <Button label="Back to store" onClick={() => backToStore(false)} />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {dalShown > 0 ? (
          <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 10, textAlign: "center", background: "linear-gradient(90deg, #041E42, #1a3a6a, #041E42)", color: "#e8eef6", fontWeight: 700, letterSpacing: 0.4, animation: "glBannerIn 0.5s ease both", fontFamily: theme.font.family }}>
            How 'bout them Cowboys! {dalShown > 1 ? dalShown + " Dallas cards in the pack." : cowboyCard ? playerOf(cowboyCard.playerId).name + " lands in the pack." : "A Dallas card lands in the pack."}
          </div>
        ) : null}
      </Section>
      </>
      ) : null}

      {(tab === "shop") ? (
      <Section heading="Coin Shop">
        <div className="gl-store">
          <Text>Spend coins on boosts. Active boosts stay on this save and show remaining uses below.</Text>
          {boosts.luckPacks > 0 || boosts.chasePacks > 0 || boosts.coinSells > 0 || boosts.freeSkips > 0 || (boosts.seasonBonus > 0 && boosts.seasonBonusDay === localDay()) ? (
            <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 10, background: "rgba(255,226,122,0.16)", border: "1px solid rgba(255,226,122,0.35)", fontSize: 13, fontWeight: 700, lineHeight: 1.45 }}>
              Active: {[boosts.luckPacks > 0 ? "Luck Boost " + boosts.luckPacks + " pack" + (boosts.luckPacks === 1 ? "" : "s") + " left" : "", boosts.chasePacks > 0 ? "Chase Boost " + boosts.chasePacks + " pack" + (boosts.chasePacks === 1 ? "" : "s") + " left" : "", boosts.coinSells > 0 ? "Coin Boost +25% (" + boosts.coinSells + " sell" + (boosts.coinSells === 1 ? "" : "s") + " left)" : "", boosts.freeSkips > 0 ? "Cooldown Skip ×" + boosts.freeSkips : "", boosts.seasonBonus > 0 && boosts.seasonBonusDay === localDay() ? "Extra Season opens +" + boosts.seasonBonus + " today" : ""].filter(Boolean).join(" · ")}
            </div>
          ) : <div style={{ marginTop: 6, fontSize: 13, opacity: 0.8 }}>No boosts active.</div>}
          <div className="gl-grid3" style={{ marginTop: 10 }}>
            {SHOP.map((item) => {
              const held = shopHeld(item.id, boosts);
              const capped = held >= SHOP_CAP[item.id];
              const can = !capped && balance >= item.price;
              return (
                <div key={item.id} className="gl-packcell" style={{ padding: 10, borderRadius: 12, background: "rgba(0,0,0,0.28)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <div className="gl-tile-name">{item.name}</div>
                  <div className="gl-blurb">{item.blurb}{held > 0 ? " · " + held + " active" : ""}</div>
                  <div className="gl-tile-price">{money(item.price)}</div>
                  <div style={{ marginTop: 8 }}><Button label={capped ? "At cap" : can ? "Buy · " + money(item.price) : "Need " + money(item.price)} variant="primary" onClick={() => buyShop(item)} disabled={!can} /></div>
                </div>
              );
            })}
          </div>
        </div>
      </Section>
      ) : null}

      {(tab === "savecode") ? (
      <>
      <Section heading="Rebirth">
          <div data-gl-rebirth="1" style={{ marginTop: 0, padding: "10px 12px", borderRadius: 12, background: "rgba(40,16,70,0.45)", border: "1px solid rgba(226,200,255,0.4)", fontSize: 13, lineHeight: 1.4 }}>
            <div style={{ fontWeight: 800 }}>Rebirth {rebirth}</div>
            <div style={{ opacity: 0.85, marginTop: 3 }}>Rebirth costs {money(rebirthCost)} from your balance. You keep any coins left over, and never drop below {money(START_BAL)}. All cards stay in your binder. {nextRebirthUnlocks.length ? "Unlocks: " + nextRebirthUnlocks.map((id) => PB[id].name.replace(" Pack", "")).join(", ") + "." : "More Rebirths keep improving your perks and the Dynasty Pack."}{rebirth < DOUBLE_REBIRTH_MAX ? (ownedRebirthChaseCount(collection) === RB_CHASE.length ? (nextRebirth === rebirth + 2 ? " Own all Rebirth chase cards: this rebirth jumps +2." : " Own all Rebirth chase cards: this rebirth goes +1 to Rebirth 10, the highest Dynasty tier.") : " Own all Rebirth chase cards to jump +2 (" + ownedRebirthChaseCount(collection) + "/" + RB_CHASE.length + " owned).") : ""}</div>
            <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}><Button label={confirmRebirth ? "Confirm Rebirth → " + nextRebirth + " · pay " + money(rebirthCost) + ", keep leftover (min " + money(START_BAL) + "), cards kept" : "Rebirth · " + money(rebirthCost)} variant="primary" onClick={doRebirth} disabled={opening || !canRebirth} />{confirmRebirth ? <Button label="Cancel" onClick={() => setConfirmRebirth(false)} /> : null}{!canRebirth ? <span style={{ fontSize: 12, opacity: 0.75 }}>Need {money(rebirthShort)} coins</span> : null}</div>
            {(() => {
              const nx = nextRebirth;
              const dyn = (n: number): string => n < 1 ? "Locked (unlocks at Rebirth 1)" : "Tier " + dynastyTier(n) + " · " + dynastyMinOvr(n) + "+ overall " + dynastyPoolName(n) + " · ★ chase odds " + formatPct(dynastyTenths(n).super / 10);
              const rows: [string, string, string][] = [
                ["Free Pack cooldown", cooldownText(freeCooldownMs(rebirth)), cooldownText(freeCooldownMs(nx))],
                ["Season Packs per day", String(SEASON_DAILY_LIMIT + rebirthSeasonBonus(rebirth)), String(SEASON_DAILY_LIMIT + rebirthSeasonBonus(nx))],
                ["Dynasty Pack", dyn(rebirth), dyn(nx)],
              ];
              const cell: CSSProperties = { padding: "4px 6px", borderTop: "1px solid rgba(226,200,255,0.18)", fontSize: 12 };
              return (
                <div data-gl-rebirth-perks="1" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 10, background: "rgba(0,0,0,0.28)", border: "1px solid rgba(255,226,122,0.35)" }}>
                  <div style={{ fontWeight: 800, color: "#ffe27a" }}>✨ Rebirth perks</div>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 1fr)", gap: 0, marginTop: 6 }}>
                    <div style={{ ...cell, borderTop: "none", fontWeight: 800, opacity: 0.8 }}>Perk</div>
                    <div style={{ ...cell, borderTop: "none", fontWeight: 800, opacity: 0.8 }}>Now (Rebirth {rebirth})</div>
                    <div style={{ ...cell, borderTop: "none", fontWeight: 800, color: "#ffe27a" }}>Rebirth {nx}</div>
                    {rows.map(([a, b, c]) => [
                      <div key={a + "a"} style={{ ...cell, fontWeight: 700 }}>{a}</div>,
                      <div key={a + "b"} style={cell}>{b}</div>,
                      <div key={a + "c"} style={{ ...cell, color: "#ffe27a" }}>{c}</div>,
                    ])}
                  </div>
                  <div style={{ marginTop: 8, fontSize: 12 }}><b style={{ color: "#ffe27a" }}>🎁 Rebirth {nx === rebirth + 2 ? (rebirth + 1) + " + " + nx : nx} bundle{nx === rebirth + 2 ? "s" : ""}:</b> {bundleText(nextRebirthBundle)}. Boosts stack on top of any you already have.</div>
                  <div style={{ marginTop: 4, fontSize: 11, opacity: 0.75 }}>Perks are permanent and grow with every Rebirth. The Free Pack cooldown stops at 2:00, and the Dynasty Pack reaches its best odds at Rebirth 10.</div>
                </div>
              );
            })()}
          </div>
      </Section>
      <Section heading="Save Code">

        <Text>Copy your save code to keep a backup or move your progress to another device. To load a backup, paste its code below and tap Restore from code. You'll be asked to confirm before anything is replaced.</Text>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <Button label="Copy backup code" variant="primary" onClick={() => copyBackup()} />
          {typeof navigator !== "undefined" && typeof navigator.share === "function" ? <Button label="Share / save backup" onClick={shareBackup} /> : null}
          <span style={{ fontSize: 12, opacity: 0.8 }}>{savedText}</span>
        </div>
        {backupCode ? (
          <div>
            <Text>Backup code. If it didn't copy, tap the box and copy it yourself, then paste it into Restore on any device.</Text>
            <textarea ref={codeRef} readOnly value={backupCode} onFocus={() => codeRef.current?.select()} onClick={() => codeRef.current?.select()} rows={4} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" style={{ width: "100%", boxSizing: "border-box", fontFamily: theme.font.mono, fontSize: 11, padding: 8, borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.primary }} />
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Restore from backup code</div>
            <textarea value={restoreText} onChange={(e) => setRestoreText(e.target.value)} placeholder="Paste a code starting with GL2:" rows={3} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" style={{ width: "100%", boxSizing: "border-box", fontFamily: theme.font.mono, fontSize: 11, padding: 8, borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.primary }} />
          </div>
          <Button label="Restore from code" onClick={startRestore} disabled={!restoreText.trim()} />
        </div>
        {pendingRestore ? (
          <Callout tone="warning" lead="Replace your collection?">
            <div>This replaces your current collection ({collection.length} cards, {money(balance)}) with the backup ({pendingRestore.collection.length} cards, {money(pendingRestore.balance)}). Copy a backup code first if you may want the current one back.</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              <Button label="Confirm restore" variant="primary" onClick={() => applyRestore(pendingRestore)} />
              <Button label="Cancel" onClick={() => setPendingRestore(null)} />
            </div>
          </Callout>
        ) : null}
      </Section>
      </>
      ) : null}
      {(tab === "collection" || tab === "stats") ? (
      <Section heading={tab === "stats" ? "Stats" : "Collection"}>
        {tab === "collection" ? (
        <div className="gl-ach-slide" role="tablist" aria-label="Binder view">
          <button type="button" role="tab" aria-selected={binderView === "mine"} className="gl-ach-btn" onClick={() => setBinderView("mine")}>My Binder</button>
          <button type="button" role="tab" aria-selected={binderView === "chase"} className="gl-ach-btn" onClick={() => setBinderView("chase")}>★ Chase Binder ({ownedChaseCards.length})</button>
        </div>
        ) : null}
        {tab === "collection" && binderView === "chase" ? (
        <div data-gl-chase-binder="1">
        <div style={{ fontSize: 18, fontStyle: "italic", fontWeight: 900, letterSpacing: 0.4, textTransform: "uppercase", color: "#ffe27a", margin: "4px 0 8px" }}>★ Chase Binder</div>
        <Text>The ★ chase 1/1s you own right now, grouped by the pack they belong to, including chase cards from past seasons. Tap a card to enlarge it, or sell it with the Sell button (chase cards ask you to confirm). Chase cards you sell leave this binder.</Text>
        {ownedChaseCards.length === 0 ? (
          <div style={{ padding: "14px 16px", borderRadius: 12, background: "rgba(246,209,96,0.07)", border: "1px solid rgba(246,209,96,0.38)", fontSize: 13, lineHeight: 1.45 }}>No chase cards yet. Pull one from a pack to see it here.</div>
        ) : (
        <>
        <Metrics metrics={ownedChaseGroups.map((g) => ({ value: String(g.cards.length), label: g.label, detail: g.detail }))} />
        {ownedChaseGroups.map((g) => (
          <div key={g.key} style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6, textAlign: "center" }}>★ Chase 1/1s · {g.title}</div>
            <div className="gl-cards">
              {g.stacks.map((st) => <MiniCard key={st.card.playerId + "|" + st.card.rarity} upgrade={collectionUpgradeButton(st.card, st.count)} card={st.card} count={st.count} onInspect={setInspectCard} onQuickSell={() => quickSellOne(st.card)} quickConfirm={quickSellAsk === st.card.playerId + "|" + st.card.rarity} onQuickCancel={() => setQuickSellAsk("")} />)}
            </div>
          </div>
        ))}
        </>
        )}
        </div>
        ) : (
        <>
        {tab === "stats" ? (
        <>
        <Text>Your records, Rebirth progress, and collection stats.</Text>
        <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }} data-market={marketAsOf}>Market updated {fmtMarketDate(liveMarket.asOf)}{liveMarket.week ? " · NFL week " + liveMarket.week : ""} · <span style={{ color: "#1f9d55", fontWeight: 800 }}>▲</span>/<span style={{ color: "#d64545", fontWeight: 800 }}>▼</span> show the change since the last update. Legends move every few days.</div>
        <div style={{ margin: "8px 0 14px", padding: "12px 14px", borderRadius: 12, background: "rgba(40,16,70,0.35)", border: "1px solid rgba(226,200,255,0.35)" }}>
          <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>Records & Rebirth</div>
          <Metrics metrics={[
            { value: bestPull ? money(shownBestPull) : "—", label: "Best Pull", detail: bestPull ? bestPull.name + " · " + RB[bestPull.rarity].name + " · " + packOf(bestPull.packId).name.replace(" Pack", "") + (bestPull.date ? " · " + bestPull.date : "") : "Open a pack to set your first best pull" },
            { value: money(Math.max(bestCollection, binderValue)), label: "Best Collection", detail: "Peak binder value · now " + money(binderValue) },
            { value: String(rebirth), label: "Rebirths", detail: "Next costs " + money(rebirthCost) + (canRebirth ? " · ready" : "") },
          ]} />
        </div>
        </>
        ) : null}
        {tab === "collection" ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", margin: "4px 0 10px" }}>
          <span style={{ fontSize: 12, color: theme.text.secondary }}>{savedText}</span>
          <Toggle label={locked ? "Collection locked" : "Collection unlocked"} value={locked} onChange={(v: boolean) => { setLocked(v); if (v) setConfirmReset(false); }} />
          <button type="button" onClick={resetAll} disabled={opening} aria-label="Reset all progress" style={{ appearance: "none", minHeight: 44, padding: "8px 14px", borderRadius: 10, border: "1px solid #ffb4b4", background: "linear-gradient(180deg,#e24b4b,#b91c1c)", color: "#fff", font: "inherit", fontSize: 14, fontWeight: 800, cursor: opening ? "default" : "pointer", opacity: opening ? 0.55 : 1, touchAction: "manipulation" }}>Reset All</button>
        </div>
        ) : null}
        {tab === "stats" ? (
        <>
        <Metrics metrics={[
          { value: String(totalPacks), label: "Packs opened", detail: packMix },
          { value: String(totalPulled), label: "Cards pulled", detail: collection.length + " in binder worth " + money(binderValue) + " · " + uniquePlayers + " unique" },
          { value: best ? RB[best.rarity].short : "—", label: "Top card in binder", detail: best ? RB[best.rarity].name + " · " + playerOf(best.playerId).name + " · " + cardOvr(best) + " OVR" : "—" },
          { value: avgOvr, label: "Avg rating per pull", detail: collection.length === 0 ? "No cards yet" : "OVR across " + collection.length + " cards in binder" },
          { value: money(balance), label: "Balance", detail: "Coins" },
        ]} />
        {ovrRows.length > 0 ? (
          <>
            <Text>Average rating per pull by pack (the pack each card came from; cards still in your binder, sold ones are not counted).</Text>
            <Table columns={["Pack", "Cards", "Avg rating"]} rows={[["All packs", String(collection.length), avgOvr]].concat(ovrRows)} align={["start", "end", "end"]} />
          </>
        ) : null}
        {totalPulled > 0 || collection.length > 0 ? (
          <>
            <Select label="Stats pack" options={packOptions} value={packOptions.some((o) => o.value === packFilter) ? packFilter : "ALL"} onChange={(v: string) => setPackFilter(parsePackFilter(v))} />
            <Text>Observed rarity rates versus what the odds predicted for {packFilter === "ALL" ? "the mix of packs you opened" : "the " + PB[packFilter as PackId].name + " packs you opened"}.</Text>
            <Table columns={["Rarity", "Expected %", "Expected count", "Pulled", "Observed %"]} rows={rateRows} align={["start", "end", "end", "end", "end"]} />
          </>
        ) : <Text>Open a pack in the Store to start tracking your stats.</Text>}
        <PulledRarities count={pulledOf} chases={ownedChaseCards.filter((c) => packFilter === "ALL" || c.packId === packFilter).length} />
        </>
        ) : null}
        {tab === "collection" ? (
        <>
            {(() => {
              const stacks = new Map<string, UpgradePlan>();
              for (const c of collection) {
                const k = c.playerId + "|" + c.rarity + "|" + sourceOf(c);
                if (stacks.has(k) || !upgradeInfoOf(c)) continue;
                const plan = upgradePlan(c, collection, supers);
                if (plan) stacks.set(k, plan);
              }
              const blockedOnes = Array.from(stacks.values()).filter((u) => u.count >= u.need && u.blocked);
              const ready = Array.from(stacks.values()).filter((u) => u.count >= u.need && !u.blocked).sort((a, b) => cardVal(b.result) - cardVal(a.result));
              return (
                <div id="gl-card-upgrades" data-gl-ascension-highlight={ascensionHi ? "1" : undefined} style={{ margin: "10px 0 14px", padding: "10px 12px", borderRadius: 12, background: "rgba(246,209,96,0.07)", border: "1px solid rgba(246,209,96,0.38)", scrollMarginTop: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#ffe27a" }}>⬆️ Ascension ({ready.length} ready)</div>
                  <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>Combine copies of the same player and rarity from the same pack: 2× Base → 1× Silver, 2× Silver → 1× Holo/Prizm, 2× Holo/Prizm → 1× Gold, 2× Gold → 1× Mosaic, 2× Mosaic → 1× Autograph, 2× Autograph → 1× Patch Auto, 2× Patch Auto → 1× Black Gold /10. Use the Ascend button under a card with duplicates or in the list below. Black Gold /10 is the highest Ascension rarity. Chase cards, legacy cards and special inserts can't ascend. If the ascended card would be worth more than the copies used, you pay a fee.</div>
                  {ready.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                      {ready.slice(0, 8).map((u) => {
                        const pl = playerOf(u.sample.playerId);
                        return (
                          <div key={u.sample.playerId + "|" + u.sample.rarity + "|" + sourceOf(u.sample)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 9px", borderRadius: 9, background: "rgba(0,0,0,0.38)", border: "1px solid rgba(255,255,255,0.12)", fontSize: 12 }}>
                            <div>
                              <div style={{ fontWeight: 800 }}>{pl.name} <span style={{ opacity: 0.75, fontWeight: 600 }}>({PB[sourceOf(u.sample)].name.replace(" Pack", "")})</span></div>
                              <div style={{ fontSize: 11, opacity: 0.85 }}>{u.need}× {RB[u.sample.rarity].short} (have {u.count}) → 1× {RB[u.to].name} · worth {money(sellVal(u.result))}{u.fee > 0 ? " · fee " + money(u.fee) : " · Free"}</div>
                            </div>
                            <Button label={u.fee > 0 ? "Ascend · " + money(u.fee) : "Ascend"} variant="primary" onClick={() => requestUpgrade(u.sample)} />
                          </div>
                        );
                      })}
                      {ready.length > 8 ? <div style={{ fontSize: 11, opacity: 0.7 }}>Showing top 8 ready ascensions. Every other eligible card with duplicates has an Ascend button under it.</div> : null}
                    </div>
                  ) : null}
                  {blockedOnes.length > 0 ? (
                    <div data-gl-ascension-blocked="1" style={{ marginTop: 8, fontSize: 11, lineHeight: 1.4, color: "#ffe27a" }}>
                      {Array.from(new Set(blockedOnes.map((u) => u.blocked as string))).slice(0, 8).map((msg) => <div key={msg}>{msg}</div>)}
                    </div>
                  ) : null}
                  {ready.length === 0 ? <div data-gl-ascension-empty="1" style={{ marginTop: 8, fontSize: 12, opacity: 0.85 }}>No Ascensions ready yet. Collect more copies of the same player and rarity from the same pack to ascend a card.</div> : null}
                </div>
              );
            })()}
        {totalPulled > 0 || collection.length > 0 ? (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 12, alignItems: "flex-end" }}>
              <Input label="Search" value={query} onChange={setQuery} placeholder="Player name" />
              <Select label="Team" options={[{ value: "ALL", label: "All teams" }, ...TEAMS.map((t) => ({ value: t.abbr, label: t.name }))]} value={TEAMS.some((t) => t.abbr === teamFilter) || teamFilter === "ALL" ? teamFilter : "ALL"} onChange={(v: string) => setTeamFilter(parseTeamFilter(v))} />
              <Select label="Rarity" options={[{ value: "ALL", label: "All rarities" }, ...RARITIES.filter((r) => r.id !== "super" || collection.some((c) => c.rarity === "super")).map((r) => ({ value: r.id, label: r.id === "super" ? (collection.some((c) => c.rarity === "super" && !isChaseCard(c)) ? (collection.some((c) => isChaseCard(c)) ? "★ Chase 1/1 and legacy cards" : "Legacy cards") : "★ Chase 1/1") : r.name }))]} value={isRarity(rarityFilter) || rarityFilter === "ALL" ? rarityFilter : "ALL"} onChange={(v: string) => setRarityFilter(parseRarityFilter(v))} />
              <Select label="Pack" options={packOptions} value={packOptions.some((o) => o.value === packFilter) ? packFilter : "ALL"} onChange={(v: string) => setPackFilter(parsePackFilter(v))} />
              <Select label="Sort" options={[{ value: "valueHi", label: "Value: high to low" }, { value: "valueLo", label: "Value: low to high" }, { value: "rarity", label: "Rarity" }, { value: "rating", label: "Rating" }, { value: "newest", label: "Newest" }, { value: "name", label: "Name" }, { value: "team", label: "Team" }, { value: "pos", label: "Position" }, { value: "pack", label: "Pack" }, { value: "count", label: "Most duplicates" }]} value={sortKey} onChange={setSortKey} />
              <Button label={sortAsc ? "Ascending" : "Descending"} onClick={() => setSortAsc((v) => !v)} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12, alignItems: "center" }}>
              <Button label={confirmSell === "dup" ? "Confirm: sell " + dupList.length + " duplicates for " + money(dupTotal) : "Sell all duplicates (" + money(dupTotal) + ")"} disabled={dupList.length === 0} onClick={() => { if (confirmSell !== "dup") { setConfirmSell("dup"); return; } sellCards(dupList); }} />
              <Button label={confirmSell === "base" ? "Confirm: sell " + baseList.length + " Base cards for " + money(baseTotal) : "Sell all Base (" + money(baseTotal) + ")"} disabled={baseList.length === 0} onClick={() => { if (confirmSell !== "base") { setConfirmSell("base"); return; } sellCards(baseList); }} />
              {confirmSell === "dup" || confirmSell === "base" ? <Button label="Cancel" onClick={() => setConfirmSell("")} /> : null}
            </div>
            {binder.length === 0 ? <Text>No cards match those filters or search.</Text> : (
              <div className="gl-cards">
                {binder.map((e) => <MiniCard key={e.card.playerId + e.card.rarity} upgrade={collectionUpgradeButton(e.card, e.count)} card={e.card} count={e.count} onInspect={setInspectCard} onQuickSell={() => quickSellOne(e.card)} quickConfirm={quickSellAsk === e.card.playerId + "|" + e.card.rarity} onQuickCancel={() => setQuickSellAsk("")} />)}
              </div>
            )}
            {shownList.length > 0 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 16 }}>
                <Button label={confirmSell === "shown" ? "Confirm: sell " + shownList.length + " cards for " + money(shownTotal) : (filtersOn ? "Sell all shown · " : "Sell all · ") + money(shownTotal)} onClick={() => { if (confirmSell !== "shown") { setConfirmSell("shown"); return; } sellCards(shownList); setConfirmSell(""); }} />
                {confirmSell === "shown" ? <Button label="Cancel" onClick={() => setConfirmSell("")} /> : null}
              </div>
            ) : null}
          </>
        ) : <Text>Open a pack in the Store to start your binder. The Rising Stars, Stars, and Legends packs never share a player.</Text>}
        <div id="gl-ascension-space" aria-hidden="true" style={{ display: "none" }} />
        </>
        ) : null}
        </>
        )}
      </Section>
      ) : null}
      {(tab === "trade") ? (
      <Section heading="Trade with the Collector">
        <Text>Swap duplicate cards for players you need. Most offers are matched to current market prices. Chase cards and legacy cards can't be traded.</Text>
        <Text>Duplicates lists every tradeable card you own more than once in Collection: the same card and rarity, from any pack. The Collector picks 2 to 4 players each day for possible Good deals. Your other duplicates can still be traded for regular offers.</Text>
        <Text>Based on recent price trends, the Collector pays more for players projected to go up: some of today's players get <b>Good deal</b> offers worth more than the card you trade, from a little more to as much as double. You can make one Good deal trade per day.</Text>
        <div className="gl-ach-slide" role="tablist" aria-label="Trade card filter">
          <button type="button" role="tab" aria-selected={tradeMode === "dup"} className="gl-ach-btn" onClick={() => { setTradeMode("dup"); setConfirmLastTrade(""); }}>Duplicates (2+)</button>
          <button type="button" role="tab" aria-selected={tradeMode === "all"} className="gl-ach-btn" onClick={() => { setTradeMode("all"); setConfirmLastTrade(""); }}>All tradeable</button>
        </div>
        {tradeMode === "dup" ? <div data-gl-trade-upgrade="1" style={{ margin: "10px 0", padding: "10px 12px", borderRadius: 12, background: "rgba(246,209,96,0.07)", border: "1px solid rgba(246,209,96,0.38)", fontSize: 12, lineHeight: 1.5 }}>
          <div>You can also use Ascension to combine duplicates: 2× Base → Silver, 2× Silver → Holo/Prizm, 2× Holo/Prizm → Gold, 2× Gold → Mosaic, 2× Mosaic → Autograph, 2× Autograph → Patch Auto, 2× Patch Auto → Black Gold /10, using the same player from the same pack.</div>
          <div style={{ marginTop: 6 }}><Button label="Go to Ascension" onClick={goToAscension} /></div>
        </div> : null}
        {(() => {
          const { daily, rest } = tradeDailyPicks(collection, tradeMode);
          const list = daily.concat(rest);
          const selected = list.find((x) => x.key === tradeKey) ?? list[0] ?? null;
          const copyOptions = new Map<string, { key: string; card: Card; count: number }>();
          if (selected) {
            const sorted = selected.copies.slice().sort((a, b) => cardVal(a) - cardVal(b));
            for (const c of sorted) {
              const k = tradeCardKey(c) + "|" + sourceOf(c);
              const prev = copyOptions.get(k);
              if (prev) prev.count += 1;
              else copyOptions.set(k, { key: k, card: c, count: 1 });
            }
          }
          const active = selected ? { ...selected, card: copyOptions.get(tradeCopy)?.card ?? selected.card } : null;
          const ownedIds = new Set(collection.map((c) => c.playerId));
          const excluded = tradeMode === "dup" ? excludedDuplicateNames(collection) : [];
          const excludedNote = excluded.length > 0 ? <div data-gl-trade-excluded="1" style={{ padding: "12px 14px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", fontSize: 13, marginTop: list.length === 0 ? 8 : 0 }}>You also own duplicate 1/1s or chase cards ({excluded.join(", ")}). These can't be traded and stay in your Collection.</div> : null;
          if (list.length === 0) {
            const names = new Set<string>();
            let mixedVersions = false;
            for (const c of collection) {
              if (!isTradeable(c)) continue;
              const n = playerOf(c.playerId).name;
              if (names.has(n)) mixedVersions = true;
              names.add(n);
            }
            const empty = tradeMode !== "dup" ? "No tradeable cards in your binder yet. Open a pack in the Store first."
              : excluded.length > 0 ? "No tradeable duplicate cards right now."
              : "No duplicate cards right now. Open packs to collect duplicates, or switch to All tradeable (last-copy trades ask to confirm).";
            return <>
              <div data-gl-trade-empty="1" style={{ padding: "12px 14px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", fontSize: 13 }}>{empty}{tradeMode === "dup" && mixedVersions ? " You own some players in different rarities or versions. As in Collection, these are separate cards, so they only count as duplicates when you own that same card more than once." : ""}</div>
              {excludedNote}
            </>;
          }
          const dealDay = localDay();
          const betterIds = betterDealIds(daily.map((x) => x.card), dealDay, tradeMode);
          const dailyKeys = new Set(daily.map((x) => x.key));
          const dealsLeft = Math.max(0, BETTER_DEALS_PER_DAY - betterDealsUsedToday(meta, dealDay));
          const activeBetter = !!active && dailyKeys.has(active.key) && betterIds.has(active.card.playerId);
          const offerSeed = hashStr(dealDay) + tradeSeed;
          const activeProj = active ? projectedPct(playerOf(active.card.playerId).name) : 0;
          const offers = active ? (activeBetter && dealsLeft > 0 ? betterOffers(active.card, ownedIds, rebirth, offerSeed, dealCapMult(activeProj)) : collectorOffers(active.card, ownedIds, rebirth, offerSeed)) : [];
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div data-gl-trade-summary="1" style={{ fontSize: 12, fontWeight: 800, opacity: 0.85, marginBottom: 6 }}>{tradeMode === "dup"
                  ? "1. Pick a card to offer — all " + list.length + " of your duplicate " + (list.length === 1 ? "card is" : "cards are") + " shown and can be traded" + (rest.length > 0 ? ". The first " + daily.length + (daily.length === 1 ? " is" : " are") + " today's picks for possible Good deals." : ".")
                  : "1. Pick a card to offer (the Collector shows " + list.length + " of your players today; All tradeable changes each day. Duplicates lists all of your duplicate cards.)"}</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8, maxHeight: 240, overflowY: "auto", padding: 2 }}>
                  {list.map((it) => {
                    const pl = playerOf(it.card.playerId);
                    const sel = active?.key === it.key;
                    return (
                      <button key={it.key} data-gl-trade-card={it.key} type="button" onClick={() => { setTradeKey(it.key); setTradeCopy(""); setConfirmLastTrade(""); }} style={{ textAlign: "left", appearance: "none", padding: "8px 10px", borderRadius: 10, border: sel ? "2px solid #ffe27a" : "1px solid rgba(255,255,255,0.16)", background: sel ? "rgba(246,209,96,0.16)" : "rgba(0,0,0,0.4)", color: "#eef7fb", cursor: "pointer", font: "inherit" }}>
                        <div style={{ fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pl.name}</div>
                        <div style={{ fontSize: 11, opacity: 0.8 }}>{RB[it.card.rarity].short} · {new Set(it.copies.map((c) => sourceOf(c))).size > 1 ? "Mixed packs" : PB[sourceOf(it.card)].name.replace(" Pack", "")}</div>
                        <div style={{ fontSize: 11, fontWeight: 700, marginTop: 3, display: "flex", justifyContent: "space-between", gap: 4 }}>
                          <span>{money(sellVal(it.card))}<MarketTag card={it.card} /></span>
                          <span style={{ color: it.count <= 1 ? "#fca5a5" : "#ffe27a" }}>{it.count <= 1 ? "Last copy" : "×" + it.count}</span>
                        </div>
                        {dailyKeys.has(it.key) && betterIds.has(it.card.playerId) ? <div data-gl-better="1" style={{ display: "inline-block", marginTop: 4, fontSize: 10, fontWeight: 900, padding: "2px 7px", borderRadius: 999, background: "linear-gradient(180deg, #ffe27a, #d4a72c)", color: "#1a1200" }}>★ Better deals{projectedPct(playerOf(it.card.playerId).name) > 0 ? " · ▲" + Math.round(projectedPct(playerOf(it.card.playerId).name)) + "%" : ""}</div> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
              {active ? (
                <div style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(246,209,96,0.07)", border: "1px solid rgba(246,209,96,0.45)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: "#ffe27a" }}>2. Collector's offers for {playerOf(active.card.playerId).name} ({RB[active.card.rarity].short} · {money(sellVal(active.card))})</div>
                      {active.count <= 1 ? <div style={{ fontSize: 11, color: "#fca5a5", marginTop: 2 }}>⚠️ This is your last copy — trading it requires confirmation.</div> : null}
                      {activeBetter ? <div data-gl-better-note="1" style={{ fontSize: 11, color: "#ffe27a", marginTop: 3 }}>{dealsLeft > 0 ? "★ Projected to rise ▲" + Math.round(activeProj) + "% · the Collector pays more for this player. Good deal offers are worth more than your card." : "★ Projected to rise, but you already made today's Good deal trade. Better deals return tomorrow."}</div> : null}
                    </div>
                    <Button label="New offers" onClick={() => { setTradeSeed((n) => n + 1); setConfirmLastTrade(""); }} />
                  </div>
                  <div data-gl-trade-copy="1" style={{ fontSize: 11, marginBottom: 8 }}>
                    You are offering the copy from {PB[sourceOf(active.card)].name}.
                    {copyOptions.size > 1 ? <>
                      {" "}Your copies came from different packs and can have different values. Choose which copy to trade:
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                        {Array.from(copyOptions.values()).map((o) => {
                          const chosen = sourceOf(o.card) === sourceOf(active.card);
                          return <button key={o.key} data-gl-copy-choice={sourceOf(o.card)} type="button" aria-pressed={chosen} onClick={() => { setTradeCopy(o.key); setConfirmLastTrade(""); }} style={{ padding: "5px 8px", borderRadius: 8, border: chosen ? "1px solid #ffe27a" : "1px solid rgba(255,255,255,0.2)", background: chosen ? "rgba(246,209,96,0.16)" : "rgba(0,0,0,0.4)", color: "#eef7fb", cursor: "pointer", fontSize: 11 }}>{PB[sourceOf(o.card)].name.replace(" Pack", "")} · {money(sellVal(o.card))} · ×{o.count}</button>;
                        })}
                      </div>
                    </> : null}
                  </div>
                  {offers.length === 0 ? <div style={{ fontSize: 12, opacity: 0.8 }}>No fair offers available for this card right now.</div> : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {offers.map((of) => {
                        const pl = playerOf(of.playerId);
                        const isNew = !ownedIds.has(of.playerId);
                        const cKey = active.key + "|" + sourceOf(active.card) + "->" + of.playerId + "|" + of.rarity + "|" + of.packId;
                        const asking = confirmLastTrade === cKey;
                        return (
                          <div key={of.uid} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "9px 11px", borderRadius: 10, background: "rgba(0,0,0,0.45)", border: "1px solid rgba(255,255,255,0.14)" }}>
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 800 }}>{pl.name} {isNew ? <span style={{ fontSize: 10, padding: "2px 6px", borderRadius: 999, background: "rgba(31,157,85,0.28)", color: "#86efac", marginLeft: 4 }}>New player</span> : null}</div>
                              <div style={{ fontSize: 11, opacity: 0.8 }}>{pl.team.name} · {pl.pos} · {RB[of.rarity].name} · {PB[of.packId].name}</div>
                              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>Sell value {money(sellVal(of))}<MarketTag card={of} /></div>
                              {cardVal(of) > cardVal(active.card) ? <div data-gl-good-deal="1" style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 900, padding: "2px 8px", borderRadius: 999, background: "linear-gradient(180deg, #ffe27a, #d4a72c)", color: "#1a1200" }}>★ Good deal · +{money(Math.max(0, sellVal(of) - sellVal(active.card)))} (+{Math.round((sellVal(of) / sellVal(active.card) - 1) * 100)}%)</div> : null}
                            </div>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <Button label={asking ? "Confirm last-copy trade" : "Trade"} variant="primary" onClick={() => executeTrade(active.card, of)} />
                              {asking ? <Button label="Cancel" onClick={() => setConfirmLastTrade("")} /> : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : null}
              {excludedNote}
            </div>
          );
        })()}
      </Section>
      ) : null}
      {(tab === "movers") ? (
      <Section heading="Top Movers">
        <div style={{ fontSize: 12, fontWeight: 800, opacity: 0.85 }} data-market={marketAsOf}>Week of {fmtMarketDate(liveMarket.asOf)}{liveMarket.week ? " · NFL week " + liveMarket.week : ""}</div>
        <Text>The biggest weekly risers and price drops across real NFL players. Every version of a player's card moves by the same percent.</Text>
        {(() => {
          const risers = topMovers(5);
          const fallers = topFallers(5);
          const list = moversTab === "up" ? risers : fallers;
          const isUp = moversTab === "up";
          return (
            <>
              <div className="gl-ach-slide" role="tablist" aria-label="Top Movers direction">
                <button type="button" role="tab" aria-selected={isUp} className="gl-ach-btn" onClick={() => setMoversTab("up")}>Top Risers (▲{risers.length})</button>
                <button type="button" role="tab" aria-selected={!isUp} className="gl-ach-btn" onClick={() => setMoversTab("down")}>Biggest Drops (▼{fallers.length})</button>
              </div>
              {list.length === 0 ? (
                <div style={{ marginTop: 10, fontSize: 13, opacity: 0.8 }}>{isUp ? "No players rose in this market update." : "No players dropped in this market update."}</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
                  {list.map((mv, i) => {
                    const owned = collection.filter((c) => playerOf(c.playerId).name === mv.player.name).length;
                    const accent = isUp ? "#1f9d55" : "#d64545";
                    const bg = isUp ? "rgba(31,157,85,0.10)" : "rgba(214,69,69,0.10)";
                    const border = isUp ? "rgba(31,157,85,0.45)" : "rgba(214,69,69,0.45)";
                    return (
                      <div key={mv.player.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", borderRadius: 14, background: bg, border: "1px solid " + border }}>
                        <div style={{ fontSize: 14, fontWeight: 900, background: accent, color: "#ffffff", borderRadius: 999, minWidth: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>#{i + 1}</div>
                        <PlayerPhoto player={mv.player} size={68} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.2 }}>{mv.player.name}</div>
                          <div style={{ fontSize: 12, opacity: 0.82, marginTop: 2 }}>{mv.player.team.name} · {mv.player.pos} #{mv.player.num}</div>
                          <div style={{ fontSize: 12, marginTop: 3, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                            <span style={{ color: isUp ? "#4ade80" : "#f87171", fontWeight: 900, fontSize: 15 }}>{isUp ? "▲" + mv.pct + "%" : "▼" + Math.abs(mv.pct) + "%"}</span>
                            <span style={{ opacity: owned ? 0.95 : 0.65, fontWeight: 700 }}>{owned ? "✓ You own " + owned : "Not owned"}</span>
                          </div>
                          <div data-gl-mover-value="1" style={{ fontSize: 12, marginTop: 3 }}>
                            Base card value {money(previewSell(mv.player, "base", mv.player.packId))}
                            {owned > 0 ? " · Your cards " + money(sellTotal(collection.filter((c) => playerOf(c.playerId).name === mv.player.name))) : ""}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}
      </Section>
      ) : null}
      {(tab === "achievements") ? (
      <Section heading="Achievements">
        <Metrics metrics={[
          { value: ACH.filter((d) => meta.ach.includes(d.id)).length + "/" + ACH.length, label: "Unlocked", detail: "Coin rewards" },
          { value: money(ACH.filter((d) => meta.ach.includes(d.id)).reduce((n, d) => n + d.reward, 0)), label: "Coins earned", detail: "From achievements" },
        ]} />
        {(() => { const doneN = ACH.filter((d) => meta.ach.includes(d.id)).length; const leftN = ACH.length - doneN; const shown = ACH.filter((d) => achFilter === "done" ? meta.ach.includes(d.id) : !meta.ach.includes(d.id)); return (
        <>
        <div className="gl-ach-slide" role="tablist" aria-label="Achievement status">
          <button type="button" role="tab" aria-selected={achFilter === "todo"} className="gl-ach-btn" onClick={() => setAchFilter("todo")}>Not Completed ({leftN})</button>
          <button type="button" role="tab" aria-selected={achFilter === "done"} className="gl-ach-btn" onClick={() => setAchFilter("done")}>Completed ({doneN})</button>
        </div>
        {shown.length === 0 ? <Text>{achFilter === "done" ? "No completed achievements yet." : "You've completed them all."}</Text> : null}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
          {shown.map((d) => {
            const on = meta.ach.includes(d.id), pr = d.prog ? d.prog(achCtx) : null;
            return (
              <div key={d.id} id={"ach-" + d.id} className={hi === "ach-" + d.id ? "gl-hi" : undefined} style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid " + (on ? "#d9a521" : theme.border.default), background: on ? "rgba(240,196,64,0.14)" : undefined, opacity: on ? 1 : 0.78 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <div style={{ fontWeight: 800, fontSize: 13 }}>{on ? "🏆 " : "🔒 "}{d.name}</div>
                  <div style={{ fontSize: 11, fontWeight: 800, whiteSpace: "nowrap", color: on ? "#b07d00" : undefined }}>{on ? "Unlocked" : "+" + d.reward}</div>
                </div>
                <div style={{ fontSize: 12, marginTop: 3, opacity: 0.85 }}>{d.desc}{on ? " +" + d.reward + " coins" : ""}</div>
                {pr && !on ? <div style={{ marginTop: 6 }}><div style={{ height: 6, borderRadius: 99, background: "rgba(128,128,128,0.25)", overflow: "hidden" }}><div style={{ width: Math.round((pr[0] / pr[1]) * 100) + "%", height: "100%", background: "#4a7bd8" }} /></div><div style={{ fontSize: 10, marginTop: 2, opacity: 0.75 }}>{Math.floor(pr[0]).toLocaleString("en-US")} / {pr[1].toLocaleString("en-US")}</div></div> : null}
              </div>
            );
          })}
        </div>
        </>
        ); })()}
      </Section>
      ) : null}
      <BackToTop />
      {toast ? <Floating edge="bottom" align="center"><div role="status" aria-live="polite"><button key={toast.token} type="button" aria-label={toast.text + ". Tap to view."} onClick={() => openToast(toast)} style={{ appearance: "none", display: "block", textAlign: "left", font: "inherit", minHeight: 44, maxWidth: "min(94vw, 360px)", padding: "6px 14px", borderRadius: 12, color: "#2b1a02", cursor: "pointer", touchAction: "manipulation", WebkitTapHighlightColor: "transparent", background: "linear-gradient(90deg, #ffe27a, #ffc83a)", border: "1px solid rgba(255,255,255,0.7)", boxShadow: "0 4px 16px rgba(0,0,0,0.35)", animation: "glBannerIn 0.45s ease both" }}><div style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.3 }}>{toast.text}</div><div style={{ fontSize: 11, fontWeight: 700, opacity: 0.7, marginTop: 1 }}>Tap to view ›{toastQ.length > 1 ? " · " + (toastQ.length - 1) + " more" : ""}</div></button></div></Floating> : null}
      <Floating edge="bottom" align="start"><div role="status" aria-live="polite" style={{ padding: "5px 12px", borderRadius: 999, fontSize: 14, fontWeight: 800, lineHeight: 1.2, color: "#ffe27a", background: "rgba(6,22,34,0.92)", border: "1px solid rgba(255,226,122,0.55)", boxShadow: "0 2px 10px rgba(0,0,0,0.35)", pointerEvents: "none", whiteSpace: "nowrap" }}>{money(balance)}</div></Floating>
      {notice ? <Floating edge="top" align="center"><div role="status" onClick={() => setNotice("")} style={{ maxWidth: "min(92vw, 340px)", padding: "7px 12px", borderRadius: 10, fontSize: 12, fontWeight: 600, lineHeight: 1.35, color: "#ffffff", cursor: "pointer", background: notice.startsWith("Not enough") || notice.startsWith("Could") ? "#8a3b00" : "#14633c", boxShadow: "0 4px 14px rgba(0,0,0,0.35)" }}>{notice}</div></Floating> : null}
    </Page>
  );
}
export { nextRebirthLevel, rebirthBundleBetween, rebirthBundle, applyPotwData, markSavedCard, isPotwChaseCard, encodeBackup, decodeBackup, loadSave, compactOf, defaultSave, PLAYERS, PBYID, evOf, valueOf, seasonOf, SEASON_ROSTER, SEASON_CHASE, SEASON_PRICE, packOf, PACKS, PIDS, VERSION, POTW_PLAYERS, POTW_CHASE, parsePackFilter, asPackId, FREE_TENTHS, SEASON_TENTHS, FREE_PACK, RARITIES, drawCard, isChaseCard, originPack, CHASE_IDS, chaseOf, CHASE_SHARE, FREE_COOLDOWN, FREE_AT_KEY, lastFreeAt, peekFreeAt, isFreeReady, armFreeClaim, consumeFreeClaim, mergeFreeMeta, resetFreeClaimForTests, persistFreeAt, setLiveRebirth, currentRebirth, inferRebirth, rebirthReq, packUnlockAt, isPackUnlocked, UNLOCK_AT, RB_CHASE, RB_CHASE_IDS, isRebirthChaseCard, SEASON_DAILY_LIMIT, SEASON_DAY_KEY, peekSeasonUsed, seasonLeftToday, armSeasonClaim, consumeSeasonClaim, mergeSeasonMeta, resetSeasonClaimForTests, persistSeasonStamp, writeSave, wipeAllProgress, clearProgressStores, forgetMemorySaves, SAVE_KEY, START_BAL, saveScore, cookieRead };
