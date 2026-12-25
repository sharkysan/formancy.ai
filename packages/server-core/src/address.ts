/**
 * Deciding whether an address is somewhere this server may fetch from.
 *
 * A self-hosted formancy sits inside somebody's private network and webhook
 * URLs are written by whoever can edit a form, which makes the server a
 * confused deputy: it can reach the database, the metadata service and every
 * internal admin panel, and it will fetch whatever it is told to.
 *
 * This half is pure — given an address, is it private — so it lives here and is
 * tested exhaustively. The rest lives in @formancy/server, because it cannot be
 * pure: parsing a URL needs `URL`, and resolving a hostname then connecting to
 * the address that was checked, rather than re-resolving, needs Node's DNS and
 * a custom agent. This package has no @types/node by design, and hand-rolling
 * a URL parser for a security check is how such a check gets quietly wrong.
 * All three parts are necessary. Validating a URL and then handing it to fetch is defeated by DNS
 * rebinding — the name resolves to a public address for the check and a private
 * one for the request — and that is the difference between a mitigation and
 * theatre.
 */

/** Everything before the first dot, as four octets, or undefined. */
function ipv4Octets(address: string): [number, number, number, number] | undefined {
  const parts = address.split('.')
  if (parts.length !== 4) return undefined

  const octets = parts.map((part) => {
    // Reject '', '1e2', '0x7f', ' 1' and leading zeros that some parsers read
    // as octal. Only plain decimal counts.
    if (!/^\d{1,3}$/.test(part)) return Number.NaN
    return Number(part)
  })

  if (octets.some((octet) => Number.isNaN(octet) || octet > 255)) return undefined
  return octets as [number, number, number, number]
}

/** An IPv6 address as its eight groups, however it is written, or undefined for what is none. */
function ipv6Groups(address: string): number[] | undefined {
  // The last two groups may be written as an IPv4 address.
  const dotted = /^(.*:)([^:]*\.[^:]*)$/.exec(address)
  const octets = dotted === null ? undefined : ipv4Octets(dotted[2]!)
  if (dotted !== null && octets === undefined) return undefined
  const written = octets === undefined ? address : `${dotted![1]!}${(octets[0] * 256 + octets[1]).toString(16)}:${(octets[2] * 256 + octets[3]).toString(16)}`

  const halves = written.split('::').map((half) => (half === '' ? [] : half.split(':')))
  if (halves.length > 2 || halves.flat().some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return undefined
  const [before = [], after] = halves
  // `::` stands for the groups left out, of which there is at least one.
  const left = 8 - before.length - (after?.length ?? 0)
  if (after === undefined ? left !== 0 : left < 1) return undefined
  return [...before, ...Array.from({ length: after === undefined ? 0 : left }, () => '0'), ...(after ?? [])].map((group) => Number.parseInt(group, 16))
}

/** The IPv4 address two groups of an IPv6 one are. */
const asIpv4 = (high: number, low: number): string => [high >> 8, high & 255, low >> 8, low & 255].join('.')

function isPrivateIpv6(groups: readonly number[]): boolean {
  const [a, b, c, d, e, f, g, h] = groups as [number, number, number, number, number, number, number, number]
  const nothingBefore = a === 0 && b === 0 && c === 0 && d === 0 && e === 0

  // An IPv4 address in another spelling, or on its way through a translator or a tunnel, is judged as the one it is: `::ffff:127.0.0.1`,
  // which `new URL` writes `::ffff:7f00:1`, the `::127.0.0.1` it replaced, `64:ff9b::/96` and `2002::/16`. `::` and `::1` are 0.0.0.0 and 0.0.0.1.
  if (nothingBefore && (f === 0xffff || f === 0)) return isPrivateAddress(asIpv4(g, h))
  if (a === 0x64 && b === 0xff9b && c === 0 && d === 0 && e === 0 && f === 0) return isPrivateAddress(asIpv4(g, h))
  if (a === 0x2002) return isPrivateAddress(asIpv4(b, c))

  // Teredo, which is an address in a tunnel, and the range kept for examples.
  if (a === 0x2001 && (b === 0 || b === 0xdb8)) return true
  // 2000::/3 is all of IPv6 that is given out for the public network. What is a network's own is outside it, fc00::/7, fe80::/10, the
  // retired fec0::/10 and a translator's 64:ff9b:1::/48, and so is multicast and what nobody has been given.
  return a < 0x2000 || a > 0x3fff
}

/**
 * Whether this address is one the server must not be pointed at.
 *
 * Unparseable input counts as private. An address this cannot classify is one
 * it cannot vouch for, and the safe direction is refusing to fetch.
 */
export function isPrivateAddress(address: string): boolean {
  const trimmed = address.trim().toLowerCase()
  if (trimmed === '') return true

  // Strip a zone index (`fe80::1%eth0`) and brackets (`[::1]`).
  const bare = trimmed.replace(/^\[|\]$/g, '').split('%')[0] ?? ''

  const octets = ipv4Octets(bare)
  if (octets !== undefined) {
    const [a, b, c] = octets
    if (a === 0) return true // "this network" — 0.0.0.0 is a local wildcard
    if (a === 10) return true // RFC1918
    if (a === 127) return true // loopback
    if (a === 169 && b === 254) return true // link-local, including 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true // RFC1918
    if (a === 192 && b === 168) return true // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true // carrier-grade NAT
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true // IETF protocol assignments, and the examples' range
    if (a === 198 && (b === 18 || b === 19)) return true // benchmarking
    if (a >= 224) return true // multicast and reserved, up to 255.255.255.255
    return false
  }

  const groups = ipv6Groups(bare)
  if (groups !== undefined) return isPrivateIpv6(groups)

  // Not an address at all — a hostname, or nonsense. The caller resolves
  // hostnames and checks what comes back; anything else fails closed.
  return true
}

/**
 * Whether this is a literal IP address rather than a hostname.
 *
 * The two need different treatment and conflating them breaks the check in
 * both directions: `isPrivateAddress` fails closed on anything it cannot
 * parse, which is correct for an address that came back from DNS and wrong for
 * `example.ch`, where it would refuse every hostname in the world.
 */
export function isIpLiteral(host: string): boolean {
  const bare = host.trim().replace(/^\[|\]$/g, '')
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(bare)) return true
  // Anything with a colon is IPv6; a hostname cannot contain one.
  return bare.includes(':')
}
