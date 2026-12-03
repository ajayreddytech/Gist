# Gist — the real news, in swipes

Every day Gist reads a short list of trusted news outlets and turns the top stories
for **Canada, Toronto, India and Global** into swipe cards. Each card is a short,
plain-language summary you can read in a few seconds.

## Run it

Requires Node.js 18 or newer. There are no packages to install.

```bash
cd Gist
node server.js
```

Open http://localhost:3000 in your browser (on a phone, use your computer's address on the same Wi-Fi, e.g. `http://192.168.x.x:3000`).

### Turn on kid-friendly summaries (recommended, free)

Without a key, Gist shows the outlet's own first sentences, which are not always simple.
With a free Google Gemini API key, Gemini rewrites every card in very simple words, using only the
facts from the outlet's report.

1. Create a free key at Google AI Studio (https://aistudio.google.com/apikey).
2. Start the app with the key:

```bash
# Windows PowerShell
$env:GEMINI_API_KEY = "your-key"; node server.js

# macOS / Linux
GEMINI_API_KEY=your-key node server.js
```

Optional settings:
- `GIST_MODEL`: Gemini model name (default `gemini-2.5-flash`). Free-tier models change over time, so if you get a model error, check the current list in AI Studio and set this.
- `GIST_TZ`: time zone that decides when a "day" starts (default `America/Toronto`).
- `PORT`: web port (default 3000).

Free-tier limits apply. Gist makes only a few requests per day (about one per 12 stories), so it stays well within them.

## How it works

1. **Daily pool.** The first time the app is opened each day (and every 30 minutes after that, so a new day appears automatically), Gist fetches the RSS feeds listed in `lib/sources.js`.
2. **Cross-checking.** Stories with overlapping headlines from different outlets are grouped together. A story covered by two or more outlets gets a **"✓ Confirmed by N outlets"** badge. Single-outlet stories are shown too, but without that badge.
3. **Ranking.** Stories are ranked by how many outlets cover them, how recent they are, and how central the outlet's feed is (front pages rank above niche sections).
4. **Your interests.** The ⚙ panel lets you choose regions, topics, specific keywords, how many cards (5, 10, 15 or 20), and whether to show *only* matching stories. The choice is applied to today's pool immediately.
5. **Cards.** Swipe **right** (or ✓) to mark a card as read, **left** (or ✕) to skip it. Tap a card (or ⓘ) for the original headline and links to every outlet that covered it. Read cards disappear from the stack, and the stack refills the next day.

Keyboard shortcuts on a computer: ← skip, → read, Enter to open details.

## Trusted sources

Gist only reads outlets listed in `lib/sources.js`:

| Region | Outlets |
|---|---|
| Canada | CBC News (top stories, Canada, business), BBC News (US & Canada, filtered to Canada stories) |
| Toronto | CBC Toronto, plus any Canada story that mentions Toronto, the GTA or Ontario |
| India | The Hindu (national), BBC News (India) |
| Global | BBC News (world, business, tech, science, health, sport), NPR, CBC News (world) |

To add an outlet, add an entry with its RSS/Atom URL and region. Stories are checked by
the same process, so there is no special code to write.

### What "not fake" means here, honestly

- Gist does **not** write its own news. It shows the outlets' reports, and always links to the original.
- It only reads established broadcasters and newspapers that publish standards and corrections policies. Social media, blogs and unknown sites are not included.
- Stories that several independent outlets report are marked as confirmed. This catches many errors and one-outlet rumours, but **no software can guarantee that a story is true**. Check the original link for anything important.
- Summaries are based only on the headline and the outlet's own short description. Gist does not read the full article, so details in a card may be incomplete. Use "Read original" for the full picture.
- You can edit the source list. Review it against your own standards.

## Files

```
server.js            Web server, daily refresh, preferences, API
lib/sources.js       Trusted outlets and their feeds
lib/pipeline.js      Fetching, grouping same stories, ranking, daily build
lib/summarize.js     Kid-friendly rewrite with Google Gemini (optional, free key)
lib/rss.js           RSS / Atom reader (no dependencies)
lib/topics.js        Topic list and keyword matching
public/              The app: index.html, styles.css, app.js
data/                Created automatically: daily news pools and your preferences (not committed)
tests/               Unit tests:  npm test
```

## Notes and limits

- Reuters and AP do not offer public RSS feeds, so they are not included. A paid feed or API would be needed.
- If a feed is down, Gist skips it and the footer shows how many outlets were unavailable.
- Your interests are saved on the machine running the server (`data/prefs.json`). Which cards you have read is saved in your browser.
- The app is designed for personal use on your own machine or home network. Do not expose it to the internet without adding a login.
