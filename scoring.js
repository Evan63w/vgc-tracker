// Tables: Play! Pokémon 2027 Championship Series event pages, accessed 2026-11-20.
export const GROUPS = [
  { id: 'major', label: 'Regional + International', limit: 5 },
  { id: 'online', label: 'Global + Grand', limit: 4 },
  { id: 'challenge', label: 'League Challenge', limit: 4 },
  { id: 'cup', label: 'League Cup', limit: 4 }
];

export const EVENT_TYPES = {
  regional: { label: 'Regional Championship', group: 'major', table: 'regional' },
  special: { label: 'Special Championship', group: 'major', table: 'regional' },
  international: { label: 'International Championship', group: 'major', table: 'international' },
  global: { label: 'Global Challenge', group: 'online', table: 'online' },
  grand: { label: 'Grand Challenge', group: 'online', table: 'online' },
  challenge: { label: 'League / Pokémon Challenge', group: 'challenge', table: 'challenge' },
  cup: { label: 'League / Pokémon Cup', group: 'cup', table: 'cup' }
};

// Each row is [last placement, minimum attendance, points].
const TABLES = {
  challenge: [[1, 0, 15], [2, 4, 12], [4, 8, 10], [8, 14, 8], [16, 25, 6], [32, 48, 4]],
  cup: [[1, 0, 50], [2, 4, 40], [4, 8, 32], [8, 17, 25], [16, 48, 20], [32, 80, 16], [64, 128, 13]],
  regional: [[1, 0, 350], [2, 4, 325], [4, 8, 300], [8, 17, 280], [16, 33, 200], [32, 65, 160], [64, 129, 120], [128, 257, 80], [256, 513, 60], [512, 1025, 45], [1024, 2049, 22]],
  international: [[1, 0, 500], [2, 4, 480], [4, 8, 420], [8, 17, 380], [16, 33, 300], [32, 65, 240], [64, 129, 180], [128, 257, 140], [256, 513, 100], [512, 1025, 85], [1024, 2049, 42]],
  online: [[1, 0, 75], [2, 8, 65], [4, 17, 54], [8, 33, 52], [16, 48, 25], [32, 65, 13], [64, 128, 11], [128, 257, 7], [256, 513, 5], [512, 1025, 4], [1024, 2049, 3]]
};

export function maxPointsForGroup(groupId) {
  const group = GROUPS.find((item) => item.id === groupId);
  if (!group) throw new Error(`Unknown event group: ${groupId}`);
  const tables = Object.values(EVENT_TYPES).filter((type) => type.group === groupId).map((type) => TABLES[type.table]);
  return group.limit * Math.max(...tables.flatMap((table) => table.map((row) => row[2])));
}

export function inferLocation(name) {
  const marker = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|q[1-4]|quarter\s*[1-4]|[1-4](?:st|nd|rd|th)?\s+quarter)\b/i.exec(name);
  if (!marker) return '';
  return name.slice(0, marker.index).trim().replace(/[\s,|:–—-]+$/u, '').trim();
}

export function backfillLocations(results) {
  return results.map((result) => Object.hasOwn(result, 'location') ? result : { ...result, location: inferLocation(result.name) });
}

export function parseBackup(text) {
  const data = JSON.parse(text);
  if (!data || data.version !== 1 || !Array.isArray(data.results)) throw new Error('This is not a valid Road to Chicago backup.');
  const ids = new Set();
  for (const result of data.results) {
    const error = validateResult(result);
    if (error) throw new Error(`Invalid result in saved data: ${error}`);
    if (ids.has(result.id)) throw new Error('Saved data contains duplicate result IDs.');
    ids.add(result.id);
  }
  return backfillLocations(data.results);
}

export function isUpcoming(result) {
  return result.status === 'upcoming';
}

export function backfillRegulations(results) {
  return results.map((result) => Object.hasOwn(result, 'regulation') ? result : {
    ...result, regulation: isUpcoming(result) ? 'M-D' : 'M-C'
  });
}

export function validateResult(result) {
  if (!result || typeof result !== 'object') return 'Invalid result.';
  if (typeof result.id !== 'string' || !result.id.trim() || result.id.length > 200) return 'A valid result ID is required.';
  if (typeof result.name !== 'string' || !result.name.trim() || result.name.length > 120) return 'Enter a tournament name (up to 120 characters).';
  if (result.location !== undefined && (typeof result.location !== 'string' || result.location.length > 120)) return 'Location must be text of up to 120 characters.';
  if (result.regulation !== undefined && (typeof result.regulation !== 'string' || result.regulation.length > 120)) return 'Regulation must be text of up to 120 characters.';
  if (!Object.hasOwn(EVENT_TYPES, result.type)) return 'Choose a valid event type.';
  if (typeof result.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(result.date)) return 'Enter a valid tournament date.';
  const date = new Date(`${result.date}T00:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== result.date) return 'Enter a valid tournament date.';
  if (result.status !== undefined && result.status !== 'upcoming' && result.status !== 'completed') return 'Choose a valid event status.';
  if (isUpcoming(result)) {
    if (result.placement !== null || result.attendance !== null || result.manualPoints !== null) return 'Upcoming events cannot have a placement, attendance, or points.';
  } else {
    if (!Number.isSafeInteger(result.placement) || result.placement < 1) return 'Enter a valid final placement.';
    if (!Number.isSafeInteger(result.attendance) || result.attendance < 1) return 'Enter the number of eligible competitors.';
    if (result.placement > result.attendance) return 'Placement cannot exceed the number of competitors.';
  }
  if (typeof result.team !== 'string' || result.team.length > 12000) return 'Team must be text of up to 12,000 characters.';
  if (result.notes !== undefined && (typeof result.notes !== 'string' || result.notes.length > 12000)) return 'Tournament notes must be text of up to 12,000 characters.';
  if (result.rounds !== undefined) {
    if (!Array.isArray(result.rounds)) return 'Rounds must be a list.';
    const numbers = new Set();
    for (const round of result.rounds) {
      if (!round || typeof round !== 'object' || !Number.isSafeInteger(round.number) || round.number < 1) return 'Enter a valid round number.';
      if (numbers.has(round.number)) return 'Round numbers must be unique.';
      numbers.add(round.number);
      if (!['', 'W', 'L'].includes(round.outcome)) return 'Choose a valid round outcome.';
      if (!Array.isArray(round.games) || round.games.length !== 3 || round.games.some((game) => !['', 'W', 'L'].includes(game))) return 'Choose a valid winner for each game.';
      if (typeof round.team !== 'string' || round.team.length > 12000) return 'Opposing team must be text of up to 12,000 characters.';
      if (typeof round.notes !== 'string' || round.notes.length > 12000) return 'Round notes must be text of up to 12,000 characters.';
    }
  }
  if (result.manualPoints !== null && (!Number.isSafeInteger(result.manualPoints) || result.manualPoints < 0)) return 'Official points must be a non-negative whole number.';
  return null;
}

export function scoreEvent(result) {
  const error = validateResult(result);
  if (error) throw new Error(error);
  if (isUpcoming(result)) return { points: 0, explanation: 'Upcoming event: enter your result after the tournament.' };
  if (result.manualPoints !== null) return { points: result.manualPoints, explanation: `Official points entered manually: ${result.manualPoints} CP.` };
  const row = TABLES[EVENT_TYPES[result.type].table].find(([last]) => result.placement <= last);
  if (!row) return { points: 0, explanation: 'No points are listed for this placement.' };
  const [, kicker, points] = row;
  if (result.attendance < kicker) {
    return { points: 0, explanation: `0 CP: this placement requires at least ${kicker} eligible competitors (kicker).` };
  }
  return { points, explanation: kicker ? `${points} CP: the ${kicker}-competitor kicker is met.` : `${points} CP for this placement.` };
}

export function summarize(results) {
  const groups = {};
  const counted = new Set();
  for (const group of GROUPS) {
    const ranked = results.filter((result) => !isUpcoming(result) && EVENT_TYPES[result.type].group === group.id)
      .map((result) => ({ result, points: scoreEvent(result).points }))
      .filter((entry) => entry.points > 0)
      .sort((a, b) => b.points - a.points || a.result.date.localeCompare(b.result.date) || a.result.id.localeCompare(b.result.id))
      .slice(0, group.limit);
    for (const entry of ranked) counted.add(entry.result.id);
    groups[group.id] = { count: ranked.length, total: ranked.reduce((sum, entry) => sum + entry.points, 0) };
  }
  return { total: Object.values(groups).reduce((sum, group) => sum + group.total, 0), groups, counted };
}

export function calculatePointGains(results) {
  const gains = new Map();
  const pools = new Map(GROUPS.map((group) => [group.id, { limit: group.limit, points: [] }]));
  const chronological = results.map((result, index) => ({ result, index })).filter(({ result }) => !isUpcoming(result))
    .sort((a, b) => a.result.date.localeCompare(b.result.date) || a.index - b.index);

  for (const { result } of chronological) {
    const points = scoreEvent(result).points;
    const pool = pools.get(EVENT_TYPES[result.type].group);
    const replaced = pool.points.length < pool.limit ? 0 : pool.points[pool.points.length - 1];
    const gain = Math.max(0, points - replaced);
    gains.set(result.id, gain);
    if (gain > 0) {
      pool.points.push(points);
      pool.points.sort((a, b) => b - a);
      if (pool.points.length > pool.limit) pool.points.pop();
    }
  }
  return gains;
}

// A season runs July through June and is named for the year it ends in (Oct 2026 -> 2027, Jan 2026 -> 2026).
export function seasonOf(date) {
  const year = Number(date.slice(0, 4));
  return String(Number(date.slice(5, 7)) >= 7 ? year + 1 : year);
}

export function listSeasons(results) {
  return [...new Set(results.map((result) => seasonOf(result.date)))].sort();
}

// Best-finish limits apply within each season, so combined views sum independent season summaries.
export function summarizeSeasons(results) {
  const seasons = listSeasons(results);
  const merged = { total: 0, groups: Object.fromEntries(GROUPS.map((group) => [group.id, { count: 0, total: 0 }])), counted: new Set(), seasons: Math.max(seasons.length, 1) };
  for (const season of seasons) {
    const summary = summarize(results.filter((result) => seasonOf(result.date) === season));
    merged.total += summary.total;
    for (const group of GROUPS) {
      merged.groups[group.id].count += summary.groups[group.id].count;
      merged.groups[group.id].total += summary.groups[group.id].total;
    }
    for (const id of summary.counted) merged.counted.add(id);
  }
  return merged;
}

export function calculateSeasonGains(results) {
  const gains = new Map();
  for (const season of listSeasons(results)) {
    for (const [id, gain] of calculatePointGains(results.filter((result) => seasonOf(result.date) === season))) gains.set(id, gain);
  }
  return gains;
}
