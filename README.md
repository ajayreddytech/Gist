# Gist — the real news, in swipes

**Five trusted stories a day, in plain words, as swipe cards.**

Gist turns the day's top stories from established newsrooms into short, easy-to-read cards for Canada, Toronto, India and the world. Swipe right when you've read it, left to skip. Ten minutes a day, and you're up to date.

## The problem

News is everywhere, but it's exhausting. Headlines are jargon-heavy, feeds never end, and it's hard to tell which stories are actually confirmed. Most people either drown in it or give up on it.

## The solution

- **A finish line.** Each day ends with a fixed stack of cards, so staying informed has a clear stop.
- **Plain language.** Each story is rewritten in simple words using only the facts from the original report. Works with a free Google Gemini key, and falls back to an offline simplifier if AI is unavailable.
- **Cross-checked.** Stories covered by two or more outlets get a "Confirmed by N outlets" badge.
- **Trusted sources only.** Public broadcasters and established newspapers with published corrections policies. No social media, no blogs.
- **Always the original.** Every card links to the full reports.
- **Your choices.** Pick any mix of 34 regions (World, countries, provinces and states, cities), 28 categories, and how many cards you want (5, 10, 15, 20 or custom).
- **Sign-in.** Google sign-in syncs your choices across devices (set up Firebase in `public/firebase-config.js`).

## Benefits

- Builds real news knowledge in about ten minutes a day.
- Works like a native app: install it from the browser on phone, tablet or desktop, and dark mode. The app opens even when offline.
- Free to run, no ads, no social feeds.

## Unique features

- **Swipe-card news with built-in cross-checking**: you see how many outlets confirmed a story before you read it.
- **Simple-language summaries that never invent facts**, with or without AI.
- **Regional focus**: Toronto stories are picked out of Canadian national coverage automatically.

## Quick start

Requires Node.js 18 or newer. No packages to install.

```bash
git clone https://github.com/ajayreddytech/Gist.git
cd Gist
node local-server.js
```

Open http://localhost:3000.

For AI-simplified summaries, set a free Google Gemini key first:

```bash
GEMINI_API_KEY=your-key node local-server.js        # macOS / Linux
$env:GEMINI_API_KEY="your-key"; node local-server.js # Windows PowerShell
```

## Roadmap

- One-click deployment on Vercel
- More regions and outlets

## Honest limits

Gist confirms coverage, not truth. Summaries are based on headlines and the outlet's short description, not the full article. For anything important, read the original.

## License

All rights reserved.
