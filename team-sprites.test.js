import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSpriteLookup, parseTeam } from './team-sprites.js';

const lookup = createSpriteLookup(JSON.parse(await readFile(new URL('./sprite-index.json', import.meta.url), 'utf8')));

test('extracts species, forms and genders from complete Pokepaste sets', () => {
  const team = `Wisp (Flutter Mane) @ Booster Energy
Ability: Protosynthesis
Level: 50
Tera Type: Fairy
EVs: 252 SpA / 4 SpD / 252 Spe
Timid Nature
- Moonblast
- Protect

Ogerpon-Wellspring (F) @ Wellspring Mask
Ability: Water Absorb
- Ivy Cudgel

Indeedee (F) @ Psychic Seed
- Follow Me`;
  assert.deepEqual(parseTeam(team, lookup), [
    { name: 'Flutter Mane', sprite: 'fluttermane' },
    { name: 'Ogerpon-Wellspring', sprite: 'ogerpon-wellspring' },
    { name: 'Indeedee', sprite: 'indeedee-f' }
  ]);
});

test('handles punctuation, accents, forms, simple lists and unavailable names', () => {
  const team = 'Urshifu-Rapid-Strike, Mr. Mime, Type: Null, Ho-Oh, Flabébé, Nidoran♀, unknownspecies';
  assert.deepEqual(parseTeam(team, lookup), [
    { name: 'Urshifu-Rapid-Strike', sprite: 'urshifu-rapidstrike' },
    { name: 'Mr. Mime', sprite: 'mrmime' },
    { name: 'Type: Null', sprite: 'typenull' },
    { name: 'Ho-Oh', sprite: 'hooh' },
    { name: 'Flabébé', sprite: 'flabebe' },
    { name: 'Nidoran♀', sprite: 'nidoranf' },
    { name: 'unknownspecies', sprite: null }
  ]);
});

test('does not request unrecognized text or set attributes as sprites', () => {
  assert.deepEqual(parseTeam('Pikachu @ Light Ball\nAbility: Static\n- Thunderbolt\n\nnot a real species', lookup), [
    { name: 'Pikachu', sprite: 'pikachu' },
    { name: 'not a real species', sprite: null }
  ]);
});
