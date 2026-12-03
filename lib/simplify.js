// Offline fallback for the kid-friendly cards: no AI, no network.
// Used when there is no Gemini key, or when Gemini fails for a batch of stories.
// It only shortens and tidies the outlet's own text. It never adds facts.

const MAX_WORDS_PER_SENTENCE = 22;
const MAX_WHAT_CHARS = 280;
const MAX_HEADLINE_CHARS = 120;

// Plain-English swaps. Keys are matched as whole words, case-insensitively.
const PLAIN = {
  'legislation': 'law',
  'legislature': 'lawmakers',
  'amid': 'during',
  'announced': 'said',
  'announces': 'says',
  'approximately': 'about',
  'commence': 'start',
  'commenced': 'started',
  'demonstrate': 'show',
  'demonstrated': 'showed',
  'facilitate': 'help',
  'implement': 'put in place',
  'implemented': 'put in place',
  'indicated': 'said',
  'initiative': 'plan',
  'subsequently': 'later',
  'utilize': 'use',
  'utilized': 'used',
  'however': 'but',
  'nevertheless': 'still',
  'furthermore': 'also',
  'additionally': 'also',
  'consequently': 'so',
  'regarding': 'about',
  'concerning': 'about',
  'escalate': 'get worse',
  'escalated': 'got worse',
  'casualties': 'people hurt or killed',
  'fatalities': 'deaths',
  'inflation': 'rising prices',
  'deficit': 'shortfall',
  'stimulus': 'government money to help the economy',
};

const PLAIN_RE = new RegExp(`\\b(${Object.keys(PLAIN).join('|')})\\b`, 'gi');

// Abbreviations whose dots must not end a sentence ("U.S.", "Dr.", ...).
const ABBR_RE = /\b(U\.S|U\.K|U\.N|E\.U|Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|No)\./g;
const DOT = '\u0000';

function swapHardWords(text) {
  return text
    .replace(/\b(however|nevertheless|furthermore|additionally|consequently),/gi, '$1')
    .replace(PLAIN_RE, (match) => {
      const repl = PLAIN[match.toLowerCase()];
      if (match[0] === match[0].toUpperCase() && match !== match.toLowerCase()) {
        return repl[0].toUpperCase() + repl.slice(1);
      }
      return repl;
    });
}

function tidy(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;|&#8220;|&#8221;/g, '"')
    .replace(/&#8217;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, '')   // drop bracketed asides
    .replace(/[“”"]/g, '')                  // drop quote marks
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSentences(text) {
  const protectedText = text.replace(ABBR_RE, (m) => m.replace(/\./g, DOT));
  return (protectedText.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [])
    .map((s) => s.replace(new RegExp(DOT, 'g'), '.').trim())
    .filter((s) => s.length > 15);
}

// Split a long sentence only at a clear clause boundary ("; ", ", but ", ", while ", ", and ").
// Both halves must be substantial, otherwise the sentence is kept whole.
function splitLong(sentence) {
  if (sentence.split(' ').length <= MAX_WORDS_PER_SENTENCE) return [sentence];
  const m = sentence.match(/^(.{20,}?)(?:;|,) (?:but |while |and )(.{20,})$/i);
  if (!m) return [sentence];
  const [, first, rest] = m;
  if (first.split(' ').length < 4 || rest.split(' ').length < 4) return [sentence];
  return [first.trim() + '.', rest[0].toUpperCase() + rest.slice(1)];
}

function ensureEnd(s) {
  return /[.!?]$/.test(s) ? s : s + '.';
}

function truncate(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (lastStop > max * 0.5) return cut.slice(0, lastStop + 1);
  return cut.replace(/\s+\S*$/, '') + '...';
}

// Simplify one story into { headline, whatHappened, whyItMatters, mode }.
export function simplifyStory(story) {
  const title = swapHardWords(tidy(story.title)).replace(/^(live|analysis|opinion|explainer)\s*[:|-]\s*/i, '');
  const headline = truncate(title, MAX_HEADLINE_CHARS);

  const body = swapHardWords(tidy(story.description));
  const pieces = splitSentences(body).slice(0, 3).flatMap(splitLong).map(ensureEnd);
  const whatHappened = pieces.length
    ? truncate(pieces.slice(0, 2).join(' '), MAX_WHAT_CHARS)
    : 'Tap "Read original" to read the full report.';

  return { headline, whatHappened, whyItMatters: '', mode: 'basic' };
}
