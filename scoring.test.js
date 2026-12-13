import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreEvent, summarize, validateResult, inferLocation, parseBackup, backfillLocations, backfillRegulations, calculatePointGains, maxPointsForGroup, seasonOf, summarizeSeasons } from './scoring.js';

const base = { id: '1', name: 'Test event', type: 'regional', date: '2026-11-20', placement: 1, attendance: 1, team: 'Pikachu', manualPoints: null };
test('backup parsing validates published snapshots and legacy locations', () => {
  const backup = (results) => JSON.stringify({ version: 1, results });
  assert.equal(parseBackup(backup([{ ...base, name: 'Store November Cup' }]))[0].location, 'Store');
  assert.throws(() => parseBackup(backup([base, base])), /duplicate result IDs/);
  assert.throws(() => parseBackup(backup([{ ...base, placement: 0 }])), /Invalid result/);
  assert.throws(() => parseBackup(JSON.stringify({ version: 2, results: [] })), /not a valid/);
});
const tables = {
  challenge: [[1, 0, 15], [2, 4, 12], [4, 8, 10], [8, 14, 8], [16, 25, 6], [32, 48, 4]],
  cup: [[1, 0, 50], [2, 4, 40], [4, 8, 32], [8, 17, 25], [16, 48, 20], [32, 80, 16], [64, 128, 13]],
  regional: [[1, 0, 350], [2, 4, 325], [4, 8, 300], [8, 17, 280], [16, 33, 200], [32, 65, 160], [64, 129, 120], [128, 257, 80], [256, 513, 60], [512, 1025, 45], [1024, 2049, 22]],
  international: [[1, 0, 500], [2, 4, 480], [4, 8, 420], [8, 17, 380], [16, 33, 300], [32, 65, 240], [64, 129, 180], [128, 257, 140], [256, 513, 100], [512, 1025, 85], [1024, 2049, 42]],
  global: [[1, 0, 75], [2, 8, 65], [4, 17, 54], [8, 33, 52], [16, 48, 25], [32, 65, 13], [64, 128, 11], [128, 257, 7], [256, 513, 5], [512, 1025, 4], [1024, 2049, 3]]
};

for (const [type, rows] of Object.entries(tables)) {
  test(`${type}: every placement tier and kicker boundary`, () => {
    let first = 1;
    for (const [last, kicker, points] of rows) {
      for (const placement of new Set([first, last])) {
        assert.equal(scoreEvent({ ...base, type, placement, attendance: Math.max(kicker, placement) }).points, points);
        if (kicker > placement) assert.equal(scoreEvent({ ...base, type, placement, attendance: kicker - 1 }).points, 0);
      }
      first = last + 1;
    }
    assert.equal(scoreEvent({ ...base, type, placement: first, attendance: first * 2 }).points, 0);
  });
}

test('special and grand use their corresponding tables', () => {
  assert.equal(scoreEvent({ ...base, type: 'special' }).points, 350);
  assert.equal(scoreEvent({ ...base, type: 'grand' }).points, 75);
});

test('best finishes use points and share only the correct pools', () => {
  const result = (id, type, manualPoints) => ({ ...base, id, type, manualPoints });
  const events = [
    result('r1', 'regional', 100), result('r2', 'regional', 90), result('r3', 'special', 80),
    result('r4', 'international', 70), result('r5', 'international', 60), result('r6', 'regional', 50),
    ...[1, 2, 3, 4, 5].map((n) => result(`o${n}`, n === 5 ? 'grand' : 'global', n)),
    ...[1, 2, 3, 4, 5].map((n) => result(`c${n}`, 'challenge', n)),
    ...[1, 2, 3, 4, 5].map((n) => result(`p${n}`, 'cup', n))
  ];
  const summary = summarize(events);
  assert.equal(summary.groups.major.total, 400);
  assert.equal(summary.groups.online.total, 14);
  assert.equal(summary.groups.challenge.total, 14);
  assert.equal(summary.groups.cup.total, 14);
  assert.equal(summary.total, 442);
  assert.equal(summary.counted.has('r6'), false);
  assert.equal(summary.counted.has('o5'), true);
});

test('zero points do not fill a slot and overrides may be zero', () => {
  const zero = { ...base, manualPoints: 0 };
  assert.equal(scoreEvent(zero).points, 0);
  assert.equal(summarize([zero]).groups.major.count, 0);
});

test('rejects invalid and impossible results', () => {
  for (const change of [{ placement: 0 }, { placement: 2, attendance: 1 }, { date: '2026-02-30' }, { type: 'bogus' }, { manualPoints: -1 }, { team: null }, { name: ' ' }, { attendance: Number.MAX_SAFE_INTEGER + 1 }]) {
    assert.ok(validateResult({ ...base, ...change }));
  }
});

test('accepts full team pastes and optional notes while retaining legacy results', () => {
  const team = 'Flutter Mane @ Booster Energy\nAbility: Protosynthesis\nLevel: 50\nTera Type: Fairy\nEVs: 252 SpA / 4 SpD / 252 Spe\nTimid Nature\n- Moonblast\n- Protect\n\nOgerpon-Wellspring (F) @ Wellspring Mask\nAbility: Water Absorb\n- Ivy Cudgel';
  assert.equal(validateResult(base), null);
  assert.equal(validateResult({ ...base, team, notes: 'Round 1: rain\nRound 2: trick room' }), null);
  assert.equal(scoreEvent({ ...base, team, notes: '' }).points, 350);
  assert.ok(validateResult({ ...base, notes: 12 }));
  assert.ok(validateResult({ ...base, notes: 'x'.repeat(12001) }));
  assert.ok(validateResult({ ...base, team: 'x'.repeat(12001) }));
});

test('validates optional round results and preserves incomplete games', () => {
  const round = { number: 1, outcome: 'W', games: ['W', 'L', 'W'], team: 'Pikachu @ Light Ball\n- Thunderbolt', notes: 'Close game' };
  assert.equal(validateResult(base), null);
  assert.equal(validateResult({ ...base, rounds: [round, { ...round, number: 3, outcome: '', games: ['', '', ''], team: '', notes: '' }] }), null);
  assert.equal(validateResult({ ...base, status: 'upcoming', placement: null, attendance: null, rounds: [round] }), null);
  for (const rounds of [
    null, [null], [round, round], [{ ...round, number: 0 }], [{ ...round, number: 1.5 }],
    [{ ...round, outcome: 'T' }], [{ ...round, games: ['W', 'L'] }],
    [{ ...round, games: ['W', 'L', 'invalid'] }], [{ ...round, team: null }],
    [{ ...round, notes: 'x'.repeat(12001) }]
  ]) assert.ok(validateResult({ ...base, rounds }), JSON.stringify(rounds));
});

test('infers location before month or quarter and leaves ambiguous names blank', () => {
  for (const [name, expected] of [
    ['Fourth Emerald Games November Challenge', 'Fourth Emerald Games'],
    ['Fourth Emerald Games - Nov. Cup', 'Fourth Emerald Games'],
    ['Store Q1 Cup', 'Store'],
    ['Store Quarter 4 Challenge', 'Store'],
    ['Store 3rd Quarter Cup', 'Store'],
    ['Mayhem Games December Cup', 'Mayhem Games'],
    ['November Challenge', ''],
    ['Portland Regional Championships', '']
  ]) assert.equal(inferLocation(name), expected, name);
});

test('backfill preserves explicitly set or cleared locations and other fields', () => {
  const legacy = { ...base, name: 'Fourth Emerald Games November Challenge', notes: 'matchup notes' };
  const withLocation = { ...base, id: '2', name: 'Old Name November Cup', location: 'Chosen' };
  const cleared = { ...base, id: '3', name: 'Old Name Q1 Cup', location: '' };
  const migrated = backfillLocations([legacy, withLocation, cleared]);
  assert.equal(migrated[0].location, 'Fourth Emerald Games');
  assert.equal(migrated[0].notes, 'matchup notes');
  assert.equal(Object.hasOwn(legacy, 'location'), false);
  assert.equal(migrated[1].location, 'Chosen');
  assert.equal(migrated[2].location, '');
  assert.deepEqual(backfillLocations(migrated), migrated);
  assert.equal(validateResult(migrated[0]), null);
  assert.ok(validateResult({ ...base, location: null }));
  assert.ok(validateResult({ ...base, location: 'x'.repeat(121) }));
});

test('regulation backfill assigns existing events by status without overwriting entered values', () => {
  const completed = { ...base };
  const upcoming = { ...base, id: '2', status: 'upcoming', placement: null, attendance: null };
  const custom = { ...base, id: '3', regulation: 'M-E' };
  const cleared = { ...base, id: '4', regulation: '' };
  const migrated = backfillRegulations([completed, upcoming, custom, cleared]);
  assert.deepEqual(migrated.map((result) => result.regulation), ['M-C', 'M-D', 'M-E', '']);
  assert.equal(Object.hasOwn(completed, 'regulation'), false);
  assert.deepEqual(backfillRegulations(migrated), migrated);
  assert.equal(validateResult(migrated[0]), null);
  assert.equal(validateResult(migrated[1]), null);
  assert.equal(validateResult({ ...base, regulation: '' }), null);
  assert.ok(validateResult({ ...base, regulation: null }));
  assert.ok(validateResult({ ...base, regulation: 'x'.repeat(121) }));
  assert.equal(summarize(migrated).total, summarize([completed, upcoming, custom, cleared]).total);
});

test('chronological CP gains account for best-finish replacements and independent pools', () => {
  const event = (id, date, manualPoints, type = 'challenge') => ({ ...base, id, date, manualPoints, type });
  const events = [
    event('sixth', '2026-09-06', 12),
    event('first', '2026-09-01', 15),
    event('second', '2026-09-02', 12),
    event('third', '2026-09-03', 10),
    event('fourth', '2026-09-04', 10),
    event('fifth', '2026-09-05', 10),
    event('cup', '2026-09-07', 10, 'cup'),
    event('zero', '2026-09-08', 0)
  ];
  const gains = calculatePointGains(events);
  assert.deepEqual(['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'cup', 'zero'].map((id) => gains.get(id)), [15, 12, 10, 10, 0, 2, 10, 0]);
  assert.equal([...gains.values()].reduce((sum, gain) => sum + gain, 0), summarize(events).total);
  assert.equal(calculatePointGains(events.filter((result) => result.id !== 'first')).get('sixth'), 2);
  assert.equal(calculatePointGains(events.map((result) => result.id === 'first' ? { ...result, manualPoints: 0 } : result)).get('fifth'), 10);
});

test('same-day events use saved order and shared major championship pool', () => {
  const types = ['regional', 'special', 'international', 'regional', 'international', 'special'];
  const events = types.map((type, index) => ({ ...base, id: String(index), type, manualPoints: index < 5 ? 10 : 15 }));
  const gains = calculatePointGains(events);
  assert.deepEqual([...gains.values()], [10, 10, 10, 10, 10, 5]);
  assert.equal([...gains.values()].reduce((sum, gain) => sum + gain, 0), summarize(events).total);
});

test('local maximums use four first-place awards from their scoring tables', () => {
  assert.equal(maxPointsForGroup('challenge'), 60);
  assert.equal(maxPointsForGroup('cup'), 200);
  assert.throws(() => maxPointsForGroup('invalid'), /Unknown event group/);
});

test('upcoming events are valid without result details and do not affect scoring or gains', () => {
  const upcoming = { ...base, id: 'planned', type: 'challenge', status: 'upcoming', placement: null, attendance: null, manualPoints: null, team: '' };
  const completed = { ...base, id: 'completed', type: 'challenge', team: '' };
  assert.equal(validateResult(upcoming), null);
  assert.equal(validateResult(completed), null);
  assert.equal(scoreEvent(upcoming).points, 0);
  assert.equal(summarize([upcoming, completed]).total, 15);
  assert.equal(summarize([upcoming, completed]).groups.challenge.count, 1);
  assert.equal(summarize([upcoming]).groups.challenge.count, 0);
  assert.equal(calculatePointGains([upcoming, completed]).has('planned'), false);
  assert.equal(calculatePointGains([upcoming, completed]).get('completed'), 15);
  for (const change of [{ placement: 1 }, { attendance: 10 }, { manualPoints: 1 }, { status: 'invalid' }, { team: null }]) {
    assert.ok(validateResult({ ...upcoming, ...change }));
  }
  assert.ok(validateResult({ ...upcoming, status: 'completed' }));
  assert.equal(scoreEvent({ ...upcoming, status: 'completed', placement: 2, attendance: 4 }).points, 12);
});

test('seasons run July through June and are scored independently', () => {
  assert.equal(seasonOf('2026-06-30'), '2026');
  assert.equal(seasonOf('2026-07-01'), '2027');
  const cup = (id, date) => ({ ...base, id, type: 'cup', date, manualPoints: 32 });
  const old = ['a', 'b', 'c', 'd', 'e'].map((id) => cup(id, '2026-02-01'));
  const summary = summarizeSeasons([...old, cup('f', '2026-10-01')]);
  assert.equal(summary.total, 4 * 32 + 32);
  assert.equal(summary.seasons, 2);
});
