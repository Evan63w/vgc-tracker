# Road to Chicago

A 2027 Pokémon VGC season tracker. Run `npm start` with Node.js 20 or newer, then open http://localhost:4179. If the port is occupied, run `PORT=4180 npm start` and open http://localhost:4180 instead. No packages or account are required. Run `npm test` for scoring tests.

**Evan's results** shows a read-only published snapshot from `published-results.json`. This file, including its teams and notes, is public when the site is public. To update it, export a backup from **My results**, replace `published-results.json` with that backup, and commit and deploy the change; browser edits do not update the published snapshot automatically. Relative asset paths support hosting under a GitHub Pages project path.

**My results** is separate from the published snapshot and is saved in this browser on this device using localStorage, not to an online account. Existing browser results are preserved there. Browser data can be cleared or lost; use **Export backup** and keep the JSON file somewhere safe. **Import backup** replaces personal results after confirmation. Other browsers, devices, and website origins have separate storage.

Use **Add upcoming event** to save a tournament before it happens. A name, type, and date are required; location, team, and notes are optional. Upcoming events have no placement or points and do not affect CP or best-finish limits. Choose **Enter result** on the event afterward, then enter your placement and eligible attendance to calculate points. Upcoming events remain planned until you enter a result, even after their date. They are saved and included in backups alongside completed results; existing saved results remain completed.

Regulation is an optional, editable field on each event. Existing saved events without a regulation are backfilled once as M-C for completed events and M-D for upcoming events; an entered or explicitly cleared value is preserved. New events can use any regulation. Older backups imported without a regulation leave it blank so it can be entered manually. Completing an upcoming event keeps its regulation.

Filter the events list by status, location, and event type, and sort by date, placement, or the CP awarded at each event. Upcoming events appear after completed results when sorting by placement or CP. CP sorting uses each event's displayed award, even when it falls outside the best-finish limit. The season totals and best-finish calculations always include all completed results. The 200 CP progress bar is a personal goal, not a guarantee of Worlds qualification. Locations are editable and optional; when creating a result, a location is suggested from the text before a month or quarter in the tournament name. Existing results and imported older backups are backfilled using the same rule (for example, `Fourth Emerald Games November Challenge` becomes `Fourth Emerald Games`). Names without a recognizable month or quarter are left without a location and can be found with **No location**. Explicitly entered or cleared locations are never overwritten by the backfill.

Events that awarded CP have a green accent, including awards outside the best-finish limit. First- and second-place cards have gold and silver backgrounds; third-place cards have a bronze background only when they awarded CP. Other CP-awarding cards have a green tint. The status and gain labels show whether the award counts and how much it added.

**Local event points** shows the counted CP from League/Pokémon Challenges and Cups after their separate best-finish limits have been applied.

The best-finish breakdown shows your counted Challenge CP out of 60 (four wins at 15 CP) and Cup CP out of 200 (four wins at 50 CP). These progress bars reflect points, while the counted-finish labels reflect occupied slots. Manual overrides can exceed the official maximum; the bar stops at 100% but the entered total remains visible.

Each result's green arrow shows the increase in the season total at the time of that event, after its pool's best-finish limit. For example, a 12 CP result replacing a 10 CP result adds 2 CP; a 10 CP result that does not improve the pool adds 0. Gains are calculated from all logged results in date order, regardless of filters or display sorting. Same-day events use their order in the saved results (normally the order logged). Editing, deleting, or adding earlier events recalculates later gains; they can differ from whether an event counts toward the current total.

When a newly logged result or completed upcoming event increases your current season total, the app announces the increase, plays a short sound, and celebrates with confetti and an animated goal bar. The celebration uses the actual before-and-after total, which can differ from the historical arrow for a backdated result. Editing an already completed result or importing results does not trigger it. Reduced-motion settings disable the animations; the message and sound remain. Browser audio restrictions can prevent the sound.

Paste a team export from Pokémon Showdown or the team text from a [PokePaste](https://pokepast.es/syntax.html) into **Your team**. Full sets, including nicknames, items, abilities, stats, and moves, are saved as text with line breaks intact; a simple team list still works too. This field does not fetch PokePaste links or validate team legality. Use the separate optional **Tournament notes** field for opposing teams, matchups, and other notes. Existing results and older backups keep their original team text and have empty notes until edited.

Use **Edit** on an event and **Add round** to record its round number, win or loss, game 1–3 winners, opposing Pokémon (with optional items and moves), and round notes. You can leave results or games undecided, and add rounds to upcoming events before entering the final placement. The event card shows green wins and red losses; **View round details** shows the recorded games and notes. Round outcomes are entered separately from game winners, so they are not calculated automatically. Rounds are included in backups and older backups remain compatible.

The result card displays sprites for recognizable Pokémon in your team and in each opposing team under **View round details**, from a paste or a comma-separated name list. Sprites are loaded from Pokémon Showdown over the internet; requests disclose the displayed Pokémon names to that service, but do not send your notes or full team text. Unrecognized or unavailable sprites are labeled, and the original team text remains available. The included sprite filename index is a snapshot of the [Pokémon Showdown sprite directory](https://play.pokemonshowdown.com/sprites/gen5/); new Pokémon or forms may require an updated index.

Log each result's final placement and number of competitors in the relevant age division. For Global/Grand Challenges, use the final ranking of eligible competitors in your rating zone and age division, and the number of eligible competitors in that same pool, rather than the worldwide leaderboard. A kicker is the minimum eligible attendance required for points at that placement. The app awards zero when the kicker is not met or a placement is outside the points table. You can override an automatic calculation with the official awarded CP from your account.

The tracker uses the 2027 event tables and best-finish limits published by Play! Pokémon:

- The best **five** Regional, Special, and International results share one pool.
- Global and Grand Challenges share a best-four pool.
- League/Pokémon Challenges and League/Pokémon Cups each have their own best-four pool.

Pools count the highest point awards, not the best numerical placements. The app assumes every result entered belongs to the 2027 season; it does not determine season eligibility from dates or verify event eligibility, account status, or online rankings. Points and requirements are subject to change, so compare the result against your official account. Grand Challenges were not scheduled in the published 2027 schedule.

Official sources, accessed November 20, 2026:

- [League Challenge and League Cup](https://championships.pokemon.com/en-us/about/league-challenges-and-league-cup)
- [Regional and Special Championships](https://championships.pokemon.com/en-us/about/pokemon-regional-and-special-championships)
- [International Championships](https://championships.pokemon.com/en-us/about/international-championships)
- [Global and Grand Challenges](https://championships.pokemon.com/en-us/about/pokemon-vgc-global-challenge-grand-challenge)
- [Championship Points overview](https://championships.pokemon.com/en-us/about/)
