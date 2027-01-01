#!/usr/bin/env node
// EM/PO Directive v2 Task 6 acceptance verifier.
// All six criteria must pass the week before the draft.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const REPO = path.dirname(path.dirname(__filename)) + '/';

const board = await import(REPO + 'src/data/playerBoard2026.js');
const PLAYER_BOARD_2026 = board.PLAYER_BOARD_2026;
const meta = board.PLAYER_BOARD_2026_META;

// Optional: load the weekly board + the committed calibration for check #11.
// Absent files ⇒ check #11 no-ops with a note; the verifier stays honest
// about what it could and could not read.
let WEEKLY_BOARD = null, WEEKLY_META = null, CAL_DOC = null;
try {
  const wkb = await import(REPO + 'src/data/weeklyBoard2026.js');
  WEEKLY_BOARD = wkb.WEEKLY_BOARD_2026;
  WEEKLY_META = wkb.WEEKLY_BOARD_2026_META || null;
} catch {}
try {
  CAL_DOC = JSON.parse(fs.readFileSync(REPO + 'src/data/intelligence/calibration_2026.json', 'utf8'));
} catch {}

// E-052 (2026-10-10): frozen weekly projection snapshots (the projection of
// record per week), the schedule (for kickoff times) and the actuals (for
// week completeness) — read for checks #11, #19 and #20.
import { firstKickoffUtcMs, actualsCompleteness, regWeeks, weekGames, etToUtcMs } from './_lib/kickoff.js';
const SNAP_REL = 'src/data/intelligence/weekly_projections/';
const SNAP_RAW = {};
try {
  for (const f of fs.readdirSync(REPO + SNAP_REL).sort()) {
    if (/^\d{4}-w\d{2}\.json$/.test(f)) SNAP_RAW[f] = fs.readFileSync(REPO + SNAP_REL + f, 'utf8');
  }
} catch {}
const SNAPSHOTS = {};
for (const [f, raw] of Object.entries(SNAP_RAW)) {
  const doc = JSON.parse(raw);
  SNAPSHOTS[doc.week] = { file: f, doc };
}
let SCHEDULE = null, ACTUALS_DOC = null;
try {
  const { pathToFileURL } = await import('url');
  SCHEDULE = (await import(pathToFileURL(REPO + 'src/data/schedule2026.js').href)).SCHEDULE_2026;
} catch (e) { console.error('warn: could not import schedule2026.js —', e.message); }
try {
  ACTUALS_DOC = JSON.parse(fs.readFileSync(REPO + 'src/data/intelligence/weekly_actuals_2026.json', 'utf8'));
} catch {}

// E-038e (2026-09-18): import coachingTrees.js as a module for check #14
// rather than regex-scraping. Same lesson build-player-board.js just
// learned — a parsed object beats a fragile text scrape.
let COACHING = { teams: {}, trees: {}, changes_2026: {} };
try {
  const { pathToFileURL } = await import('url');
  const mod = await import(pathToFileURL(REPO + 'src/data/coachingTrees.js').href);
  COACHING = mod.COACHING_TREES || COACHING;
} catch (e) {
  console.error('warn: could not import coachingTrees.js —', e.message);
}

// E-042 (2026-09-19): pre-load rosters2026.js and availability_2026.json
// at top level so check #15's body stays synchronous. Same lesson as
// [green-gate-must-assert-the-field]: an async check body against the
// sync check() runner passes silently on the returned Promise.
let ROSTERS = {};
let ROSTERS_META = null;
let AVAIL_DOC = { players: {}, meta: {} };
try {
  const { pathToFileURL } = await import('url');
  const mod = await import(pathToFileURL(REPO + 'src/data/rosters2026.js').href);
  ROSTERS = mod.ROSTERS_2026 || ROSTERS;
  ROSTERS_META = mod.ROSTERS_META || null;
} catch (e) {
  console.error('warn: could not import rosters2026.js —', e.message);
}
try {
  AVAIL_DOC = JSON.parse(fs.readFileSync(REPO + 'src/data/intelligence/availability_2026.json', 'utf8'));
} catch (e) {
  console.error('warn: could not read availability_2026.json —', e.message);
}

// NFL season year, matching fetch-injuries.js. The league year rolls over
// ~March 1 (free agency). Using this instead of getUTCFullYear() so that
// check #12 does not fail every build on 2027-01-01 when calendar-year
// rolls but the NFL 2026 season is still in playoffs.
function currentNflSeason() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  return m >= 3 ? y : y - 1;
}

console.log(`Board: ${PLAYER_BOARD_2026.length} rows, generated ${meta.generated}\n`);

const results = [];
function check(name, fn) {
  try {
    const detail = fn();
    results.push({ name, pass: true, detail });
    console.log(`  ✓ ${name}${detail ? ' — ' + detail : ''}`);
  } catch (e) {
    results.push({ name, pass: false, detail: e.message });
    console.log(`  ✗ ${name} — ${e.message}`);
  }
}

// #1 — 20 random WR2/WR3s from board resolve with pos+team OR rookie flag.
check('20 random WR2/WR3s resolve or explicitly flag', () => {
  // WR2/WR3 proxy: WRs not in the top ADP tier (positional rank > 24 or adp null).
  const wrs = PLAYER_BOARD_2026.filter(r => r.pos === 'WR');
  const wr2Plus = wrs.filter(r => (r.adp_positional == null) || r.adp_positional > 24);
  const sample = wr2Plus.sort((a, b) => (a.gsis_id || '').localeCompare(b.gsis_id || '')).filter((_, i, arr) => i % Math.max(1, Math.floor(arr.length / 20)) === 0).slice(0, 20);
  let silent = 0;
  for (const r of sample) {
    // Each row must have BOTH pos and team_2026, OR explicit rookie_no_2025_snaps flag
    const resolved = r.pos && r.team_2026;
    const rookieFlag = r.data_coverage_flag === 'rookie_no_2025_snaps';
    if (!resolved && !rookieFlag) silent++;
  }
  if (silent > 0) throw new Error(`${silent} of ${sample.length} silent misses`);
  return `${sample.length} sampled, 0 silent misses`;
});

// #2 — Structural PUP/IR/SUSP assertion (P0 2026-09-16 rewrite).
//
// Previous version relied on a hardcoded spot-check ("Charbonnet must be PUP")
// which I softened into a print during E-023, which then let a broken board
// (0 PUP/IR/SUSP, was 63) commit as "6/6 passed". A verifier that reports
// instead of asserts is a no-op. Now hard-asserts the structural shape:
//
//   - At least 40 PUP/IR/NFI/SUSP rows in-season (typical NFL is ~60 across
//     all 32 teams). If we see 0 or a handful, availability didn't join.
//   - Every benched row still needs a fresh last_verified_utc (structural).
//   - Charbonnet spot-check remains as a PRINT so we see his status but the
//     build doesn't gate on it — he can come off PUP mid-season.
check('PUP/IR/SUSP row count is in the expected range', () => {
  const benched = PLAYER_BOARD_2026.filter(r => ['PUP','IR','NFI','SUSP'].includes(r.availability_status));
  const MIN = 40;
  if (benched.length < MIN) {
    throw new Error(`only ${benched.length} PUP/IR/NFI/SUSP rows — below the ${MIN} floor. Availability join likely broken (see #7 for the matched-count check).`);
  }
  const stale = benched.filter(r => !r.availability_last_verified_utc);
  if (stale.length > 0) throw new Error(`${stale.length} benched rows missing last_verified_utc`);
  // Print-only Charbonnet spot: informational, not a gate. Print the RAW
  // availability_status — no `|| 'ACT'` coalesce, or a null would silently
  // read as "ACT" and the print would lie about the join. (peer QA 2026-09-16)
  const charbonnet = PLAYER_BOARD_2026.find(r => r.name && r.name.startsWith('Zach Charbonnet'));
  const cbNote = charbonnet ? ` (Charbonnet: ${charbonnet.availability_status === undefined || charbonnet.availability_status === null ? 'null' : charbonnet.availability_status})` : ' (Charbonnet: missing)';
  return `${benched.length} on PUP/IR/NFI/SUSP${cbNote}`;
});

// #3 — Every team_changed player is flagged; raw shares carry the caveat.
check('Every team_changed player is flagged', () => {
  const changed = PLAYER_BOARD_2026.filter(r => r.team_changed === true);
  if (changed.length === 0) throw new Error('no team_changed rows found — expected Dowdle, Walker, etc.');
  // Directive-named traps
  const dowdle = PLAYER_BOARD_2026.find(r => r.name && r.name.includes('Rico Dowdle'));
  const walker = PLAYER_BOARD_2026.find(r => r.name && r.name.includes('Kenneth Walker'));
  if (dowdle && dowdle.team_changed !== true) throw new Error(`Dowdle team_changed = ${dowdle.team_changed}, expected true`);
  if (walker && walker.team_changed !== true) throw new Error(`Walker team_changed = ${walker.team_changed}, expected true`);
  return `${changed.length} team_changed rows; Dowdle=${dowdle?.team_2025}→${dowdle?.team_2026}, Walker=${walker?.team_2025}→${walker?.team_2026}`;
});

// #4 — Bye weeks validated against known roster.
check('Bye weeks match schedule2026 (spot-check 15 teams)', () => {
  const scheduleSrc = fs.readFileSync(REPO + 'src/data/schedule2026.js', 'utf8');
  const scheduleDoc = JSON.parse(scheduleSrc.slice(scheduleSrc.indexOf('{'), scheduleSrc.lastIndexOf('}') + 1));
  const teams = ['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAX'];
  let mismatches = 0;
  for (const t of teams) {
    const scheduleBye = scheduleDoc.teams[t]?.byeWeek;
    const boardRow = PLAYER_BOARD_2026.find(r => r.team_2026 === t && r.pos === 'QB');
    if (!boardRow) continue;
    if (boardRow.bye_week !== scheduleBye) {
      mismatches++;
      console.log(`    ${t}: board=${boardRow.bye_week} schedule=${scheduleBye}`);
    }
  }
  if (mismatches > 0) throw new Error(`${mismatches} bye-week mismatches`);
  return `${teams.length}/${teams.length} teams validated`;
});

// #5 — K/DEF rows have coverage_flag = 'partial' + defer note.
check('K/DEF rows carry partial coverage_flag + defer note', () => {
  const kdef = PLAYER_BOARD_2026.filter(r => r.pos === 'K' || r.pos === 'DEF');
  if (kdef.length !== 64) throw new Error(`expected 64 K/DEF rows, got ${kdef.length}`);
  const wrong = kdef.filter(r => r.data_coverage_flag !== 'partial');
  if (wrong.length > 0) throw new Error(`${wrong.length} K/DEF rows without partial flag`);
  const noNote = kdef.filter(r => !r.notes || !/consensus/.test(r.notes));
  if (noNote.length > 0) throw new Error(`${noNote.length} K/DEF rows without defer-to-consensus note`);
  return `${kdef.length} K/DEF rows, all with partial flag + defer note`;
});

// #6 — availability_last_verified_utc < 24h old at build time.
check('availability_last_verified_utc < 24h old', () => {
  const sample = PLAYER_BOARD_2026.filter(r => r.availability_last_verified_utc).slice(0, 100);
  if (sample.length === 0) throw new Error('no availability timestamps at all');
  const now = Date.now();
  const stale = sample.filter(r => (now - new Date(r.availability_last_verified_utc).getTime()) > 24 * 3600 * 1000);
  if (stale.length > 0) throw new Error(`${stale.length} of ${sample.length} sampled rows have stale availability`);
  // Report freshest and oldest
  const ages = sample.map(r => (now - new Date(r.availability_last_verified_utc).getTime()) / 3600000);
  return `sampled ${sample.length} rows; oldest ${Math.max(...ages).toFixed(1)}h, newest ${Math.min(...ages).toFixed(1)}h`;
});

// #7 — Availability-matched row count (P0 2026-09-16).
// The 09-16 incident: fetch-availability.js ran in CI without its roster_weekly
// file (path probe fell through), matched 90 players by gsis_id instead of the
// usual 737, and the board still committed because the old spot-checks passed.
// A structural floor on how many board rows carry an availability status
// catches this class of regression whether or not the specific spot-checks
// do. Same signal from a different angle vs #2.
check('Availability-matched rows are above the floor', () => {
  const withStatus = PLAYER_BOARD_2026.filter(r => r.availability_status != null);
  const MIN = 700; // peer 2026-09-16: last good CI-mode matching was 737
  if (withStatus.length < MIN) {
    throw new Error(`only ${withStatus.length} of ${PLAYER_BOARD_2026.length} rows carry availability_status — below the ${MIN} floor. Almost certainly a Sleeper→gsis join failure.`);
  }
  return `${withStatus.length} rows matched (floor: ${MIN})`;
});

// #8 — Null-availability ratio (P0 2026-09-16).
// Complementary to #7: catch the case where the total row count is unusually
// small or the null share is unusually large. Fail above 40%.
check('Null availability share is below the ceiling', () => {
  const total = PLAYER_BOARD_2026.length;
  const nullish = PLAYER_BOARD_2026.filter(r => r.availability_status == null).length;
  const pct = (nullish / total) * 100;
  const MAX_PCT = 40;
  if (pct > MAX_PCT) {
    throw new Error(`${pct.toFixed(1)}% of ${total} rows have null availability_status (ceiling: ${MAX_PCT}%). Availability join likely broken.`);
  }
  return `${nullish}/${total} = ${pct.toFixed(1)}% null (ceiling: ${MAX_PCT}%)`;
});

// #10 — Every top-100-ADP player carries a non-null availability_status (E-035 2026-09-17).
//
// The Sept-17 draft-copilot report caught Josh Jacobs at ADP 20 with a null
// availability_status — the P0 join-shape failure at a different rank. Any
// top-100 player being unresolved is a class of failure worth trapping at
// the verifier gate, not discovering when a copilot recommends against a
// starter because his gate flagged the null.
check('Every top-100-ADP player carries a non-null availability_status', () => {
  const top = PLAYER_BOARD_2026
    .filter(r => r.adp_overall != null && r.adp_overall <= 100 && r.pos !== 'K' && r.pos !== 'DEF');
  const nulls = top.filter(r => r.availability_status == null);
  if (nulls.length > 0) {
    const names = nulls.slice(0, 5).map(r => `${r.name} (adp ${r.adp_overall})`).join(', ');
    throw new Error(`${nulls.length} of ${top.length} top-100-ADP players carry null availability_status: ${names}${nulls.length > 5 ? ', …' : ''}. Availability join lost a slice of the top of the board.`);
  }
  return `${top.length} top-100-ADP players all have a status`;
});

// #9 — Row count is within ±5% of the previous committed board (E-027 2026-09-16).
//
// Catches the class of failure where a downstream input silently truncates
// (a broken join, a truncated fetch, an env-path fallthrough that leaves the
// build with only a subset of players). The Sept 4 → Sept 16 phase transition
// (nflverse dropping preseason-cut skill players as teams settled to 53)
// was a legitimate one-time ~7.5% drop; that shift is now the new baseline.
// Steady-state week-to-week roster churn stays well inside ±5%.
check('Row count is within ±5% of the previous committed board', () => {
  // Q-023 (2026-09-18): CI is not allowed to hit either skip path silently.
  // A shallow checkout (default actions/checkout depth=1) has HEAD but no
  // parent, so `git show HEAD:` succeeds — the failure path here fires only
  // when the file itself is absent from HEAD (rename, first-ever commit).
  // Locally, both paths are legitimate scratch cases; in CI, they hide
  // exactly the drift the check exists to catch.
  //
  // Q-027 (2026-09-18): the "previous committed board" defaults to HEAD,
  // which is right for the build workflow (data-board.yml runs the verifier
  // BEFORE the commit, so HEAD is the last good board). It is wrong for the
  // verify workflow (data-board-verify.yml runs AFTER the commit, so HEAD is
  // the board we just built and the check compares it to itself, always
  // Δ0). data-board-verify sets `PREV_BOARD_REF=HEAD~1` to point at the
  // pre-push board. Requires the checkout to have that parent commit —
  // enforced by fetch-depth: 2 in that workflow.
  const IS_CI = !!process.env.CI || !!process.env.GITHUB_ACTIONS;
  const PREV_REF = process.env.PREV_BOARD_REF || 'HEAD';
  let prevSrc;
  try {
    prevSrc = execFileSync('git', ['show', `${PREV_REF}:src/data/playerBoard2026.js`], { encoding: 'utf8', cwd: REPO, maxBuffer: 128 * 1024 * 1024 });
  } catch (e) {
    // First commit or shallow checkout — nothing to compare against.
    const gitMsg = String(e.stderr || e.message || 'unknown git error').trim().split('\n').slice(-2).join(' ');
    const reason = `${PREV_REF}:src/data/playerBoard2026.js not readable — ${gitMsg}`;
    if (IS_CI) throw new Error(`${reason}. In CI the comparison must have a baseline (the file must exist at ${PREV_REF} — a rename, delete, first-ever commit, or missing parent from shallow checkout is what usually breaks this); locally this path is a soft-skip for scratch builds.`);
    return `${reason} — SKIPPED (local run; CI would fail here)`;
  }
  // Match every `"gsis_id":` occurrence (with OR without quoted value —
  // K/DEF rows carry `gsis_id: null` and would otherwise be undercounted,
  // which is how a spot fix once reported 924 instead of the real 988).
  const prevCount = (prevSrc.match(/"gsis_id":/g) || []).length;
  if (prevCount === 0) {
    const reason = `previous board at ${PREV_REF} had 0 gsis_id matches (${prevSrc.length} bytes read) — file present but unparseable or truncated`;
    if (IS_CI) throw new Error(`${reason}. In CI this must be an incident, not a silent skip — either the previous commit truncated the board or the shape changed and this regex is stale.`);
    return `${reason} — SKIPPED (local run; CI would fail here)`;
  }
  const cur = PLAYER_BOARD_2026.length;
  const delta = cur - prevCount;
  const pct = (delta / prevCount) * 100;
  const MAX_PCT = 5;
  if (Math.abs(pct) > MAX_PCT) {
    throw new Error(`row count changed ${pct.toFixed(1)}% (${prevCount} → ${cur}, Δ${delta}) — outside the ±${MAX_PCT}% band. If this is a legitimate multi-team roster event, land a manual override with a note.`);
  }
  return `${cur} rows (prev ${prevCount}, Δ${delta >= 0 ? '+' : ''}${delta} = ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)`;
});

// #11 — Committed calibration matches the frozen weekly snapshots (E-052).
//
// History: QA 2026-09-17 20:05 caught calibration shipping against a
// pre-rewrite board, so #11 compared calibration to the committed
// WEEKLY_BOARD_2026. That stopped being the right comparison once the
// weekly board is rebuilt daily with current teams for all 18 weeks: a
// rebuild would re-grade played weeks with hindsight and #11 would still
// pass (DATA_PIPELINE_DIAGNOSIS_2026-10-06 #5). Since E-052 the projection
// of record for week W is its frozen snapshot, so #11 asserts:
//   - every calibration row's `projected` equals that week's snapshot row;
//   - every graded week has a snapshot, and calibration's recorded
//     rows_sha256 for it equals the snapshot file's;
//   - every graded week is COMPLETE, recomputed here from the actuals and
//     the schedule (not read from calibration's own meta).
check('Calibration matches the frozen weekly snapshots and grades only complete weeks (or is absent)', () => {
  if (!CAL_DOC) return 'no calibration_2026.json on disk — skipped';
  const rows = CAL_DOC.rows || [];
  if (rows.length && Object.keys(SNAPSHOTS).length === 0) throw new Error(`${rows.length} calibration rows but no snapshot files in ${SNAP_REL}`);
  const snapRow = new Map();
  for (const { doc } of Object.values(SNAPSHOTS)) for (const r of doc.rows) snapRow.set(`${r.gsis_id}_${r.week}`, r);
  const mismatches = rows.filter(r => {
    const sr = snapRow.get(`${r.gsis_id}_${r.week}`);
    return !sr || Math.abs(sr.weekly_value - r.projected) > 0.001;
  });
  if (mismatches.length > 0) {
    const sample = mismatches.slice(0, 5).map(m => `${m.name} wk${m.week}: cal=${m.projected} snapshot=${snapRow.get(`${m.gsis_id}_${m.week}`)?.weekly_value}`).join('; ');
    throw new Error(`${mismatches.length} of ${rows.length} calibration rows do not match their week's frozen snapshot — ${sample}`);
  }
  const graded = [...new Set(rows.map(r => r.week))].sort((x, y) => x - y);
  for (const w of graded) {
    const s = SNAPSHOTS[w];
    if (!s) throw new Error(`calibration grades week ${w} but ${SNAP_REL} has no snapshot for it`);
    const recorded = CAL_DOC.meta?.snapshots?.[w]?.rows_sha256;
    if (recorded !== s.doc.rows_sha256) throw new Error(`calibration meta records rows_sha256 ${recorded} for week ${w}; snapshot file has ${s.doc.rows_sha256} — regenerate calibration`);
  }
  if (!SCHEDULE || !ACTUALS_DOC) throw new Error('cannot recompute week completeness — schedule2026.js or weekly_actuals_2026.json not readable');
  const comp = actualsCompleteness(SCHEDULE, ACTUALS_DOC.rows);
  const partial = graded.filter(w => !comp[w]?.complete);
  if (partial.length) throw new Error(`calibration grades partial week(s) ${partial.map(w => `${w} (${comp[w]?.games_seen ?? 0}/${comp[w]?.games_scheduled ?? weekGames(SCHEDULE, w).length} games)`).join(', ')} — only complete weeks may be graded`);
  return `${rows.length} calibration rows match frozen snapshots for weeks ${graded.join(',') || '(none)'}; all graded weeks complete`;
});

// #19 — Weekly projection snapshots are intact, pre-kickoff, and never rewritten (E-052).
//
// The frozen file is the only honest record of what the board projected
// for a week. Assert, per file: the rows hash recomputes; written_before_
// kickoff recomputes from the schedule (not trusted from the file); a
// post-kickoff snapshot is allowed only for the two seeded weeks that were
// genuinely written late (w01: built after week 1 was played; w02: built
// 82 min after DET@BUF kicked off) and must say "seed:"; and every file
// present at PREV_BOARD_REF (default HEAD) is byte-identical now — the
// "a past week is never rewritten" rule, enforced.
const SNAPSHOT_SEEDED_LATE_WEEKS = new Set([1, 2]);
check('Weekly projection snapshots intact, pre-kickoff and unchanged vs the previous commit', () => {
  const IS_CI = !!process.env.CI || !!process.env.GITHUB_ACTIONS;
  const PREV_REF = process.env.PREV_BOARD_REF || 'HEAD';
  const files = Object.keys(SNAP_RAW);
  if (!SCHEDULE) throw new Error('schedule2026.js not readable — cannot check kickoff times');
  const problems = [];
  for (const [f, raw] of Object.entries(SNAP_RAW)) {
    const d = JSON.parse(raw);
    const exp = `${d.season}-w${String(d.week).padStart(2, '0')}.json`;
    if (exp !== f) problems.push(`${f}: header says season ${d.season} week ${d.week}`);
    const rowsJson = '[' + d.rows.map(r => JSON.stringify(r)).join(',') + ']';
    const sha = crypto.createHash('sha256').update(rowsJson).digest('hex');
    if (sha !== d.rows_sha256) problems.push(`${f}: rows_sha256 does not recompute (${sha.slice(0, 12)} vs ${String(d.rows_sha256).slice(0, 12)})`);
    if (d.row_count !== d.rows.length) problems.push(`${f}: row_count ${d.row_count} ≠ ${d.rows.length} rows`);
    if (d.rows.some(r => r.week !== d.week)) problems.push(`${f}: contains rows for another week`);
    const first = firstKickoffUtcMs(SCHEDULE, d.week);
    const before = first != null && Date.parse(d.written_utc) < first;
    if (before !== d.written_before_kickoff) problems.push(`${f}: written_before_kickoff=${d.written_before_kickoff} but written ${d.written_utc} vs first kickoff ${first != null ? new Date(first).toISOString() : 'unknown'}`);
    if (!before && !(SNAPSHOT_SEEDED_LATE_WEEKS.has(d.week) && String(d.provenance || '').startsWith('seed:'))) problems.push(`${f}: written after kickoff and not one of the documented late seeds (w01, w02)`);
  }
  let prevFiles;
  try {
    prevFiles = execFileSync('git', ['ls-tree', '--name-only', `${PREV_REF}`, '--', SNAP_REL], { encoding: 'utf8', cwd: REPO }).split('\n').filter(Boolean);
  } catch (e) {
    const reason = `git ls-tree ${PREV_REF} -- ${SNAP_REL} failed: ${String(e.stderr || e.message).trim().split('\n').pop()}`;
    if (IS_CI) throw new Error(`${reason}. In CI the immutability comparison must have a baseline.`);
    if (problems.length) throw new Error(problems.join('; '));
    return `${files.length} snapshot(s) intact — immutability vs ${PREV_REF} SKIPPED (local: ${reason})`;
  }
  let unchanged = 0;
  for (const pf of prevFiles) {
    const name = pf.split('/').pop();
    const prevRaw = execFileSync('git', ['show', `${PREV_REF}:${pf}`], { encoding: 'utf8', cwd: REPO, maxBuffer: 64 * 1024 * 1024 });
    if (!(name in SNAP_RAW)) problems.push(`${name}: present at ${PREV_REF}, missing now — snapshots are never removed`);
    else if (SNAP_RAW[name] !== prevRaw) problems.push(`${name}: differs from ${PREV_REF} — a frozen week was rewritten`);
    else unchanged++;
  }
  if (problems.length) throw new Error(problems.join('; '));
  const added = files.filter(f => !prevFiles.some(pf => pf.endsWith('/' + f)));
  return `${files.length} snapshot(s) intact; ${unchanged} byte-identical to ${PREV_REF}; new: ${added.join(', ') || 'none'}`;
});

// #20 — Weekly board is current with the player board, floored, and carries no matchup term (E-034 v2 + E-052).
//
// Diagnosis 2026-10-06 #5: the weekly board sat frozen at 09-18 while the
// player board moved daily — 25 players on the wrong team, scored players
// missing. Since E-052 data-board rebuilds it in the same job, so assert
// the fields, not timestamps: every player-board player with a team has
// all 18 weekly rows on that same team; weekly_value is never negative
// (the projection only — spread_line is compared to the schedule to prove
// signed fields were not floored); every scored row's components carry no
// matchup term and recompute to weekly_value.
// Part 0 (2026-11-22): a row whose components say availability_zeroed is 0
// and sits in the upcoming week (META.availability.applies_to_week); and,
// read from the source file rather than the builder's own flag, every
// upcoming-week row for a player whose availability_2026.json status is on a
// reserve list is 0. The second is the field check: it fails if the join
// breaks, not only if the flag is mislabelled.
check('Weekly board matches the player board, floors weekly_value at 0, and has no matchup term', () => {
  if (!WEEKLY_BOARD) throw new Error('weeklyBoard2026.js not readable');
  const nWeeks = SCHEDULE ? regWeeks(SCHEDULE).length : 18;
  const pbTeam = new Map(PLAYER_BOARD_2026.filter(p => p.gsis_id).map(p => [p.gsis_id, p.team_2026]));
  const rowsBy = new Map();
  const problems = [];
  let wrongTeam = 0, neg = 0, badComp = 0, matchupKey = 0, spreadMismatch = 0;
  let zeroedWrongWeek = 0, zeroedNonZero = 0, reserveProjected = 0, reserveChecked = 0, zeroedCount = 0;
  // The week in play when the board was built, recomputed here from the
  // schedule and META.generated (never read from the builder's own META):
  // the smallest REG week whose last kickoff is after the build time.
  const builtMs = Date.parse(WEEKLY_META?.generated || '');
  let upWeek = null;
  if (SCHEDULE && !Number.isNaN(builtMs)) {
    for (const w of regWeeks(SCHEDULE)) {
      const ks = weekGames(SCHEDULE, w).map(g => etToUtcMs(g.gameday, g.gametime)).filter(k => k != null);
      if (ks.length && Math.max(...ks) > builtMs) { upWeek = w; break; }
    }
  }
  const metaWeek = WEEKLY_META?.availability?.applies_to_week ?? null;
  let AVAIL = {};
  let availGenerated = null;
  try { const ad = JSON.parse(fs.readFileSync(REPO + 'src/data/intelligence/availability_2026.json', 'utf8')); AVAIL = ad.players || {}; availGenerated = ad.meta?.generated || null; }
  catch (e) { problems.push(`availability_2026.json not readable: ${e.message}`); }
  const RESERVE = new Set(['IR', 'PUP', 'SUSP', 'NFI']);
  const sched = new Map();
  for (const [t, td] of Object.entries(SCHEDULE?.teams || {})) for (const g of td.games || []) sched.set(`${t}_${g.week}`, g);
  for (const r of WEEKLY_BOARD) {
    if (r.gsis_id) {
      rowsBy.set(r.gsis_id, (rowsBy.get(r.gsis_id) || 0) + 1);
      if (pbTeam.has(r.gsis_id) && pbTeam.get(r.gsis_id) !== r.team_2026) wrongTeam++;
    }
    if (r.weekly_value == null) continue;
    if (r.weekly_value < 0) neg++;
    const c = r.weekly_value_components;
    if (!c || c.base_weekly_pace == null) { badComp++; continue; }
    if ('matchup_defense_adj' in c) matchupKey++;
    if (upWeek != null && r.week === upWeek && RESERVE.has(AVAIL[r.gsis_id]?.status)) {
      reserveChecked++;
      if (r.weekly_value !== 0) reserveProjected++;
    }
    if (c.availability_zeroed) {
      zeroedCount++;
      if (r.week !== upWeek) zeroedWrongWeek++;
      if (r.weekly_value !== 0) zeroedNonZero++;
      continue;
    }
    const expect = Math.max(0, Math.round((c.base_weekly_pace + (c.total_adjustment || 0)) * 100) / 100);
    if (Math.abs(expect - r.weekly_value) > 0.011) badComp++;
    const g = sched.get(`${r.team_2026}_${r.week}`);
    if (g && (g.spread_line ?? null) !== (r.spread_line ?? null)) spreadMismatch++;
  }
  const missing = [...pbTeam].filter(([g, t]) => t && (rowsBy.get(g) || 0) !== nWeeks);
  if (wrongTeam) problems.push(`${wrongTeam} weekly rows on a different team than playerBoard2026.js`);
  if (missing.length) problems.push(`${missing.length} player-board players with a team lack exactly ${nWeeks} weekly rows (e.g. ${missing.slice(0, 3).map(([g]) => g).join(', ')})`);
  if (neg) problems.push(`${neg} rows with weekly_value < 0`);
  if (matchupKey) problems.push(`${matchupKey} rows still carry matchup_defense_adj`);
  if (badComp) problems.push(`${badComp} scored rows whose components are missing or do not recompute to weekly_value`);
  if (spreadMismatch) problems.push(`${spreadMismatch} rows whose spread_line differs from schedule2026.js`);
  if (upWeek == null) problems.push('could not work out the week in play from schedule2026.js and META.generated');
  if (metaWeek !== upWeek) problems.push(`META.availability.applies_to_week is ${JSON.stringify(metaWeek)}; the schedule says week ${upWeek} was in play when the board was built (part 0, 2026-11-22)`);
  if (zeroedWrongWeek) problems.push(`${zeroedWrongWeek} rows zeroed for availability outside the upcoming week ${upWeek}`);
  if (zeroedNonZero) problems.push(`${zeroedNonZero} rows flagged availability_zeroed with weekly_value not 0`);
  // QA note (b), 2026-11-22: the daily verify and the actuals job check the
  // committed board against whatever availability file was committed last.
  // Availability refreshes several times a day, so a player placed on a
  // reserve list after the board was built is drift, not a broken join.
  // Strict when the file on disk is the one the board was built from (the
  // board job and the Tuesday chain build and verify in one checkout);
  // otherwise red only when the join looks broken (none zeroed, or more
  // than half the reserve-list rows still projected), and the drift is noted.
  const builtFrom = WEEKLY_META?.availability?.availability_generated ?? null;
  const sameFile = builtFrom != null && builtFrom === availGenerated;
  let availNote = '';
  if (reserveProjected) {
    const msg = `${reserveProjected} of ${reserveChecked} upcoming-week rows for players on a reserve list (availability_2026.json) still carry a projection`;
    if (sameFile || zeroedCount === 0 || reserveProjected * 2 > reserveChecked) problems.push(sameFile ? msg : `${msg}; the board was built from availability generated ${builtFrom}, the file on disk is ${availGenerated}, and this many is a broken join, not drift`);
    else availNote = `; ${reserveProjected} placed on a reserve list since the board was built (board's availability ${builtFrom}, on disk ${availGenerated}): drift, fixed at the next board run`;
  }
  if (WEEKLY_META?.model_version == null || !String(WEEKLY_META.model_version).startsWith('E-034 v2')) problems.push(`META.model_version is ${JSON.stringify(WEEKLY_META?.model_version)} — expected E-034 v2`);
  if (problems.length) throw new Error(problems.join('; '));
  const negSpread = WEEKLY_BOARD.filter(r => typeof r.spread_line === 'number' && r.spread_line < 0).length;
  const negTz = WEEKLY_BOARD.filter(r => typeof r.tz_delta === 'number' && r.tz_delta < 0).length;
  return `${pbTeam.size} players × ${nWeeks} weeks on their player-board team; 0 negative weekly_value; 0 matchup terms; signed fields intact (spread_line < 0 on ${negSpread} rows, tz_delta < 0 on ${negTz}); week ${upWeek}: ${reserveChecked - reserveProjected} of ${reserveChecked} reserve-list rows at 0, ${zeroedCount} rows zeroed for availability${availNote}`;
});

// #21 — Graded actuals use the projection's rules, and the calibration
// headline uses only weeks written before kickoff (DATA_FRESHNESS_PLAN
// 2026-11-01, step 1).
//
// QA defect 3: the actuals took nflverse's fantasy_points_ppr (which counts
// interceptions, fumbles lost, two-point conversions and return scores)
// while the projection is built without them, so calibration compared two
// scorings. Assert the field, from the board's own published rules, not
// from the producer's code:
//   - every actuals row's fantasy_points_graded recomputes from its
//     components under the projection's rules within 0.01;
//   - graded_rules (actuals and calibration meta) equals the projection's
//     rules name (the default league shape's scoring in the board meta);
//   - every calibration row's `actual` is that row's graded value;
//   - meta.headline_weeks equals the set worked out here (complete weeks
//     whose snapshot is written before kickoff, header and schedule both),
//     so no headline week was written after kickoff and none is missing;
//   - overall, by_pos, by_flag_fired_vs_not and top_misses are built from
//     exactly the rows of those weeks (by_pos n sums to overall.n);
//   - a missing calibration file fails once graded actuals exist.
// The nflverse recompute (does nflverse's own column match the stored
// components?) is NOT here: scripts/reconcile-actuals-scoring.mjs. A term
// we do not store must not stop the Tuesday commit (plan step 1, the split).
check("Graded actuals recompute under the projection's rules and the calibration headline uses only weeks written before kickoff", () => {
  if (!ACTUALS_DOC) throw new Error('weekly_actuals_2026.json not readable');
  const val = meta?.valuation_2026_09_04 || {};
  const rulesName = val.shapes?.[val.default_shape]?.scoring;
  const rules = rulesName ? val.scoring_rules?.[rulesName] : null;
  if (!rulesName || !rules) throw new Error(`cannot read the projection's rules from PLAYER_BOARD_2026_META.valuation_2026_09_04 (default_shape ${JSON.stringify(val.default_shape)}, scoring ${JSON.stringify(rulesName)})`);
  const problems = [];
  if (ACTUALS_DOC.meta?.graded_rules !== rulesName) problems.push(`actuals meta.graded_rules is ${JSON.stringify(ACTUALS_DOC.meta?.graded_rules)}; the projection's rules are ${JSON.stringify(rulesName)}`);
  const n = x => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  let bad = 0, missing = 0, maxDiff = 0;
  const sample = [];
  const graded = new Map();
  for (const r of ACTUALS_DOC.rows || []) {
    const c = r.components || {};
    const te = r.pos === 'TE' ? (rules.te_rec_bonus || 0) : 0;
    const expect = n(c.receptions) * (rules.rec + te) + n(c.rec_yd) * rules.rec_yd + n(c.rec_td) * rules.rec_td
      + n(c.rush_yd) * rules.rush_yd + n(c.rush_td) * rules.rush_td + n(c.pass_yd) * rules.pass_yd + n(c.pass_td) * rules.pass_td;
    if (typeof r.fantasy_points_graded !== 'number') { missing++; if (sample.length < 5) sample.push(`${r.name} wk${r.week}: no fantasy_points_graded`); continue; }
    const d = Math.abs(expect - r.fantasy_points_graded);
    if (d > maxDiff) maxDiff = d;
    if (d > 0.01) { bad++; if (sample.length < 5) sample.push(`${r.name} wk${r.week}: graded ${r.fantasy_points_graded} vs ${Math.round(expect * 100) / 100}`); }
    graded.set(`${r.gsis_id}_${r.week}`, r.fantasy_points_graded);
  }
  const nRows = (ACTUALS_DOC.rows || []).length;
  if (missing) problems.push(`${missing} of ${nRows} actuals rows lack fantasy_points_graded`);
  if (bad) problems.push(`${bad} of ${nRows} actuals rows' fantasy_points_graded do not recompute under ${rulesName} within 0.01`);
  // Review 2026-11-07: a missing or unparseable calibration file is not a
  // skip once there are graded actuals to calibrate (every workflow writes
  // calibration before it verifies).
  if (!CAL_DOC && graded.size > 0) throw new Error(`calibration_2026.json is missing or unparseable while ${graded.size} actuals rows carry fantasy_points_graded`);
  let calNote = 'no calibration_2026.json on disk and no graded actuals, calibration half skipped';
  if (CAL_DOC) {
    const cm = CAL_DOC.meta || {};
    if (cm.graded_rules !== rulesName) problems.push(`calibration meta.graded_rules is ${JSON.stringify(cm.graded_rules)}; the projection's rules are ${JSON.stringify(rulesName)}`);
    const rows = CAL_DOC.rows || [];
    const offActual = rows.filter(r => !graded.has(`${r.gsis_id}_${r.week}`) || Math.abs(graded.get(`${r.gsis_id}_${r.week}`) - r.actual) > 0.001);
    if (offActual.length) problems.push(`${offActual.length} of ${rows.length} calibration rows' actual is not the row's fantasy_points_graded (e.g. ${offActual.slice(0, 3).map(r => `${r.name} wk${r.week}: ${r.actual} vs ${graded.get(`${r.gsis_id}_${r.week}`)}`).join('; ')})`);
    // Review 2026-11-07: the expected headline is worked out here, not read
    // from meta.headline_weeks. It is every complete week (recomputed from
    // the actuals and the schedule, as #11 does) that has a snapshot whose
    // header says written_before_kickoff true AND whose written_utc is
    // before the week's first kickoff in the schedule. meta.headline_weeks
    // must equal that set exactly, so a thinned or empty headline fails.
    if (!SCHEDULE) throw new Error('cannot recompute the expected headline weeks: schedule2026.js not readable');
    const comp = actualsCompleteness(SCHEDULE, ACTUALS_DOC.rows || []);
    const completeWeeks = Object.keys(comp).map(Number).filter(w => comp[w].complete).sort((x, y) => x - y);
    const beforeKickoff = w => {
      const s = SNAPSHOTS[w]?.doc;
      const first = firstKickoffUtcMs(SCHEDULE, w);
      return !!s && first != null && s.written_before_kickoff === true && Date.parse(s.written_utc) < first;
    };
    const expectHw = completeWeeks.filter(w => SNAPSHOTS[w] && beforeKickoff(w));
    const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const wc = Array.isArray(cm.weeks_complete) ? [...cm.weeks_complete].sort((x, y) => x - y) : null;
    if (!wc || !sameList(wc, completeWeeks)) problems.push(`calibration meta.weeks_complete is ${JSON.stringify(cm.weeks_complete)}; recomputed from the actuals and the schedule: [${completeWeeks.join(',')}]`);
    const hw = cm.headline_weeks;
    const hset = new Set(Array.isArray(hw) ? hw : []);
    if (!Array.isArray(hw)) problems.push('calibration meta.headline_weeks missing');
    else {
      const hwSorted = [...hw].sort((x, y) => x - y);
      for (const w of hwSorted) {
        if (!beforeKickoff(w)) problems.push(`headline week ${w} was not written before kickoff (snapshot ${SNAPSHOTS[w] ? `header ${SNAPSHOTS[w].doc.written_before_kickoff}` : 'missing'})`);
      }
      if (expectHw.length > 0 && hw.length === 0) problems.push(`calibration headline is empty while weeks ${expectHw.join(',')} are complete and written before kickoff`);
      if (!sameList(hwSorted, expectHw)) problems.push(`calibration meta.headline_weeks is [${hwSorted.join(',')}]; expected [${expectHw.join(',')}] (complete weeks with a snapshot written before kickoff, header and schedule both)`);
    }
    // The headline aggregates (overall, by_pos, by_flag_fired_vs_not,
    // top_misses) must be built from exactly the rows of the expected weeks.
    const expectSet = new Set(expectHw);
    const headRows = rows.filter(r => expectSet.has(r.week));
    const nHead = headRows.length;
    if (CAL_DOC.overall?.n !== nHead) problems.push(`calibration overall.n is ${CAL_DOC.overall?.n}; expected headline weeks ${expectHw.join(',') || '(none)'} hold ${nHead} rows`);
    const bp = CAL_DOC.by_pos || {};
    const sumPos = Object.values(bp).reduce((a, x) => a + (x?.n || 0), 0);
    if (sumPos !== CAL_DOC.overall?.n) problems.push(`calibration by_pos n sums to ${sumPos}; overall.n is ${CAL_DOC.overall?.n}`);
    for (const p of ['QB', 'RB', 'WR', 'TE']) {
      const want = headRows.filter(r => r.pos === p).length;
      if ((bp[p]?.n ?? 0) !== want) problems.push(`calibration by_pos.${p}.n is ${bp[p]?.n}; headline rows hold ${want}`);
    }
    for (const [flag, v] of Object.entries(CAL_DOC.by_flag_fired_vs_not || {})) {
      const fired = headRows.filter(r => r.flags?.[flag]).length;
      if ((v?.fired?.n ?? 0) !== fired || (v?.not_fired?.n ?? 0) !== nHead - fired) problems.push(`calibration by_flag_fired_vs_not.${flag} is ${v?.fired?.n} fired / ${v?.not_fired?.n} not; headline rows hold ${fired} / ${nHead - fired}`);
    }
    const offMiss = (CAL_DOC.top_misses || []).filter(r => !expectSet.has(r.week));
    if (offMiss.length) problems.push(`${offMiss.length} top_misses rows sit outside the headline weeks (e.g. ${offMiss.slice(0, 3).map(r => `${r.name} wk${r.week}`).join('; ')})`);
    calNote = `calibration graded_rules ${cm.graded_rules}; ${rows.length} rows' actual = graded; headline weeks ${(hw || []).join(',')} equal the recomputed set [${expectHw.join(',')}]; overall.n ${CAL_DOC.overall?.n} = by_pos sum ${sumPos} = headline rows ${nHead}`;
  }
  if (problems.length) throw new Error(`${problems.join('; ')}${sample.length ? `. Sample: ${sample.join('; ')}` : ''}`);
  return `${nRows} actuals rows recompute under ${rulesName} (largest difference ${maxDiff.toFixed(3)}); ${calNote}`;
});

// #12 — coachingTrees.js provenance ratchet (E-038 2026-09-18).
//
// Every team should carry {hc,oc,dc}_verified_on with an ISO date inside the
// current NFL season. Rows that inherited from the 2025-2026 curated file
// without primary-source verification count as stale. Peer QA 2026-09-18
// caught CHI shipping Declan Doyle as OC when Press Taylor holds the job
// in 2026, and DET is similarly stale — no free feed carries coordinator
// names, so the file has to be curated by hand.
//
// Ratchet: fail only when the stale count EXCEEDS the ceiling below. Today
// exactly one team (CHI) is fully verified for 2026, so 31 stale is the
// starting ceiling. Tighten this number as teams are primary-verified.
// The ceiling is a monotone commitment — it never goes up.
check('coachingTrees per-role and per-field NFL-season verification ratchet', () => {
  const treesMod = fs.readFileSync(REPO + 'src/data/coachingTrees.js', 'utf8');
  // Narrow the scan to the `teams: {` block only. E-038c added a
  // `changes_2026: {` block whose team keys would otherwise double the
  // count. Stop at the `},\n\n  changes_2026:` boundary (or at the end
  // of the object).
  const teamsStart = treesMod.indexOf('teams: {');
  if (teamsStart < 0) throw new Error('teams: block not found in coachingTrees.js');
  const changesStart = treesMod.indexOf('changes_2026: {', teamsStart);
  const teamsEnd = changesStart > 0 ? changesStart : treesMod.length;
  const teamsBlock = treesMod.substring(teamsStart, teamsEnd);
  // QA 2026-09-18 08:35 CT: was comparing to calendar-year, so 2027-01-01
  // would fail every build on a day nobody's watching. Compare to the
  // current NFL season instead (rolls over ~March 1, matches
  // fetch-injuries.js semantics).
  const currentYear = currentNflSeason();
  const teamKeys = [];
  const teamKeyRe = /^    ([A-Z]{2,3}):\s*\{/gm;
  let m;
  while ((m = teamKeyRe.exec(teamsBlock)) !== null) teamKeys.push(m[1]);
  if (teamKeys.length !== 32) throw new Error(`expected 32 team keys in coachingTrees.js teams block, found ${teamKeys.length}`);
  // E-038h (2026-09-18): style contract. A team's `style` field must be
  // either `null` (unsourced, renderer omits) OR a non-empty string with a
  // matching `style_source`. `style: ''` was the shape E-038g used to cut
  // the 17 unsourced strings; on 2026-09-18 the live bundle
  // (index-BgTBcjHG.js) rendered 17 blank italic lines because
  // MatchupCenter.jsx:311,318 printed the empty string. Fail hard on the
  // shape, not the count — an empty string is never a legitimate style
  // value, and the renderer now omits null but has no defence against ''.
  const emptyStyleTeams = [];
  for (const slice of teamsBlock.split(/\n(?=    [A-Z]{2,3}:\s*\{)/)) {
    const k = slice.match(/^\s*([A-Z]{2,3}):\s*\{/m);
    if (!k) continue;
    if (/style:\s*''/.test(slice) || /style:\s*""/.test(slice)) emptyStyleTeams.push(k[1]);
  }
  if (emptyStyleTeams.length > 0) {
    throw new Error(`coachingTrees.js contract violation: ${emptyStyleTeams.length} teams carry style: '' — use null for unsourced (renderer omits) or a non-empty string with a matching style_source. Offenders: ${emptyStyleTeams.join(', ')}.`);
  }
  // Count unverified (team, field) rows. 32 teams × 5 fields (hc, oc, dc,
  // trees, style) = 160 total. E-038b (2026-09-18): the 3 role fields are
  // fully verified for 2026 (96/96); the 2 scheme fields are partial —
  // 18 verified for the 9 teams with new 2026 HCs, 46 still inherited
  // from the 2025-2026 baseline. Ratchet is monotone: CEILING only drops
  // as verifications land, never rises.
  let unverified = 0;
  const unverifiedFields = [];
  const slices = teamsBlock.split(/\n(?=    [A-Z]{2,3}:\s*\{)/);
  for (const slice of slices) {
    const keyMatch = slice.match(/^\s*([A-Z]{2,3}):\s*\{/m);
    if (!keyMatch) continue;
    const team = keyMatch[1];
    // E-038d (2026-09-18, QA 09:05): a row that carries
    // `tree_confidence: 'closest-available'` (SHANAHAN as a stand-in
    // for CARROLL on TEN, etc.) is a partial verification — the source
    // says the coach's lineage but our 10 defined trees don't include
    // his home tree. Count the `trees` field as unverified when that
    // flag is set, regardless of trees_verified_on.
    const closestAvailable = /tree_confidence:\s*['"]closest-available['"]/.test(slice);
    for (const field of ['hc', 'oc', 'dc', 'trees', 'style']) {
      const re = new RegExp(`${field}_verified_on:\\s*'(\\d{4})-\\d{2}-\\d{2}'`);
      const rm = slice.match(re);
      const dateOk = rm && parseInt(rm[1], 10) >= currentYear;
      // The `trees` field on a closest-available row does not count as verified
      // even when its verified_on date matches — the tree label is a proxy.
      const confidenceGap = field === 'trees' && closestAvailable;
      // E-038g (2026-09-18, QA Q-048): the style field must also carry a
      // `style_source` URL, not just a fresh `style_verified_on`. A date-only
      // pass on `style` would let unsourced scheme characterisations back in;
      // QA flagged 23 pre-curation style strings (2 still naming schemes:
      // IND `RPO-spread`, PHI `RPO + Fangio defense`) that had no source and
      // no date. Fold source presence into the same unverified count so the
      // ratchet's 23 rows track provenance, not recency alone. Same rule
      // extended to `trees` (Q-043: 20 of 32 team rows were sourced only to
      // Wikipedia season pages; source presence is separately audited).
      const sourceRe = new RegExp(`${field}_source:\\s*['"][^'"]+['"]`);
      const sourceOk = sourceRe.test(slice);
      const sourceGap = (field === 'style' || field === 'trees') && !sourceOk;
      if (!dateOk || confidenceGap || sourceGap) {
        unverified++;
        const tag = confidenceGap ? ' (closest-available)' : sourceGap && dateOk ? ' (no source)' : '';
        unverifiedFields.push(`${team}.${field}${tag}`);
      }
    }
  }
  const CEILING = 47; // 2026-09-18 (E-038g): 23 unsourced trees + 23 unsourced style + 1 closest-available (TEN.trees). Same count as before — E-038g folds `style_source`/`trees_source` presence into the same unverified predicate rather than raising the number, so future date-only additions still trip the gate. Tighten as sourced verifications land.
  if (unverified > CEILING) {
    throw new Error(`${unverified} of 160 (team,field) rows unverified for NFL season ${currentYear} (ratchet ceiling: ${CEILING}). Sample: ${unverifiedFields.slice(0, 10).join(', ')}${unverifiedFields.length > 10 ? ', …' : ''}. Ratchet is monotone — the ceiling only ever drops, never rises.`);
  }
  return `${unverified} of 160 (team,field) rows unverified for NFL season ${currentYear} (ratchet ceiling: ${CEILING})`;
});

// #13 — no parallel staff table (E-038c 2026-09-18).
//
// QA 2026-09-18 08:35 CT caught the class: scripts/build-player-board.js
// held its own `COORDINATOR_MOVES_2026` with stale coach names, and it
// was what the board actually read while coachingTrees.js sat verified
// and ignored. Fix at root: one source of truth. This check guards
// against a parallel table coming back — flags any file under scripts/
// or src/ that defines a top-level `COORDINATOR_MOVES_*` identifier, OR
// that hardcodes one of the specific known-stale coach names outside
// coachingTrees.js.
check('No parallel staff table or stale coach hardcode outside coachingTrees.js', () => {
  const OFFENDERS = [];
  // Set of stale coach names E-038c retired (were current in COORDINATOR_MOVES_2026,
  // no longer current in coachingTrees.js). Any file that mentions one of these
  // as a JS string is either a stale reference or a comment; either way, flag.
  const STALE_NAMES = [
    'Declan Doyle',      // was CHI OC; now BAL OC — hardcoding CHI's OC as Doyle is stale
    'John Morton',       // was DET OC
    'Pete Carroll',      // was LV HC
    'Matt Nagy',         // was KC OC; now NYG OC
    'Frank Smith',       // was MIA OC
    'Terrell Williams',  // was NE DC
    'Al Harris',         // was DAL DC
    'Zach Orr',          // was BAL DC
    'Ken Dorsey',        // was CLE OC
    'Jim Schwartz',      // was CLE DC
    'Kliff Kingsbury',   // was WAS OC
    'Joe Whitt',         // was WAS DC
  ];
  const PARALLEL_TABLE_PATTERNS = [
    /const\s+COORDINATOR_MOVES(?:_\d{4})?\s*=/,   // the exact identifier we just deleted
    /const\s+COACHING_STAFF(?:_\d{4})?\s*=\s*\{/, // future parallel-table shape guess
  ];

  // Walk scripts/ and src/ for .js/.jsx/.mjs files.
  function walk(dir, out) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        walk(p, out);
      } else if (/\.(m?jsx?|mjs)$/.test(entry.name)) {
        out.push(p);
      }
    }
    return out;
  }
  const files = [
    ...walk(REPO + 'scripts', []),
    ...walk(REPO + 'src', []),
  ].filter(f =>
    !f.endsWith('/coachingTrees.js') &&
    !f.includes('/workflows-archive/') &&
    !f.includes('/_archive/') &&
    !f.endsWith('/verify-player-board.mjs') &&  // this file defines STALE_NAMES for the check itself
    // E-038e (2026-09-18): exclude generated data files. `playerBoard2026.js`
    // and `weeklyBoard2026.js` are written by build scripts and legitimately
    // contain every current coach's name in notes / rationale strings —
    // e.g., "Matt Nagy OC (from KC)" on NYG's row. That's Nagy in his
    // current role, not a stale hardcode. Source-file scans still catch
    // real hardcodes; data-file scans false-positive on legitimate
    // per-team notes.
    !f.endsWith('/src/data/playerBoard2026.js') &&
    !f.endsWith('/src/data/weeklyBoard2026.js')
  );

  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const re of PARALLEL_TABLE_PATTERNS) {
      if (re.test(src)) {
        // Cut a small context window for the offender line.
        const m = src.match(re);
        const idx = src.indexOf(m[0]);
        const line = src.substring(0, idx).split('\n').length;
        OFFENDERS.push(`${f.replace(REPO, '')}:${line} — parallel table identifier ${m[0]}`);
      }
    }
    for (const name of STALE_NAMES) {
      // Match the name as a plain string literal (single or double quote).
      const nameRe = new RegExp(`['"\`]${name.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}['"\`]`);
      if (nameRe.test(src)) {
        const line = src.substring(0, src.search(nameRe)).split('\n').length;
        OFFENDERS.push(`${f.replace(REPO, '')}:${line} — hardcoded stale coach "${name}" (retired 2026-09-18 E-038c)`);
      }
    }
  }

  if (OFFENDERS.length > 0) {
    const sample = OFFENDERS.slice(0, 5).join('\n    ');
    throw new Error(`${OFFENDERS.length} parallel-table / stale-coach reference(s) outside coachingTrees.js:\n    ${sample}${OFFENDERS.length > 5 ? `\n    …and ${OFFENDERS.length - 5} more` : ''}`);
  }
  return `${files.length} files scanned — none hardcodes a stale coach or a parallel staff table`;
});

// #14 — Board rows carry non-null coach names matching coachingTrees.js
// AND coordinator_is_new_2026 non-null on teams that have a changes_2026
// entry. E-038e (2026-09-18): peer QA 09:35 caught the class — the board
// had been shipping with 100% null hc_name/oc_name/dc_name because
// loadCoachingTrees() regex-parsed the JS text and stopped matching when
// E-038 changed the row shape. The 13/13 verifier stayed green through
// two commits because no check ever read a board row's coach fields.
// This is the E-023 lesson again: a green gate that does not assert the
// field is not a gate.
check('Board rows carry non-null coach names matching coachingTrees.js', () => {
  const teams = COACHING.teams || {};
  const changes = COACHING.changes_2026 || {};

  const skillRows = PLAYER_BOARD_2026.filter(r => r.pos && r.pos !== 'K' && r.pos !== 'DEF');
  if (skillRows.length === 0) throw new Error('no skill rows on the board — cannot verify coach names');

  const nullNames = [];
  const wrongNames = [];
  const nullChanges = [];
  for (const r of skillRows) {
    const staff = teams[r.team_2026];
    if (!staff) continue; // unknown team code — separate check would flag
    for (const role of [['hc', 'hc_name'], ['oc', 'oc_name'], ['dc', 'dc_name']]) {
      const [k, field] = role;
      if (r[field] == null) { nullNames.push(`${r.name}.${field}`); continue; }
      if (r[field] !== staff[k]) wrongNames.push(`${r.name}.${field}: board='${r[field]}' tree='${staff[k]}'`);
    }
    if (changes[r.team_2026] && r.coordinator_is_new_2026 === null) {
      nullChanges.push(`${r.name} (${r.team_2026})`);
    }
  }
  if (nullNames.length > 0) {
    const sample = nullNames.slice(0, 5).join(', ');
    throw new Error(`${nullNames.length} of ${skillRows.length * 3} skill (row, coach-field) rows are null. Sample: ${sample}. Class: E-023 — loader silently returned {}; the board's coach-name write blocks never fired.`);
  }
  if (wrongNames.length > 0) {
    const sample = wrongNames.slice(0, 5).join('\n    ');
    throw new Error(`${wrongNames.length} skill rows carry a coach name that disagrees with coachingTrees.js:\n    ${sample}`);
  }
  if (nullChanges.length > 0) {
    const sample = nullChanges.slice(0, 5).join(', ');
    throw new Error(`${nullChanges.length} skill rows on teams with a changes_2026 entry carry coordinator_is_new_2026: null. Sample: ${sample}. The changes_2026 join is broken.`);
  }
  return `${skillRows.length} skill rows: all coach names match coachingTrees.js; ${Object.keys(changes).length} changes_2026 teams all populated`;
});

// #15 — starter slots on rosters2026.js never hold a designated-out player
//
// E-042 (2026-09-19): QA 2026-09-19 07:45 flagged 6 offensive starter slots
// in rosters2026.js pointing at players designated Out for Week 3 —
// ATL QB Penix, BUF WR1 DJ Moore, HOU WR1 Nico Collins, MIN QB Kyler
// Murray, SEA QB Sam Darnold, WAS TE Chig Okonkwo. The depth-chart-only
// picker in fetch-nflverse-roster-base.js never consulted the
// availability feed. Fix at source (picker demotes to next snap-share
// candidate with a `starter_reason` note) + a shipped-artifact assert
// here: no starter slot on either side of the ball can be an out player
// as of the current availability_2026.json snapshot. Same lesson as
// [green-gate-must-assert-the-field]: gate the exact field on the
// shipped file, not a proxy upstream.
check('No starter slot holds a player designated Out/IR/PUP/NFI/SUSP', () => {
  const availById = AVAIL_DOC.players || {};
  const OUT_S = new Set(['IR', 'PUP', 'NFI', 'SUSP']);
  const OUT_GD = new Set(['O', 'Out']);
  const offenders = [];
  for (const [team, r] of Object.entries(ROSTERS)) {
    for (const side of ['offense', 'defense']) {
      for (const p of r[side] || []) {
        if (!p.gsis_id) continue;
        const a = availById[p.gsis_id];
        if (!a) continue;
        const s = String(a.status || '').toUpperCase();
        const gd = String(a.game_designation || '');
        const reason = OUT_S.has(s) ? s : (OUT_GD.has(gd) ? 'Out' : null);
        if (reason) offenders.push(`${team} ${p.pos} ${p.name} (${reason})`);
      }
    }
  }
  if (offenders.length > 0) {
    const sample = offenders.slice(0, 8).join(', ');
    throw new Error(`${offenders.length} starter slot(s) hold a designated-out player: ${sample}${offenders.length > 8 ? ', …' : ''}. Fix at fetch-nflverse-roster-base.js (E-042 picker) — do not paper over with a manual roster edit.`);
  }
  const totalStarters = Object.values(ROSTERS).reduce((n, r) => n + (r.offense?.length || 0) + (r.defense?.length || 0), 0);
  return `${totalStarters} starter slots across 32 teams; 0 designated-out (availability generated ${AVAIL_DOC.meta?.generated || 'unknown'})`;
});

// #16 — rosters were reconciled against the shipped availability snapshot
//
// E-044 (2026-09-20): rosters cron runs 3x/week; availability cron runs
// every 4h. A designation change between roster builds ships Out
// starters (5 slots on 09-20). Fix is the reconcile-rosters-availability
// step in data-board.yml, which re-picks against ship-time availability
// and updates ROSTERS_META.availability_stamp. This check asserts the
// step actually ran and used the same availability snapshot the board
// is about to ship with — otherwise a later-added workflow could
// forget the step and drift would return.
check('rosters2026.js reconciled against shipped availability_2026.json', () => {
  if (!ROSTERS_META) {
    throw new Error('rosters2026.js does not export ROSTERS_META — the roster build predates E-044 (2026-09-20). Rebuild rosters, then re-run this check.');
  }
  const rosterStamp = ROSTERS_META.availability_stamp;
  const availStamp = AVAIL_DOC.meta?.generated;
  if (!rosterStamp) throw new Error('ROSTERS_META.availability_stamp is missing — reconcile step did not run.');
  if (!availStamp) throw new Error('availability_2026.json meta.generated is missing — cannot compare.');
  if (rosterStamp !== availStamp) {
    throw new Error(`ROSTERS_META.availability_stamp (${rosterStamp}) does not match availability_2026.json meta.generated (${availStamp}) — the reconcile step ran against a different availability snapshot than the board is about to ship with. Re-run \`npm run data:reconcile-rosters\` before the board build.`);
  }
  const reconciledBy = ROSTERS_META.reconciled_by || 'unknown';
  const swaps = ROSTERS_META.swaps_this_run ?? '?';
  const noBackup = ROSTERS_META.no_backup_this_run ?? '?';
  return `rosters reconciled by ${reconciledBy} against availability ${availStamp} (${swaps} swap(s), ${noBackup} no-backup slot(s))`;
});

// #17 — vacant starter slots stay under a threshold
//
// Q-058 (2026-09-20): the E-044 reconcile step now marks a slot vacant
// (gsis_id=null, starter_reason='no available backup') when every
// candidate in the pool is Out/IR/PUP/NFI/SUSP. Check #15 accepts
// vacants because "vacant" is a truthful state — but a real data
// problem (a whole team's roster designated Out, a pool that
// collapsed to zero for a structural reason) would silently ship as
// 32 vacants if nothing counted them. Threshold picked at 8 per
// peer's guidance: covers the natural cadence-drift noise (a handful
// of thin-pool teams a given week) without letting a systemic
// collapse through.
// #18 — schedule delta-null assert (E-045 2026-09-21)
//
// QA (09:05 CT) caught the Monday schedule refresh (run 7034753)
// silently dropping `surface` on 14 Week-2 games (NO_BAL / MIN_CHI
// grass → null; PIT_NE / GB_NYJ / CAR_ATL fieldturf → null; +9 more).
// Zero impact today because surface is carried but not scored — but
// the moment a scoring term reads surface, it silently sees a null.
// fetch-schedule.js now carries forward from HEAD when upstream flips
// non-null → null; this check is the belt-and-suspenders: read
// HEAD:src/data/schedule2026.js and the currently-checked-out file,
// walk each game_id, fail if any of {roof, surface, venue_tz} that
// was non-null before is null now.
check('Schedule fields never regress non-null → null (E-045)', () => {
  const SCHEDULE_PATH = REPO + 'src/data/schedule2026.js';
  const CARRIED_FIELDS = ['roof', 'surface', 'venue_tz'];
  let prevSrc;
  try {
    prevSrc = execFileSync('git', ['show', 'HEAD:src/data/schedule2026.js'], { encoding: 'utf8', cwd: REPO, maxBuffer: 32 * 1024 * 1024 });
  } catch (e) {
    return 'no prior committed schedule to compare against — skipped';
  }
  let curSrc;
  try {
    curSrc = fs.readFileSync(SCHEDULE_PATH, 'utf8');
  } catch (e) {
    throw new Error(`could not read current ${SCHEDULE_PATH}: ${e.message}`);
  }
  function parseSchedule(src, label) {
    const m = src.match(/export const SCHEDULE_\d+ = (\{[\s\S]*?\n\});\s*$/m);
    if (!m) throw new Error(`could not parse ${label} schedule — export const SCHEDULE_XXXX = {...} block not found`);
    return JSON.parse(m[1]);
  }
  const prev = parseSchedule(prevSrc, 'HEAD');
  const cur = parseSchedule(curSrc, 'current');
  const gather = (obj) => {
    const out = new Map();
    for (const wArr of Object.values(obj.byWeek || {})) for (const g of wArr) if (g?.game_id && !out.has(g.game_id)) out.set(g.game_id, g);
    for (const t of Object.values(obj.teams || {})) for (const g of (t.games || [])) if (g?.game_id && !out.has(g.game_id)) out.set(g.game_id, g);
    return out;
  };
  const prevIdx = gather(prev);
  const curIdx = gather(cur);
  const regressions = [];
  for (const [gid, curRec] of curIdx) {
    const prevRec = prevIdx.get(gid);
    if (!prevRec) continue; // new game — nothing to regress against
    for (const f of CARRIED_FIELDS) {
      const wasNonNull = prevRec[f] != null && prevRec[f] !== '';
      const nowNull = curRec[f] == null || curRec[f] === '';
      if (wasNonNull && nowNull) {
        regressions.push(`${gid} ${f}: ${JSON.stringify(prevRec[f])} → null`);
      }
    }
  }
  if (regressions.length > 0) {
    const sample = regressions.slice(0, 10).join(', ');
    throw new Error(`${regressions.length} schedule field regression(s) — non-null in HEAD, null now. Sample: ${sample}${regressions.length > 10 ? ', …' : ''}. fetch-schedule.js (E-045) should carry these forward; if this check is firing, the carry-forward step failed to load HEAD or its parser missed the shape.`);
  }
  return `${curIdx.size} game_ids compared to HEAD; 0 roof/surface/venue_tz regressions`;
});

check('Vacant starter slots stay under threshold', () => {
  const VACANT_CEILING = 8;
  const vacancies = [];
  for (const [team, r] of Object.entries(ROSTERS)) {
    for (const side of ['offense', 'defense']) {
      for (const p of r[side] || []) {
        // Q-059 (2026-09-20): both null and empty-string gsis_id are
        // vacant. The reconcile step sets null when it intentionally
        // marks a slot vacant; the roster build's phantom-slot filter
        // (Q-059) now prevents unmarked "" rows from shipping, but
        // check #17 also handles the empty-string shape so an older
        // roster that predates the filter still gets caught here
        // instead of silently passing.
        if (p.gsis_id == null || p.gsis_id === '') vacancies.push(`${team} ${p.pos}`);
      }
    }
  }
  if (vacancies.length > VACANT_CEILING) {
    const sample = vacancies.slice(0, 12).join(', ');
    throw new Error(`${vacancies.length} vacant starter slot(s) — exceeds ceiling ${VACANT_CEILING}. Sample: ${sample}${vacancies.length > 12 ? ', …' : ''}. Look at rosters2026.js candidate pools for the affected positions; a systemic collapse (whole team designated Out, source-data outage, wrong position mapping) is more likely than a real cluster of Out designations.`);
  }
  return `${vacancies.length} vacant slot(s) (ceiling: ${VACANT_CEILING})${vacancies.length ? ` — ${vacancies.join(', ')}` : ''}`;
});

// #23 — The weekly base learns from the player's own 2026 games (2026-11-22,
// Mason: "I want the player's number to learn from the season"). Numbered 23
// because part 6's one-slot check is #22 (QA L-4, 2026-11-23).
// Independent of the builder: the positions are derived here from the
// committed test result (data/backtests/player-learning.json: a position
// learns when its interval clears zero), and every row is checked exactly,
// with no share threshold (QA L-2):
//   - the prior is the player board's projection_pts / 17;
//   - a learned base equals (K x prior + points_2026) / (K + games_2026);
//   - games_2026 and points_2026 match the actuals on disk for the weeks
//     before the row's week. The one allowed difference: the actuals file is
//     newer than the one the board used and holds MORE earlier games (games
//     graded since the build). Fewer games, or the same games with other
//     points, is red whatever the file's age.
//   - L-2b (QA, 2026-11-26; built 2026-12-31): "more games" is allowed only
//     from a week that was not complete when the board was built
//     (META.learning.complete_weeks). Every game from a week that was
//     complete then must be counted, and points_2026 must lie between the
//     points of those games plus the newer games' negatives and the same
//     plus their positives (L-2c: a game can score below zero).
//     Before this, with a newer file, a board that dropped the latest game,
//     learned nothing or carried impossible points passed.
//   - a position the test does not clear never learns.
check('Weekly base learns from 2026 games, positions from the committed test', () => {
  if (!WEEKLY_BOARD || !ACTUALS_DOC) throw new Error('weekly board or actuals not readable');
  const problems = [];
  let bt = null;
  try { bt = JSON.parse(fs.readFileSync(REPO + 'data/backtests/player-learning.json', 'utf8')); }
  catch (e) { throw new Error(`data/backtests/player-learning.json not readable: ${e.message}`); }
  const K = bt.k_design;
  const LEARN = new Set(Object.entries(bt.design_minus_pace_by_pos || {}).filter(([, v]) => Array.isArray(v.ci95) && v.ci95[1] < 0).map(([p]) => p));
  const metaPos = new Set(WEEKLY_META?.learning?.positions || []);
  if (WEEKLY_META?.learning?.k !== K) problems.push(`META.learning.k is ${JSON.stringify(WEEKLY_META?.learning?.k)}, the committed test used K ${K}`);
  if (metaPos.size !== LEARN.size || [...LEARN].some(p => !metaPos.has(p))) problems.push(`META.learning.positions is [${[...metaPos].join(', ')}], the committed test clears [${[...LEARN].join(', ')}]`);
  const games = new Map();
  for (const r of ACTUALS_DOC.rows) {
    if (r.fantasy_points_graded == null) continue;
    if (!games.has(r.gsis_id)) games.set(r.gsis_id, []);
    games.get(r.gsis_id).push(r);
  }
  const prior = new Map(PLAYER_BOARD_2026.filter(p => p.gsis_id && p.projection_pts != null).map(p => [p.gsis_id, p.projection_pts / 17]));
  const builtFrom = WEEKLY_META?.learning?.actuals_generated ?? null;
  const onDisk = ACTUALS_DOC.meta?.generated_at || ACTUALS_DOC.meta?.generated_utc || null;
  const newer = builtFrom != null && onDisk != null && onDisk > builtFrom;
  const builtComplete = Array.isArray(WEEKLY_META?.learning?.complete_weeks) ? new Set(WEEKLY_META.learning.complete_weeks) : null;
  const r2 = x => Math.round(x * 100) / 100;
  let checked = 0, learned = 0, drift = 0;
  const bad = { prior: [], arithmetic: [], actuals: [], position: [] };
  const note = (arr, msg) => { arr.push(msg); };
  for (const r of WEEKLY_BOARD) {
    if (r.weekly_value == null || !r.weekly_value_components || !prior.has(r.gsis_id)) continue;
    const c = r.weekly_value_components;
    const p25 = r2(prior.get(r.gsis_id));
    checked++;
    const n = c.games_2026 || 0;
    if (n) {
      learned++;
      if (!LEARN.has(r.pos)) note(bad.position, `${r.name} wk${r.week} ${r.pos}`);
      if (Math.abs((c.prior_pace ?? NaN) - p25) > 0.011) note(bad.prior, `${r.name} wk${r.week}: prior ${c.prior_pace}, board ${p25}`);
      const expect = r2((K * prior.get(r.gsis_id) + c.points_2026) / (K + n));
      if (Math.abs(expect - c.base_weekly_pace) > 0.011) note(bad.arithmetic, `${r.name} wk${r.week}: base ${c.base_weekly_pace}, (K x prior + points) / (K + games) = ${expect}`);
    } else if (Math.abs(c.base_weekly_pace - p25) > 0.011) {
      note(bad.prior, `${r.name} wk${r.week}: unlearned base ${c.base_weekly_pace}, prior ${p25}`);
    }
    if (!LEARN.has(r.pos)) continue;
    const g = (games.get(r.gsis_id) || []).filter(x => x.week < r.week);
    const pts = r2(g.reduce((s2, x) => s2 + x.fantasy_points_graded, 0));
    if (g.length === n) {
      if (n && Math.abs(pts - c.points_2026) > 0.011) note(bad.actuals, `${r.name} wk${r.week}: points_2026 ${c.points_2026}, actuals ${pts}`);
    } else if (g.length > n && newer) {
      if (!builtComplete) { note(bad.actuals, `${r.name} wk${r.week}: actuals newer than the board, and META.learning.complete_weeks is missing`); continue; }
      const gFixed = g.filter(x => builtComplete.has(x.week));
      const gNewer = g.filter(x => !builtComplete.has(x.week));
      const ptsFixed = gFixed.reduce((s2, x) => s2 + x.fantasy_points_graded, 0);
      // L-2c (QA, 2026-12-31): a newer game can score below zero, so the
      // bounds are the fixed games plus the newer games' negatives (low) and
      // positives (high), not "fixed" to "all".
      const lo = r2(ptsFixed + gNewer.reduce((s2, x) => s2 + Math.min(0, x.fantasy_points_graded), 0));
      const hi = r2(ptsFixed + gNewer.reduce((s2, x) => s2 + Math.max(0, x.fantasy_points_graded), 0));
      if (n < gFixed.length) note(bad.actuals, `${r.name} wk${r.week}: games_2026 ${n}, but ${gFixed.length} games before week ${r.week} are from weeks complete at the build`);
      else if (c.points_2026 < lo - 0.011 || c.points_2026 > hi + 0.011) note(bad.actuals, `${r.name} wk${r.week}: points_2026 ${c.points_2026}, outside ${lo} to ${hi} (games from weeks complete at the build, plus the newer games' negatives and positives)`);
      else drift++;
    } else {
      note(bad.actuals, `${r.name} wk${r.week}: games_2026 ${n}, actuals before week ${r.week}: ${g.length}`);
    }
  }
  for (const [k, arr] of Object.entries(bad)) if (arr.length) problems.push(`${arr.length} row(s) fail the ${k} check (e.g. ${arr.slice(0, 3).join('; ')})`);
  if (learned === 0 && LEARN.size) problems.push('no row learns from a 2026 game');
  if (problems.length) throw new Error(problems.join('; '));
  return `${checked} scored rows checked exactly; ${learned} learn (positions from the committed test: ${[...LEARN].join(', ')}; K ${K})${drift ? `; ${drift} rows have games graded since the build (actuals ${onDisk}, board used ${builtFrom}): fixed at the next board run` : ''}`;
});

const passed = results.filter(r => r.pass).length;
console.log(`\n${'='.repeat(60)}`);
console.log(`Task acceptance: ${passed}/${results.length} checks passed`);
console.log(`${'='.repeat(60)}`);
if (passed !== results.length) process.exit(1);
