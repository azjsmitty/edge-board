# Claude's $100 bets: how the morning run works

`claude-picks.json` holds Claude's own picks. `paper.mjs` (run by the site's refresh) locks them into `mine.json` and settles them. Never edit `mine.json` or `tried.txt` by hand, and never remove or change a bet after it is placed.

claude-picks.json:
- `today`: `{d: "YYYY-MM-DD" (Eastern), text}`. One to three plain sentences: what was bet, what was passed on, or why there is no bet today.
- `bets[]`: today's new picks only. `id` = the game's id in data.json. `m` = ml, spread or total. `side` = 0 away or over, 1 home or under, 2 draw. `line` as a bettor reads it from the picked side (home spread = minus the away line; 0 for ml). `odds` and `book` must match data.json exactly (book order is `books`), or the bet is refused. `conf` = Claude's honest win chance, 0 to 1. `why` = two to four plain sentences, including the main risk. At most 500 characters.
- `notes[]`: `{d, text}`, newest first, up to 12. The lessons. Read them before picking.

Useful data: `data.json` (every book's odds, expert counts), `model.json` (our score projections, `y` says who is out), `today.json` (injuries, trades, weather), `mine.json` (the record; `no` lists refused bets).
