import { EVENT_TYPES, GROUPS, scoreEvent, summarize, validateResult, inferLocation, parseBackup, backfillRegulations, calculatePointGains, calculateSeasonGains, summarizeSeasons, seasonOf, listSeasons, maxPointsForGroup, isUpcoming } from './scoring.js';
import { createSpriteLookup, parseTeam } from './team-sprites.js';

const STORAGE_KEY = 'vgc-field-notes-2027-v1';
const SEASON_KEY = 'vgc-season-view';
const $ = (selector) => document.querySelector(selector);
const form = $('#result-form');
const dialog = $('#result-dialog');
let results = [];
let personalResults = [];
let publishedResults = [];
let resultsView = 'published';
let personalSeasonView = localStorage.getItem(SEASON_KEY);
let publishedSeasonView = 'all';
let seasonView = publishedSeasonView;
let editingId = null;
let storageReady = false;
let spriteLookup = null;
let spriteIndexError = false;
let locationEdited = false;
let celebrationTimeout;
let progressAnimation;
let celebrationVersion = 0;

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const ordinal = (number) => {
  const mod100 = number % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[number % 10] || 'th');
  return `${number}${suffix}`;
};
const displayDate = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
  timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric', year: 'numeric'
});
const showError = (element, message) => { element.textContent = message; element.hidden = false; };
const hideError = (element) => { element.hidden = true; element.textContent = ''; };

function save(next) {
  if (resultsView !== 'personal') {
    showError($('#storage-error'), 'Published results are read-only. Switch to My results to make changes.');
    return false;
  }
  if (!storageReady) {
    showError($('#storage-error'), 'Storage is unavailable. Changes have not been saved; check browser storage permissions.');
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, results: next }));
    personalResults = next;
    results = personalResults;
    hideError($('#storage-error'));
    clearCelebration();
    render();
    return true;
  } catch (error) {
    showError($('#storage-error'), `Could not save your results: ${error.message}`);
    return false;
  }
}

function load() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    personalResults = stored === null ? [] : backfillRegulations(parseBackup(stored));
    if (stored !== null && JSON.parse(stored).results.some((result) => !Object.hasOwn(result, 'location') || !Object.hasOwn(result, 'regulation'))) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, results: personalResults }));
      } catch (error) {
        storageReady = false;
        showError($('#storage-error'), `Could not save updated event details: ${error.message}. Your original saved data has not been overwritten.`);
        results = resultsView === 'published' ? publishedResults : personalResults;
        render();
        return;
      }
    }
    storageReady = true;
    hideError($('#storage-error'));
  } catch (error) {
    storageReady = false;
    showError($('#storage-error'), `Could not load saved results: ${error.message}. Your saved data has not been overwritten.`);
  }
  results = resultsView === 'published' ? publishedResults : personalResults;
  render();
}

function renderSeasonTabs() {
  const seasons = listSeasons(results);
  if (seasonView !== 'all' && !seasons.includes(seasonView)) seasonView = seasons.at(-1) ?? 'all';
  $('#season-tabs').innerHTML = [...seasons, 'all'].map((season) => `<button type="button" role="tab" aria-selected="${season === seasonView}" class="season-tab${season === seasonView ? ' active' : ''}" data-season="${season}">${season === 'all' ? 'All seasons' : `${season} season`}</button>`).join('');
  const label = seasonView === 'all' ? 'ALL SEASONS' : `${seasonView} SEASON`;
  $('#season-badge').textContent = label;
  $('#dashboard-kicker').textContent = seasonView === 'all' ? 'ALL CHAMPIONSHIP SERIES' : `${seasonView} CHAMPIONSHIP SERIES`;
}

function render() {
  const personal = resultsView === 'personal';
  $('#published-view').setAttribute('aria-pressed', String(!personal));
  $('#personal-view').setAttribute('aria-pressed', String(personal));
  $('#published-view').classList.toggle('active', !personal);
  $('#personal-view').classList.toggle('active', personal);
  $('#view-description').textContent = personal ? 'Your results are saved only in this browser.' : 'Published results are read-only.';
  $('#add-result').hidden = !personal;
  $('#add-upcoming').hidden = !personal;
  $('#backup-actions').hidden = !personal;
  renderSeasonTabs();
  const scoped = seasonView === 'all' ? results : results.filter((result) => seasonOf(result.date) === seasonView);
  const summary = summarizeSeasons(scoped);
  const gains = calculateSeasonGains(scoped);
  const combined = seasonView === 'all';
  document.querySelector('.goal-heading').hidden = combined;
  $('#goal-progress').hidden = combined;
  $('#total-points').innerHTML = `${summary.total} <small>CP</small>`;
  const progress = Math.min(summary.total, 200);
  $('#goal-status').textContent = summary.total >= 200 ? 'Goal reached!' : `${200 - summary.total} CP to go`;
  $('#goal-progress').setAttribute('aria-valuenow', progress);
  $('#goal-progress').setAttribute('aria-valuetext', `${summary.total} of 200 CP${summary.total >= 200 ? ', goal reached' : ''}`);
  $('#goal-fill').style.width = `${progress / 2}%`;
  $('#event-count').textContent = scoped.length;
  $('#result-count').textContent = scoped.length;
  $('#local-points').textContent = summary.groups.challenge.total + summary.groups.cup.total;
  $('#breakdown').innerHTML = GROUPS.map((group) => {
    const info = summary.groups[group.id];
    const local = group.id === 'challenge' || group.id === 'cup';
    const maximum = local ? maxPointsForGroup(group.id) * summary.seasons : null;
    const progress = local ? Math.min(info.total / maximum, 1) : info.count / (group.limit * summary.seasons);
    const points = local ? `${info.total} <small>/ ${maximum} CP</small>` : `${info.total} <small>CP</small>`;
    const progressLabel = local ? `${info.total} of ${maximum} possible CP` : `${info.count} of ${group.limit * summary.seasons} finishes counted`;
    return `<article class="category-card"><div class="category-top"><span>${escapeHtml(group.label)}</span><span>${info.count} / ${group.limit * summary.seasons} counted</span></div><div class="category-points">${points}</div><div class="track" role="progressbar" aria-label="${escapeHtml(group.label)}: ${progressLabel}" aria-valuemin="0" aria-valuemax="${local ? maximum : group.limit}" aria-valuenow="${local ? Math.min(info.total, maximum) : info.count}" aria-valuetext="${progressLabel}"><span style="width:${progress * 100}%"></span></div></article>`;
  }).join('');
  const locationFilter = $('#location-filter');
  const selectedLocation = locationFilter.value;
  const locations = new Map();
  for (const result of scoped) {
    const location = (result.location ?? '').trim();
    const key = location.toLocaleLowerCase();
    if (key && !locations.has(key)) locations.set(key, location);
  }
  const options = [...locations].sort((a, b) => a[1].localeCompare(b[1]));
  locationFilter.innerHTML = '<option value="all">All locations</option><option value="missing">No location</option>' +
    options.map(([key, label]) => `<option value="location:${escapeHtml(key)}">${escapeHtml(label)}</option>`).join('');
  locationFilter.value = [...locationFilter.options].some((option) => option.value === selectedLocation) ? selectedLocation : 'all';
  $('#location-options').innerHTML = options.map(([, label]) => `<option value="${escapeHtml(label)}"></option>`).join('');
  const regulationFilter = $('#regulation-filter');
  const selectedRegulation = regulationFilter.value;
  const regulations = [...new Set(scoped.map((result) => (result.regulation ?? '').trim()).filter(Boolean))].sort();
  regulationFilter.innerHTML = '<option value="all">All regulations</option><option value="missing">No regulation</option>' +
    regulations.map((value) => `<option value="reg:${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('');
  regulationFilter.value = [...regulationFilter.options].some((option) => option.value === selectedRegulation) ? selectedRegulation : 'all';
  const regulation = regulationFilter.value;
  const filter = $('#filter').value;
  const statusFilter = $('#status-filter').value;
  const location = locationFilter.value;
  const sort = $('#sort').value;
  const visible = [...scoped].filter((result) => {
    const key = (result.location ?? '').trim().toLocaleLowerCase();
    return (filter === 'all' || EVENT_TYPES[result.type].group === filter) &&
      (statusFilter === 'all' || (statusFilter === 'upcoming' ? isUpcoming(result) : !isUpcoming(result))) &&
      (regulation === 'all' || (regulation === 'missing' ? !(result.regulation ?? '').trim() : regulation === `reg:${(result.regulation ?? '').trim()}`)) &&
      (location === 'all' || (location === 'missing' ? !key : location === `location:${key}`));
  })
    .sort((a, b) => {
      if (['best', 'worst', 'cp-high', 'cp-low'].includes(sort) && isUpcoming(a) !== isUpcoming(b)) return isUpcoming(a) ? 1 : -1;
      const placement = sort === 'best' ? a.placement - b.placement : sort === 'worst' ? b.placement - a.placement : 0;
      const points = sort === 'cp-high' ? scoreEvent(b).points - scoreEvent(a).points : sort === 'cp-low' ? scoreEvent(a).points - scoreEvent(b).points : 0;
      const date = sort === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
      return placement || points || date || a.name.localeCompare(b.name);
    });
  $('#filter-summary').textContent = `Showing ${visible.length} of ${scoped.length} events. Season totals include all completed results.`;
  if (!visible.length) {
    $('#results').innerHTML = `<div class="empty"><div class="empty-icon" aria-hidden="true">✧</div><h3>${scoped.length ? 'No matching results' : 'Your story starts here'}</h3><p>${scoped.length ? 'Try another filter or log a new result.' : 'Log your first tournament and start tracking your season.'}</p></div>`;
    return;
  }
  $('#results').innerHTML = `<div class="result-list">${visible.map((result) => {
    const regulation = result.regulation?.trim() ? ` · Regulation ${escapeHtml(result.regulation.trim())}` : '';
    if (isUpcoming(result)) {
      const location = result.location?.trim() ? escapeHtml(result.location.trim()) : 'No location';
      const team = result.team.trim() ? `${renderSprites(result.team)}<details class="result-details"><summary>View team</summary><div class="team">${escapeHtml(result.team)}</div></details>` : '';
      const notes = result.notes?.trim() ? `<details class="result-details"><summary>View tournament notes</summary><div class="team">${escapeHtml(result.notes)}</div></details>` : '';
      return `<article class="result-card result-card-upcoming"><div class="upcoming-badge">Upcoming</div><div><h3>${escapeHtml(result.name)}</h3><div class="meta">${escapeHtml(EVENT_TYPES[result.type].label)} · ${escapeHtml(displayDate(result.date))} · ${location}${regulation}</div>${renderRounds(result.rounds)}${team}${notes}</div><div class="result-right"><div class="status">Result not entered</div>${personal ? `<button class="text-button upcoming-action" type="button" data-action="complete" data-id="${escapeHtml(result.id)}">Enter result</button><button class="text-button" type="button" data-action="edit" data-id="${escapeHtml(result.id)}">Edit</button><button class="text-button" type="button" data-action="delete" data-id="${escapeHtml(result.id)}">Delete</button>` : ''}</div></article>`;
    }
    const points = scoreEvent(result);
    const counted = summary.counted.has(result.id);
    const medal = { 1: 'gold', 2: 'silver', 3: 'bronze' }[result.placement];
    return `<article class="result-card${points.points > 0 ? ' result-card-points' : ''}${medal ? ` result-card-${medal}` : ''}"><div class="placement${medal ? ` medal medal-${medal}` : ''}" aria-label="${ordinal(result.placement)} place">${ordinal(result.placement)}</div><div><h3>${escapeHtml(result.name)}</h3><div class="meta">${escapeHtml(EVENT_TYPES[result.type].label)} · ${escapeHtml(displayDate(result.date))} · ${result.attendance} players · ${result.location?.trim() ? escapeHtml(result.location.trim()) : 'No location'}${regulation}</div>${renderRounds(result.rounds)}${result.team.trim() ? `${renderSprites(result.team)}<details class="result-details"><summary>View team</summary><div class="team">${escapeHtml(result.team)}</div></details>` : ''}${result.notes?.trim() ? `<details class="result-details"><summary>View tournament notes</summary><div class="team">${escapeHtml(result.notes)}</div></details>` : ''}</div><div class="result-right"><div class="result-points">${points.points} <small>CP</small></div><div class="cp-gain" aria-label="Season total increased by ${gains.get(result.id)} championship points at this event"><span aria-hidden="true">↑</span> +${gains.get(result.id)} CP</div><div class="status">${points.points === 0 ? 'No points awarded' : counted ? 'Counts toward total' : 'Outside best finishes'}</div>${personal ? `<button class="text-button" type="button" data-action="edit" data-id="${escapeHtml(result.id)}">Edit</button><button class="text-button" type="button" data-action="delete" data-id="${escapeHtml(result.id)}">Delete</button>` : ''}</div></article>`;
  }).join('')}</div>`;
}

function renderRounds(rounds = []) {
  if (!rounds.length) return '';
  const sorted = [...rounds].sort((a, b) => a.number - b.number);
  const badges = sorted.map((round) => `<span class="round-badge ${round.outcome === 'W' ? 'round-win' : round.outcome === 'L' ? 'round-loss' : ''}" aria-label="Round ${round.number}: ${round.outcome === 'W' ? 'win' : round.outcome === 'L' ? 'loss' : 'not decided'}">R${round.number}: ${round.outcome || '—'}</span>`).join('');
  const details = sorted.map((round) => {
    const games = round.games.map((game, index) => `Game ${index + 1}: ${game === 'W' ? 'You won' : game === 'L' ? 'Opponent won' : 'Not entered'}`).join(' · ');
    return `<div class="round-detail"><strong>Round ${round.number}</strong><div>${games}</div>${round.team.trim() ? `<div class="round-detail-label">Opposing Pokémon</div>${renderSprites(round.team)}<div class="team">${escapeHtml(round.team)}</div>` : ''}${round.notes.trim() ? `<div class="round-detail-label">Notes</div><div class="team">${escapeHtml(round.notes)}</div>` : ''}</div>`;
  }).join('');
  return `<div class="round-badges" aria-label="Round results">${badges}</div><details class="result-details"><summary>View round details</summary>${details}</details>`;
}

function addRoundFields(round) {
  const selected = (value, option) => value === option ? ' selected' : '';
  const options = (value, win, loss) => `<option value=""${selected(value, '')}>Not entered</option><option value="W"${selected(value, 'W')}>${win}</option><option value="L"${selected(value, 'L')}>${loss}</option>`;
  $('#round-fields').insertAdjacentHTML('beforeend', `<fieldset class="round-editor"><legend>Round</legend><div class="round-editor-heading"><label>Round number<input class="round-number" type="number" min="1" step="1" required value="${round.number}"></label><label>Round result<select class="round-outcome">${options(round.outcome, 'Win', 'Loss')}</select></label><button type="button" class="text-button remove-round">Remove round</button></div><div class="round-games">${round.games.map((game, index) => `<label>Game ${index + 1} winner<select class="round-game">${options(game, 'You', 'Opponent')}</select></label>`).join('')}</div><label>Opposing Pokémon <span class="optional">(optional)</span><textarea class="round-team" maxlength="12000" rows="4" placeholder="Pokémon names, items, moves, or a team paste">${escapeHtml(round.team)}</textarea></label><label>Round notes <span class="optional">(optional)</span><textarea class="round-notes" maxlength="12000" rows="3" placeholder="Matchup, key plays, or other notes">${escapeHtml(round.notes)}</textarea></label></fieldset>`);
}

function renderSprites(team) {
  if (!spriteLookup) return `<p class="sprite-message">${spriteIndexError ? 'Sprite index unavailable. Team text is still saved.' : 'Loading team sprites…'}</p>`;
  const pokemon = parseTeam(team, spriteLookup);
  if (!pokemon.length) return '<p class="sprite-message">No Pokémon names recognized. View team text below.</p>';
  return `<div class="sprites" aria-label="Team Pokémon">${pokemon.map(({ name, sprite }) => {
    const label = escapeHtml(name);
    if (!sprite) return `<div class="sprite"><span class="sprite-placeholder">?</span><span>${label}</span><small>Sprite not found</small></div>`;
    return `<div class="sprite"><img src="https://play.pokemonshowdown.com/sprites/gen5/${sprite}.png" alt="${label}" loading="lazy" referrerpolicy="no-referrer"><span>${label}</span><small class="sprite-error" hidden>Sprite unavailable</small></div>`;
  }).join('')}</div>`;
}

function clearCelebration() {
  celebrationVersion++;
  clearTimeout(celebrationTimeout);
  progressAnimation?.cancel();
  progressAnimation = null;
  $('#celebration-particles').replaceChildren();
  $('#celebration-message').hidden = true;
  $('#celebration-message').textContent = '';
}

function playCelebrationSound(onError) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error('Audio is not supported in this browser.');
  const context = new AudioContext();
  const volume = context.createGain();
  volume.gain.setValueAtTime(0.06, context.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.6);
  volume.connect(context.destination);
  [523.25, 659.25, 783.99].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    oscillator.connect(volume);
    oscillator.start(context.currentTime + index * 0.1);
    oscillator.stop(context.currentTime + 0.6);
    if (index === 2) oscillator.onended = () => { context.close().catch((error) => console.error('Could not close celebration audio:', error)); };
  });
  if (context.state === 'suspended') {
    context.resume().catch((error) => {
      console.error('Could not play celebration sound:', error);
      onError();
      context.close().catch((closeError) => console.error('Could not close celebration audio:', closeError));
    });
  }
}

function celebrateGain(before, after) {
  const message = $('#celebration-message');
  const particles = $('#celebration-particles');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const version = celebrationVersion;
  message.hidden = false;
  message.textContent = `+${after - before} CP! Your total is now ${after} CP.`;
  $('.points-card').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });

  if (!reducedMotion) {
    progressAnimation = $('#goal-fill').animate(
      [{ width: `${Math.min(before, 200) / 2}%` }, { width: `${Math.min(after, 200) / 2}%` }],
      { duration: 1200, easing: 'ease-out' }
    );
    const colors = ['#7fe4d5', '#ffd17b', '#a8bbff', '#ffffff', '#ff97b2'];
    for (let index = 0; index < 24; index++) {
      const piece = document.createElement('span');
      piece.style.left = `${5 + (index * 37 % 90)}%`;
      piece.style.backgroundColor = colors[index % colors.length];
      piece.style.animationDelay = `${index % 6 * 0.08}s`;
      piece.style.setProperty('--drift', `${(index % 5 - 2) * 18}px`);
      particles.append(piece);
    }
  }
  try {
    playCelebrationSound(() => {
      if (version === celebrationVersion && !message.hidden) message.textContent += ' Sound unavailable.';
    });
  } catch (error) {
    console.error('Could not play celebration sound:', error);
    message.textContent += ' Sound unavailable.';
  }
  celebrationTimeout = setTimeout(() => {
    message.hidden = true;
    particles.replaceChildren();
  }, 6000);
}

function readForm() {
  const upcoming = form.elements.status.value === 'upcoming';
  return {
    id: editingId || 'preview',
    name: form.elements.name.value.trim(),
    location: form.elements.location.value.trim(),
    regulation: form.elements.regulation.value.trim(),
    type: form.elements.type.value,
    date: form.elements.date.value,
    status: upcoming ? 'upcoming' : 'completed',
    placement: upcoming ? null : Number(form.elements.placement.value),
    attendance: upcoming ? null : Number(form.elements.attendance.value),
    team: form.elements.team.value,
    notes: form.elements.notes.value,
    rounds: [...$('#round-fields').querySelectorAll('.round-editor')].map((round) => ({
      number: Number(round.querySelector('.round-number').value),
      outcome: round.querySelector('.round-outcome').value,
      games: [...round.querySelectorAll('.round-game')].map((game) => game.value),
      team: round.querySelector('.round-team').value,
      notes: round.querySelector('.round-notes').value
    })),
    manualPoints: upcoming || form.elements.manualPoints.value === '' ? null : Number(form.elements.manualPoints.value)
  };
}
function preview() {
  const upcoming = form.elements.status.value === 'upcoming';
  document.querySelectorAll('[data-result-field]').forEach((field) => { field.hidden = upcoming; });
  for (const name of ['placement', 'attendance', 'manualPoints']) form.elements[name].disabled = upcoming;
  form.elements.placement.required = !upcoming;
  form.elements.attendance.required = !upcoming;
  $('#save-result').textContent = upcoming ? 'Save event' : 'Save result';
  const result = readForm();
  const online = EVENT_TYPES[result.type]?.group === 'online';
  $('#placement-help').textContent = online ? 'Rank among eligible competitors in your rating zone and age division, not worldwide rank.' : 'Final rank in your age division.';
  $('#attendance-label').textContent = online ? 'Eligible players in your zone' : 'Players in your division';
  $('#attendance-help').textContent = online ? 'Eligible competitors in your rating zone and age division; used for the kicker.' : 'Competitors in your age division; used for the kicker.';
  const error = validateResult(result);
  $('#scoring-preview').textContent = error || scoreEvent(result).explanation;
}
function openForm(result = null, status = null) {
  editingId = result?.id || null;
  locationEdited = !!result;
  form.reset();
  $('#round-fields').replaceChildren();
  hideError($('#form-error'));
  form.elements.status.querySelector('[value="upcoming"]').disabled = !!result && !isUpcoming(result);
  form.elements.status.value = status ?? (result && isUpcoming(result) ? 'upcoming' : 'completed');
  $('#form-title').textContent = result ? (isUpcoming(result) ? 'Edit event' : 'Edit result') : (status === 'upcoming' ? 'Add upcoming event' : 'Log a result');
  if (result) {
    for (const key of ['name', 'type', 'date', 'placement', 'attendance', 'team']) form.elements[key].value = result[key] ?? '';
    form.elements.location.value = result.location ?? '';
    form.elements.regulation.value = result.regulation ?? '';
    form.elements.notes.value = result.notes ?? '';
    form.elements.manualPoints.value = result.manualPoints ?? '';
    for (const round of result.rounds ?? []) addRoundFields(round);
  }
  preview();
  dialog.showModal();
  form.elements.name.focus();
}

$('#event-type').innerHTML = Object.entries(EVENT_TYPES).map(([id, type]) => `<option value="${id}">${escapeHtml(type.label)}</option>`).join('');
$('#filter').insertAdjacentHTML('beforeend', GROUPS.map((group) => `<option value="${group.id}">${escapeHtml(group.label)}</option>`).join(''));
function switchResultsView(view) {
  resultsView = view;
  results = view === 'published' ? publishedResults : personalResults;
  seasonView = view === 'published' ? publishedSeasonView : personalSeasonView;
  for (const selector of ['#filter', '#status-filter', '#location-filter', '#regulation-filter']) $(selector).value = 'all';
  clearCelebration();
  render();
}
$('#published-view').addEventListener('click', () => switchResultsView('published'));
$('#personal-view').addEventListener('click', () => switchResultsView('personal'));
$('#add-result').addEventListener('click', () => openForm());
$('#add-upcoming').addEventListener('click', () => openForm(null, 'upcoming'));
$('#cancel-dialog').addEventListener('click', () => dialog.close());
$('#close-dialog').addEventListener('click', () => dialog.close());
$('#add-round').addEventListener('click', () => {
  const numbers = [...$('#round-fields').querySelectorAll('.round-number')].map((input) => Number(input.value)).filter(Number.isSafeInteger);
  addRoundFields({ number: Math.max(0, ...numbers) + 1, outcome: '', games: ['', '', ''], team: '', notes: '' });
  $('#round-fields .round-editor:last-child .round-number').focus();
});
$('#round-fields').addEventListener('click', (event) => {
  if (event.target.closest('.remove-round')) {
    event.target.closest('.round-editor').remove();
    preview();
  }
});
form.addEventListener('input', preview);
form.elements.name.addEventListener('input', () => {
  if (!locationEdited) form.elements.location.value = inferLocation(form.elements.name.value);
});
form.elements.location.addEventListener('input', () => { locationEdited = true; });
form.addEventListener('change', preview);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const result = readForm();
  result.id = editingId || crypto.randomUUID();
  const error = validateResult(result);
  if (error) { showError($('#form-error'), error); return; }
  const newlyCompleted = !isUpcoming(result) && (!editingId || results.some((item) => item.id === editingId && isUpcoming(item)));
  const season = seasonOf(result.date);
  const inSeason = (list) => list.filter((item) => seasonOf(item.date) === season);
  const before = summarizeSeasons(inSeason(results)).total;
  const next = editingId ? results.map((item) => item.id === editingId ? result : item) : [...results, result];
  const after = summarizeSeasons(inSeason(next)).total;
  if (save(next)) {
    dialog.close();
    if (newlyCompleted && $('#status-filter').value === 'upcoming') {
      $('#status-filter').value = 'all';
      render();
    }
    if (newlyCompleted && after > before) celebrateGain(before, after);
  }
  else showError($('#form-error'), 'Your result was not saved. See the storage message on the page.');
});
$('#season-tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('button[data-season]');
  if (!tab) return;
  seasonView = tab.dataset.season;
  if (resultsView === 'published') publishedSeasonView = seasonView;
  else {
    personalSeasonView = seasonView;
    try { localStorage.setItem(SEASON_KEY, seasonView); } catch { /* view preference is optional */ }
  }
  render();
});
$('#filter').addEventListener('change', render);
$('#status-filter').addEventListener('change', render);
$('#location-filter').addEventListener('change', render);
$('#regulation-filter').addEventListener('change', render);
$('#sort').addEventListener('change', render);
$('#results').addEventListener('click', (event) => {
  if (resultsView !== 'personal') return;
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const result = results.find((item) => item.id === button.dataset.id);
  if (!result) return;
  if (button.dataset.action === 'edit') openForm(result);
  if (button.dataset.action === 'complete' && isUpcoming(result)) openForm(result, 'completed');
  if (button.dataset.action === 'delete' && confirm(`Delete "${result.name}"? This cannot be undone.`)) {
    save(results.filter((item) => item.id !== result.id));
  }
});
$('#export-data').addEventListener('click', () => {
  if (!storageReady) { showError($('#storage-error'), 'Cannot export because saved data could not be loaded.'); return; }
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, results }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'road-to-chicago-2027.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('#import-data').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const imported = parseBackup(await file.text()).map((result) => Object.hasOwn(result, 'regulation') ? result : { ...result, regulation: '' });
    if (resultsView !== 'personal') throw new Error('Switch to My results to import a backup.');
    if (confirm(`Replace all ${results.length} current results with ${imported.length} results from this backup?`)) save(imported);
  } catch (error) {
    showError($('#storage-error'), `Could not import backup: ${error.message}`);
  } finally {
    event.target.value = '';
  }
});
window.addEventListener('storage', (event) => { if (event.key === STORAGE_KEY || event.key === null) load(); });
$('#results').addEventListener('error', (event) => {
  if (event.target instanceof HTMLImageElement && event.target.closest('.sprite')) {
    event.target.hidden = true;
    event.target.parentElement.querySelector('.sprite-error').hidden = false;
  }
}, true);
try {
  const response = await fetch('./published-results.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  publishedResults = parseBackup(await response.text());
} catch (error) {
  console.error('Could not load published results:', error);
  showError($('#published-error'), `Could not load published results: ${error.message}. Your personal results are still available.`);
  $('#published-view').disabled = true;
  resultsView = 'personal';
  seasonView = personalSeasonView;
}
load();
try {
  const response = await fetch('./sprite-index.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const filenames = await response.json();
  if (!Array.isArray(filenames) || !filenames.length || filenames.some((name) => typeof name !== 'string' || !/^[a-z0-9-]+$/.test(name))) throw new Error('Invalid sprite index');
  spriteLookup = createSpriteLookup(filenames);
} catch (error) {
  console.error('Could not load sprite index:', error);
  spriteIndexError = true;
}
render();
