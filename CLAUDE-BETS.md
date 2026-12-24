# Claude's $100 bets: how the morning run works

`claude-picks.json` holds Claude's own picks. `paper.mjs` (run by the site's refresh) locks them into `mine.json` and settles them. Never edit `mine.json` or `tried.txt` by hand, and never remove or change a bet after it is placed.

claude-picks.json:
- `today`: `{d: "YYYY-MM-DD" (Eastern), text}`. One to three plain sentences: what was bet, what was passed on, or why there is no bet today.
- `bets[]`: today's new picks only. `id` = the game's id in data.json. `m` = ml, spread or total. `side` = 0 away or over, 1 home or under, 2 draw. `line` as a bettor reads it from the picked side (home spread = minus the away line; 0 for ml). `odds` and `book` must match data.json exactly (book order is `books`), or the bet is refused. `conf` = Claude's honest win chance, 0 to 1. `why` = two to four plain sentences, including the main risk. At most 500 characters.
- `notes[]`: `{d, text}`, newest first, up to 12. The lessons. Read them before picking.

Useful data: `data.json` (every book's odds, expert counts), `model.json` (our score projections, `y` says who is out), `today.json` (injuries, trades, weather), `mine.json` (the record; `no` lists refused bets).

Player props (allowed, NFL and NBA, whenever Kalshi lists them): `{id, m: "prop", who: "Full name", stat, side: 0 over or yes / 1 under or no, line, cents, conf, why}`. `cents` is Kalshi's price for that side from the live `kalshi.json` (`props` rows are [kickoff, away short name, player, stat, line, yes price, no price], in dollars), and it must still be within 1.5 cents when the site places it. Touchdowns: `td` with line 0.5. Stats use the names in `players.json` (`carries`, not `car`). `players.json` has our projection (`rows`: game id, player id, side, stat, projection, season average, last five) and `test` says how accurate each stat was. Before any prop, check the news on that player: a big gap from Kalshi nearly always means missing news. Skip questionable players. Props log their own record in `players.json` `log`.

Closing prices: every settled game bet in `mine.json` gets `c.v`, the percent value it had against DraftKings' last price. In the Monday review look at this before wins and losses. Consistently negative means the picks are late or wrong, even in a winning week, so cut back or change the kind of bet.
