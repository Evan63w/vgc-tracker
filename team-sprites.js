function normalize(name) {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/♀/g, 'f').replace(/♂/g, 'm').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function createSpriteLookup(filenames) {
  const lookup = new Map();
  for (const filename of filenames) {
    const key = normalize(filename);
    if (!lookup.has(key) || !filename.includes('-')) lookup.set(key, filename);
  }
  return lookup;
}

export function parseTeam(team, lookup) {
  const pokemon = [];
  for (const line of team.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^[-•]/.test(trimmed) || /^(ability|level|shiny|happiness|tera type|evs|ivs|dynamax level|gigantamax|pokeball|hidden power):/i.test(trimmed) || / nature$/i.test(trimmed)) continue;
    for (const entry of trimmed.split(',')) {
      let name = entry.split('@')[0].trim();
      const gender = name.match(/\s+\(([MF])\)$/i)?.[1]?.toLowerCase();
      name = name.replace(/\s+\([MF]\)$/i, '').trim();
      const nickname = name.match(/^.+\s+\(([^()]+)\)$/);
      if (nickname) name = nickname[1].trim();
      if (!name) continue;
      const key = normalize(name);
      if (!key) continue;
      const gendered = gender === 'f' ? lookup.get(`${key}f`) : undefined;
      pokemon.push({ name, sprite: gendered || lookup.get(key) || null });
    }
  }
  return pokemon;
}
