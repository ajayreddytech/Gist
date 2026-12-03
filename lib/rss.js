// Minimal RSS 2.0 / Atom parser. No dependencies.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

function decode(s) {
  return s
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}

// Feeds escape HTML either as CDATA or as entities, so decode, strip tags, then decode once more.
function clean(raw) {
  const noCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const text = decode(decode(noCdata).replace(/<[^>]+>/g, ' '));
  return text.replace(/\s+/g, ' ').trim();
}

function tag(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i');
  const m = block.match(re);
  return m ? clean(m[1]) : '';
}

function linkOf(block) {
  const text = tag(block, 'link');
  if (text) return text;
  const m = block.match(/<link[^>]*href="([^"]+)"/i);
  return m ? decode(m[1]) : '';
}

export function parseFeed(xml) {
  const blocks =
    xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ||
    xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ||
    [];

  return blocks
    .map((b) => {
      const dateText = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date');
      const published = dateText ? new Date(dateText) : null;
      return {
        title: tag(b, 'title'),
        link: linkOf(b),
        description: tag(b, 'description') || tag(b, 'summary') || tag(b, 'content'),
        published: published && !isNaN(published) ? published.toISOString() : null,
      };
    })
    .filter((i) => i.title && /^https?:\/\//.test(i.link));
}
