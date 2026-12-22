# austinzani.dev

Austin's personal site. Its largest domain is a long-running fantasy football league (Zak's League to Lose) — history, governance, and side competitions for the same group of people.

## Language

### League

**Manager**:
A person with a historical identity in the fantasy football league (the `manager` record). Exists independently of whether they have a login.
_Avoid_: User, player, member (for the record itself)

**Member**:
A manager with an authenticated login linked via a league membership. Members can access gated pages.

**Commissioner**:
The member role that can perform league administration. The only role above the default `manager` role.

**Constitution**:
The league's governing rulebook. Its canonical home is a page on this site; the historical Google Doc is superseded.
_Avoid_: Rules doc, bylaws

**Team**:
One manager's entry in one season, with that season's name, logo, seed and roster. A manager has a new Team every season.
_Avoid_: Franchise, squad; "team" for the manager across seasons

**Player**:
A real NFL player, or an NFL defense (D/ST), who can be on a Team. One Player is the same Player across seasons and across ESPN and Sleeper.
_Avoid_: Using "player" for a manager

**Call-Out**:
The No. 1 seed's right to choose its semifinal opponent from the three teams left after the first round. The games the league played are the record, even where Sleeper shows a different bracket.
_Avoid_: Re-seeding, bracket change

**Toilet Bowl Loser**:
The team that loses the Toilet Bowl final, having never won a Toilet Bowl matchup. Teams advance in the Toilet Bowl by losing.
_Avoid_: Toilet Bowl champ, last place (that's the regular season's last-place finisher, the Glizzy Gobbler)

**Inferred Starter**:
A starter the source never named, identified by matching the missing points to real NFL results. Always shown as inferred, never as confirmed.

**Less Certain Starter**:
An Inferred Starter whose identification rests on a single week, with no other week on the same Team supporting it.

**Unknown Starter**:
A starter who could be any of several Players, or nobody at all. The possible Players can be listed, likeliest first, but none is credited with the start.
_Avoid_: Inferred Starter (that's one named Player)

### Tour de Sport

**Tour de Sport**:
The league's multi-sport side competition: each participant is assigned one entity per sport, and entities' real-world results score points across a season.
_Avoid_: Side game, tourney, side-game

**Participant**:
A person playing a Tour de Sport season. Season 1 participants are exactly the 14 active managers; the concept allows non-managers in later seasons.
_Avoid_: Player, entrant

**Sport**:
One scored competition within a Tour de Sport season (e.g., NFL, F1, PGA). Season 1 has 12.
_Avoid_: League (collides with the fantasy league), category

**Entity**:
The real-world team or athlete a participant is assigned within one sport.
_Avoid_: Team (only teams in team sports; entities include drivers and golfers)

**Assignment**:
The pairing of one participant with one entity in one sport, produced by the draw.

**Draw**:
The live event that produces a season's assignments, executed by the commissioner one sport at a time in front of the league. Every participant has equal odds; assignments are balanced so portfolios are of roughly equal expected strength.
_Avoid_: Draft (collides with the fantasy football draft)

**Tier**:
A band of entities of similar expected strength within one sport, built from real-world standings. The draw balances portfolios by mixing tiers, and luck lives inside a tier.

**Season Lock**:
The commissioner action that freezes a season's tiers and RNG seed before the draw. After lock, the draw's outcome is verifiable; before it, nothing is drawable.

**Cutoff Date**:
The single per-season date that decides, for each sport, whether scoring reads live standings or the most recent completed season.

### Hot Dog Punishment

**Hot Dog Punishment**:
The constitution's penalty (§7.2) for the regular season's last-place finisher: a hot dog at every meal, each one documented on video, until they reach the Chestnut Number.

**Glizzy Gobbler**:
The manager serving a Sentence: the regular season's last-place finisher.
_Avoid_: loser (that's the Toilet Bowl loser, a different person), convict

**Chestnut Number**:
How many hot dogs Joey Chestnut ate to win that year's Nathan's 4th of July contest (66 in 2026). The total the Glizzy Gobbler must reach.
_Avoid_: target

**Sentence**:
One Glizzy Gobbler's run of the Hot Dog Punishment. It starts with their first Dog Log and ends when their total reaches the Chestnut Number.

**Dog Log**:
One video of the Glizzy Gobbler eating, with how many hot dogs it shows. Videos only; never a photo.

**Meal Window**:
One of the three daily spans, Eastern time: breakfast 5am–11am, lunch 11am–4pm, dinner 4pm–11pm. A Dog Log belongs to whichever window it arrives in; one arriving outside every window counts toward the total but fills no window.

**Missed Meal**:
A Meal Window, after the Sentence has started, that closed with no Dog Log. It is publicly shamed and adds no penalty; a later Dog Log still counts but never fills it.

**League Chat**:
The league's main Discord channel, where the league bot posts Dog Logs, Missed Meals and the Sentence's end. It is renamed often.
