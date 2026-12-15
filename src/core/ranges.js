// Page-range parsing shared by Split and Organize.
// Users type 1-based pages ("1-3, 5, 8-"); everything returned is 0-based.

/**
 * Parses a comma-separated list of pages and ranges into groups of 0-based page indices.
 * "1-3, 5, 8-" on a 10-page PDF gives [[0,1,2], [4], [7,8,9]].
 * A range may run backwards ("5-3" gives [4,3,2]); an open end ("8-") runs to the last page.
 * @param {string} input
 * @param {number} pageCount
 * @returns {number[][]}
 */
export function parseRanges(input, pageCount) {
  const parts = String(input).split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) throw new RangeError("Type at least one page, like 1-3 or 5.");
  return parts.map((part) => {
    const m = /^(\d+)?\s*(-)?\s*(\d+)?$/.exec(part);
    if (!m || (!m[1] && !m[3])) throw new RangeError(`"${part}" is not a page or range.`);
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : pageCount) : from;
    for (const n of [from, to]) {
      if (n < 1 || n > pageCount) throw new RangeError(`Page ${n} doesn't exist. This PDF has ${pageCount} page${pageCount === 1 ? "" : "s"}.`);
    }
    const step = to >= from ? 1 : -1;
    const group = [];
    for (let n = from; n !== to + step; n += step) group.push(n - 1);
    return group;
  });
}

/**
 * Splits page indices 0..pageCount-1 into consecutive chunks of `size` pages.
 * @param {number} pageCount
 * @param {number} size
 * @returns {number[][]}
 */
export function chunkPages(pageCount, size) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("Pages per file must be a whole number of at least 1.");
  const groups = [];
  for (let start = 0; start < pageCount; start += size) {
    groups.push(Array.from({ length: Math.min(size, pageCount - start) }, (_, i) => start + i));
  }
  return groups;
}

/**
 * Describes a group of 0-based indices as a 1-based label for file names ("1-3", "5").
 * @param {number[]} group
 */
export function groupLabel(group) {
  const first = group[0] + 1;
  const last = group[group.length - 1] + 1;
  return first === last ? String(first) : `${first}-${last}`;
}
