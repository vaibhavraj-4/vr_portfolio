// Helpers that turn the HTML-ish strings stored in the content collections
// into structured pieces the components can lay out.

export type DescriptionBlock =
  | { type: 'paragraph'; html: string }
  | { type: 'details'; items: { label: string; html: string }[] }
  | { type: 'result'; label: string; html: string };

const DOUBLE_BREAK = /(?:<br\s*\/?>\s*){2,}/i;
const SINGLE_BREAK = /<br\s*\/?>/i;
// A line that starts with a bold label, e.g. "<strong>Pipeline:</strong> every five minutes ..."
const LABELLED_LINE = /^<strong>\s*([^<:]{1,48}):\s*<\/strong>\s*([\s\S]+)$/i;

/**
 * Splits a project description into paragraphs, labelled detail lists and a
 * "Results" block. Text that does not follow the "<strong>Label:</strong> text"
 * pattern is returned unchanged as a paragraph, so any description still renders.
 */
export function parseDescription(html: string): DescriptionBlock[] {
  const blocks: DescriptionBlock[] = [];
  const chunks = html
    .split(DOUBLE_BREAK)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  for (const chunk of chunks) {
    const lines = chunk
      .split(SINGLE_BREAK)
      .map((line) => line.trim())
      .filter(Boolean);
    const matches = lines.map((line) => line.match(LABELLED_LINE));

    if (lines.length > 0 && matches.every(Boolean)) {
      const items = matches.map((match) => ({
        label: match![1].trim(),
        html: match![2].trim(),
      }));
      if (items.length === 1 && /^results?$/i.test(items[0].label)) {
        blocks.push({ type: 'result', label: items[0].label, html: items[0].html });
      } else {
        blocks.push({ type: 'details', items });
      }
    } else {
      blocks.push({ type: 'paragraph', html: lines.join('<br />') });
    }
  }

  return blocks;
}

/**
 * Splits text on blank lines (two or more <br> tags in a row) so each part
 * can be its own paragraph. Single <br> tags are left in place.
 */
export function splitParagraphs(html: string): string[] {
  return html
    .split(DOUBLE_BREAK)
    .map((part) => part.trim())
    .filter(Boolean);
}

export type ArrowKind = 'arrow-right' | 'arrow-up-right';

/**
 * Link labels in the content end with a typed arrow ("Read case study →").
 * The arrow is drawn as an icon instead, so it is removed from the text here.
 */
export function splitLinkLabel(
  label: string,
  fallback: ArrowKind = 'arrow-right'
): { text: string; arrow: ArrowKind } {
  const match = label.match(/^(.*?)\s*([→↗])\s*$/);
  if (!match) return { text: label.trim(), arrow: fallback };
  return {
    text: match[1].trim(),
    arrow: match[2] === '↗' ? 'arrow-up-right' : 'arrow-right',
  };
}

/**
 * Encodes spaces and other unsafe characters in a /public path without touching
 * slashes. Paths that are already encoded are left as they are.
 */
export function assetUrl(path: string): string {
  try {
    return encodeURI(decodeURI(path));
  } catch {
    return encodeURI(path);
  }
}

/** Shows a URL without its protocol or trailing slash. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}
