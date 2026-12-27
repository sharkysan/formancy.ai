import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * Every relative link in the repository's root Markdown files reaches a file, and every anchor
 * reaches a heading.
 *
 * These files are read on GitHub, which builds nothing, so no build of this repository looks
 * at them: `build:web` checks the documentation site's links, and the root `README.md` is not
 * part of the site. A link to a missing file 404s; a link to a missing anchor opens the page at
 * its top and says nothing at all. The README's status badge pointed at `#formancy`, an
 * anchor gone since the title became `formancy.ai`, which GitHub gives the id `formancyai`.
 *
 * Anchors are resolved the way GitHub makes them: from a heading's rendered text, lowercased,
 * with punctuation other than `-` and `_` removed and each space made a `-`, a repeated heading
 * taking `-1`, `-2` after its first; an element's `id` in the file's own HTML counts as well,
 * and an `<a>`'s `name`, read as attributes rather than as words anywhere in a tag. The files
 * are listed from the directory, so a new one is read without being named here.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

const rootDocuments = readdirSync(repo).filter((name) => name.endsWith('.md'))

/**
 * `text` with every match of `pattern` removed, again until nothing more is: one pass over
 * `<!-<!-- -->- x -->` leaves a comment behind, and CodeQL holds any single pass of a multi-character
 * removal to that (js/incomplete-multi-character-sanitization). Nothing here sanitises anything,
 * but a reader that misses an anchor for the same reason would be wrong in the same way.
 */
function stripped(text: string, pattern: RegExp): string {
  let previous: string
  do {
    previous = text
    text = text.replace(pattern, '')
  } while (text !== previous)
  return text
}

/** The file without its fenced blocks and HTML comments, which hold text rather than links or headings. */
function outsideFences(text: string): string {
  const lines: string[] = []
  let fence: string | undefined
  for (const line of text.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence === undefined && marker !== undefined) {
      fence = marker
      continue
    }
    if (fence !== undefined) {
      if (marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length) fence = undefined
      continue
    }
    lines.push(line)
  }
  return stripped(lines.join('\n'), /<!--[\s\S]*?-->/g)
}

/** Inline code holds text too, but only once a heading has been read: a heading's code is its id's. */
const withoutCode = (text: string): string => text.replace(/(`+)[^`\n]+?\1/g, '')

const entity = /&(?:#\d+|#x[\da-f]+|[a-z]+);/gi

/**
 * Every HTML start tag in `text`, with its attributes as GitHub's sanitiser reads them: quoted
 * with either mark or not quoted at all. A tag is matched whole, quoted values included, so a
 * `>` or a `name='…'` written inside another attribute's value stays inside that value.
 */
function* tags(text: string): Generator<{ name: string; attributes: ReadonlyMap<string, string> }> {
  const value = `(?:"[^"]*"|'[^']*'|[^\\s"'=<>\`]+)`
  const attribute = `\\s+[^\\s"'>/=]+(?:\\s*=\\s*${value})?`
  for (const tag of text.matchAll(new RegExp(`<([a-z][\\w-]*)((?:${attribute})*)\\s*/?>`, 'gi'))) {
    const attributes = new Map<string, string>()
    for (const pair of tag[2]!.matchAll(/\s+([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      attributes.set(pair[1]!.toLowerCase(), (pair[2] ?? pair[3] ?? pair[4] ?? '').replace(/&amp;/g, '&'))
    }
    yield { name: tag[1]!.toLowerCase(), attributes }
  }
}

/**
 * The id GitHub gives a heading. Its text is taken as rendered — a link by its words, inline
 * code by its contents, emphasis and tags dropped — and then slugged as github-slugger does:
 * everything but letters, marks, numbers, spaces, `-` and `_` removed, each space a `-`.
 */
function slug(heading: string): string {
  const rendered = stripped(heading, /<[^>]+>/g)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split(/(`+[^`]*?`+)/)
    .map((part, index) =>
      // Odd parts are code spans, whose underscores and asterisks are literal.
      index % 2 === 1 ? part.replace(/`/g, '') : part.replace(/[*~]/g, '').replace(/(^|\W)_+|_+(?=\W|$)/g, '$1'),
    )
    .join('')
    .replace(entity, '')
  return rendered
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, '')
    .replace(/ /g, '-')
}

const anchorCache = new Map<string, ReadonlySet<string>>()

/** Every anchor a Markdown file answers to: its headings' ids and its HTML's own. */
function anchorsOf(file: string): ReadonlySet<string> {
  const cached = anchorCache.get(file)
  if (cached) return cached
  const anchors = anchorsIn(readFileSync(file, 'utf8'), relative(repo, file))
  anchorCache.set(file, anchors)
  return anchors
}

function anchorsIn(markdown: string, name = 'the text'): ReadonlySet<string> {
  const text = outsideFences(markdown)
  const anchors = new Set<string>()
  const seen = new Map<string, number>()
  let previous = ''
  for (const line of text.split('\n')) {
    // An underlined heading is one this reader has no rule for; it would slug the line above
    // as a paragraph and report its anchor missing, so it refuses the file instead.
    if (/^ {0,3}(?:=+|-+)\s*$/.test(line) && previous.trim() !== '' && !/^ {0,3}#/.test(previous)) {
      throw new Error(`${name}: an underlined (setext) heading under "${previous}" is not read`)
    }
    previous = line
    const heading = /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line)?.[1]
    if (heading === undefined) continue
    const base = slug(heading)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    anchors.add(count === 0 ? base : `${base}-${count}`)
  }
  // Any element's `id` is an anchor, and an `<a>`'s `name`, as in the HTML GitHub keeps.
  for (const { name: element, attributes } of tags(withoutCode(text))) {
    for (const anchor of [attributes.get('id'), element === 'a' ? attributes.get('name') : undefined]) {
      if (anchor !== undefined && anchor !== '') anchors.add(anchor)
    }
  }
  return anchors
}

/**
 * Every link target in a file: Markdown's inline links and images and its references, and
 * HTML's `href`, `src` and every candidate a `srcset` lists.
 */
function linksOf(text: string): string[] {
  const body = withoutCode(outsideFences(text))
  const html = [...tags(body)].flatMap(({ attributes }) => [
    ...['href', 'src'].flatMap((key) => (attributes.has(key) ? [attributes.get(key)!] : [])),
    // A candidate is an address and, after white space, its width or density.
    ...(attributes.get('srcset') ?? '')
      .split(',')
      .map((candidate) => candidate.trim().split(/\s+/)[0]!)
      .filter((address) => address !== ''),
  ])
  return [
    ...[...body.matchAll(/\]\(\s*<([^>]*)>/g)].map((match) => match[1]!),
    ...[...body.matchAll(/\]\(\s*([^<\s)][^\s)]*)/g)].map((match) => match[1]!),
    ...[...body.matchAll(/^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/gm)].map((match) => match[1]!),
    ...html,
  ]
}

/** What is wrong with one link from `file`, or `undefined` when it resolves. */
function brokenLink(file: string, link: string): string | undefined {
  // A scheme means another site or an address; those are not this repository's to resolve.
  if (/^[a-z][a-z\d+.-]*:/i.test(link)) return undefined
  const hash = link.indexOf('#')
  const path = decodeURIComponent(hash === -1 ? link : link.slice(0, hash))
  const anchor = hash === -1 ? undefined : decodeURIComponent(link.slice(hash + 1))
  // GitHub resolves a path starting at `/` from the repository's root.
  const target = path === '' ? file : path.startsWith('/') ? join(repo, path) : resolve(dirname(file), path)
  if (!existsSync(target)) return `${link}: no file ${relative(repo, target)}`
  if (anchor === undefined || anchor === '') return undefined
  if (statSync(target).isDirectory()) return `${link}: an anchor on a directory`
  if (extname(target) !== '.md') {
    // A source file's anchor is a line, which GitHub numbers itself.
    return /^L\d+(?:-L\d+)?$/.test(anchor) ? undefined : `${link}: no line anchor`
  }
  return anchorsOf(target).has(anchor) ? undefined : `${link}: no heading or anchor #${anchor} in ${relative(repo, target)}`
}

describe('the root Markdown files', () => {
  // A walk that found nothing would pass every test below while checking nothing.
  test('are found, the README and CONTRIBUTING among them', () => {
    expect(rootDocuments).toEqual(expect.arrayContaining(['README.md', 'CONTRIBUTING.md']))
  })

  // A link that names a file that moved, or a section somebody renamed, fails here rather than
  // on GitHub, where the one says 404 and the other says nothing.
  test.each(rootDocuments)('%s links only to files and anchors that exist', (name) => {
    const file = join(repo, name)
    const broken = linksOf(readFileSync(file, 'utf8'))
      .map((link) => brokenLink(file, link))
      .filter((problem) => problem !== undefined)
    expect(broken).toEqual([])
  })
})

/** Every Markdown file under a directory, but for what is installed or built there. */
function markdownUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return ['node_modules', 'dist'].includes(entry.name) ? [] : markdownUnder(join(directory, entry.name))
    return entry.name.endsWith('.md') ? [join(directory, entry.name)] : []
  })
}

/** Whether a link names a file from where it stands: with no scheme, not from the root, and not a heading of its own page. */
const isRelative = (link: string): boolean => !/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(link)

describe('the other Markdown files', () => {
  test('link only to files that exist', () => {
    const files = ['docs', 'packages', 'templates'].flatMap((directory) => markdownUnder(join(repo, directory)))
    expect(files.length, 'no file was read').toBeGreaterThan(300)
    const broken = files.flatMap((file) =>
      linksOf(readFileSync(file, 'utf8'))
        .filter((link) => isRelative(link) && !existsSync(resolve(dirname(file), decodeURIComponent(link.split('#')[0]!))))
        .map((link) => `${relative(repo, file)}: ${link}`),
    )
    expect(broken).toEqual([])
  })

  // The site keeps such a link as it is written, and there is no such file on it. Four of them on the page about the schema went nowhere.
  test('and a page of the site links to no file of the repository as though it stood beside it', () => {
    const pages = markdownUnder(join(here, 'content', 'docs'))
    expect(pages.length, 'no page was read').toBeGreaterThan(15)
    const relativeOnes = pages.flatMap((page) =>
      linksOf(readFileSync(page, 'utf8'))
        .filter(isRelative)
        .map((link) => `${relative(repo, page)}: ${link}`),
    )
    expect(relativeOnes).toEqual([])
  })
})

describe('the link reader', () => {
  // The rule is GitHub's, and a slug that kept a dot or dropped a dash would report a good
  // anchor broken or, worse, a broken one good.
  test('slugs a heading as GitHub does', () => {
    expect(slug('formancy.ai')).toBe('formancyai')
    expect(slug('Paid modules, built on formancy')).toBe('paid-modules-built-on-formancy')
    expect(slug('Build the form. Ship your product.')).toBe('build-the-form-ship-your-product')
    expect(slug('Use `FORMANCY_S3_BUCKET` — or *not*')).toBe('use-formancy_s3_bucket--or-not')
    expect(slug('[0051](x.md) & the reader')).toBe('0051--the-reader')
  })

  // A link in HTML, a link with an anchor into another file, and a reference definition are
  // each a shape the README uses or has used; a reader that knew only `[..](..)` would pass
  // them unread.
  test('reads Markdown, reference and HTML links, and none inside code', () => {
    const text = [
      '[a](./one.md) ![b](two.png "title") [c](<three four.md>)',
      '[d]: ./five.md#part',
      '<a href="#six"><img src="./seven.svg" /></a>',
      '`[not](./a-link.md)`',
      '```',
      '[nor](./this.md)',
      '```',
    ].join('\n')
    expect(linksOf(text).sort()).toEqual(['#six', './five.md#part', './one.md', './seven.svg', 'three four.md', 'two.png'].sort())
  })

  // A picture's other sources are links too, and HTML lets an attribute go unquoted; a reader
  // that knew only `href="…"` and `src="…"` would pass either broken and unread.
  test('reads every source a srcset names, and unquoted attributes', () => {
    const text = ['<picture><source srcset="./wide.png 2x, ./narrow.png 600w" /><img src=./one.png alt="x" /></picture>', '<a href=./two.md>unquoted</a>'].join(
      '\n',
    )
    expect(linksOf(text).sort()).toEqual(['./narrow.png', './one.png', './two.md', './wide.png'])
  })

  // An anchor is an attribute of an element, not the words `name='…'` wherever they occur: inside
  // another attribute's value they name nothing, and counting them would pass a link to nothing.
  // A `name` is an anchor only on an `<a>`.
  test('takes an id or a name only where it is an attribute', () => {
    const anchors = anchorsIn('<img alt="a name=\'ghost\' in an alt" name="nor" /> <a name="real"></a> <span id=bare></span>')
    expect([...anchors].sort()).toEqual(['bare', 'real'])
  })

  // A comment that one pass of the removal would rebuild is still a comment, and a link in it
  // is no link: read as one, a link left in a comment would be reported broken or, worse, count.
  test('reads nothing inside a comment, even one a single pass would leave', () => {
    expect(outsideFences('a<!-<!-- -->- [x](./gone.md) -->b')).toBe('ab')
  })

  // The README's own links include both, and either left unresolved would let a broken one by.
  test('finds an anchor that is missing, in the same file and in another', () => {
    const readme = join(repo, 'README.md')
    expect(brokenLink(readme, '#formancy')).toMatch(/no heading or anchor #formancy/)
    expect(brokenLink(readme, './CONTRIBUTING.md#no-such-section')).toMatch(/no heading or anchor/)
    expect(brokenLink(readme, './CONTRIBUTING.md#run-the-source')).toBeUndefined()
    expect(brokenLink(readme, './no-such-file.md')).toMatch(/no file/)
  })
})
