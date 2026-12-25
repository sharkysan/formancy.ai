import { describe, expect, test } from 'vitest'
import { isIpLiteral, isPrivateAddress } from './address.js'

/**
 * A self-hosted formancy sits inside somebody's private network, and webhook
 * URLs are written by whoever can edit a form. That makes the server a
 * confused deputy: it can reach the database, the metadata service and every
 * internal admin panel, and it will fetch whatever it is told to.
 */
describe('isPrivateAddress', () => {
  test('loopback', () => {
    for (const address of ['127.0.0.1', '127.1.2.3', '::1', '0.0.0.0']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
  })

  test('the RFC1918 ranges', () => {
    for (const address of ['10.0.0.1', '172.16.0.1', '172.31.255.254', '192.168.1.1']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
  })

  test('addresses next to those ranges are public, so the check is not a prefix match', () => {
    // 172.15 and 172.32 are outside 172.16/12, and 11.x is not 10.x. A
    // string-prefix implementation gets these wrong in both directions.
    for (const address of ['172.15.0.1', '172.32.0.1', '11.0.0.1', '192.169.1.1', '9.255.255.255']) {
      expect(isPrivateAddress(address), address).toBe(false)
    }
  })

  test('the cloud metadata service, which is the one everybody targets', () => {
    // 169.254.169.254 hands out credentials on AWS, GCP and Azure. Link-local
    // as a whole is refused rather than that one address, because
    // 169.254.169.253 and friends are equally not ours to fetch.
    expect(isPrivateAddress('169.254.169.254')).toBe(true)
    expect(isPrivateAddress('169.254.1.1')).toBe(true)
  })

  test('carrier-grade NAT', () => {
    expect(isPrivateAddress('100.64.0.1')).toBe(true)
    expect(isPrivateAddress('100.127.255.255')).toBe(true)
    expect(isPrivateAddress('100.128.0.1')).toBe(false)
  })

  test('IPv6 unique-local and link-local', () => {
    for (const address of ['fc00::1', 'fd12:3456::1', 'fe80::1']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
  })

  test('IPv4-mapped IPv6, which is the same private address wearing a hat', () => {
    // ::ffff:127.0.0.1 resolves to loopback. Checking the textual form without
    // unwrapping it lets every private range straight through.
    for (const address of ['::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:169.254.169.254']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
    expect(isPrivateAddress('::ffff:93.184.216.34')).toBe(false)
  })

  test('the same address in each way IPv6 has of writing it', () => {
    // `new URL` writes `[::ffff:127.0.0.1]` as `[::ffff:7f00:1]`, so a check that knows the dotted way alone never meets it.
    for (const address of [
      '[::ffff:7f00:1]',
      '::FFFF:7F00:0001',
      '0:0:0:0:0:ffff:a00:1',
      '::ffff:a9fe:a9fe',
      '0:0:0:0:0:0:0:1',
      '0000:0000:0000:0000:0000:0000:0000:0000',
    ]) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
    expect(isPrivateAddress('::ffff:5db8:d822')).toBe(false)
  })

  test('an IPv4 address carried inside an IPv6 one, by a translator or a tunnel', () => {
    // A network with a translator takes the packet out of the wrapping and sends it to the address inside.
    for (const address of ['64:ff9b::7f00:1', '64:ff9b::10.0.0.1', '64:ff9b:1::1', '2002:7f00:1::', '2002:c0a8:101::1', '::7f00:1', '2001:0:1:2:3:4:5:6']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
    expect(isPrivateAddress('64:ff9b::5db8:d822')).toBe(false)
  })

  test('site-local, which is retired and still routed where it was set up, and the ranges kept for examples and for nothing', () => {
    for (const address of ['fec0::1', 'feff::1', '100::1', '2001:db8::1']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
  })

  test('what is not eight groups is no address', () => {
    for (const address of ['1::2::3', '1:2:3:4:5:6:7', '1:2:3:4:5:6:7:8:9', '12345::', 'g::1', '::1.2.3', ':', ':::']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
  })

  test('the ranges kept for the protocol and for examples, and not the ones beside them', () => {
    // The whole of 192.0.0.0/16 was refused, and most of it is somebody's.
    for (const address of ['192.0.0.8', '192.0.2.1']) expect(isPrivateAddress(address), address).toBe(true)
    for (const address of ['192.0.1.1', '192.0.78.13', '192.0.255.1']) expect(isPrivateAddress(address), address).toBe(false)
  })

  test('a real public address is allowed, or the feature does nothing', () => {
    for (const address of ['93.184.216.34', '8.8.8.8', '2606:2800:220:1::1', '2001:4860:4860::8888', '2a00:1450:400a:0:0:0:0:200e']) {
      expect(isPrivateAddress(address), address).toBe(false)
    }
  })

  test('anything unparseable is treated as private', () => {
    // Fail closed: an address this cannot classify is one it cannot vouch for.
    for (const address of ['', 'not-an-address', '999.999.999.999']) {
      expect(isPrivateAddress(address), address).toBe(true)
    }
  })
})

describe('isIpLiteral', () => {
  test('tells an address from a hostname, which the two checks need', () => {
    // isPrivateAddress fails closed on anything unparseable, which is right
    // for something DNS returned and wrong for a hostname — used on one it
    // would refuse every URL in the world.
    expect(isIpLiteral('127.0.0.1')).toBe(true)
    expect(isIpLiteral('[::1]')).toBe(true)
    expect(isIpLiteral('2606:2800:220:1::1')).toBe(true)
    expect(isIpLiteral('example.ch')).toBe(false)
    expect(isIpLiteral('localhost')).toBe(false)
  })
})
