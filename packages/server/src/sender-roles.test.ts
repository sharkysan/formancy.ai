import { describe, expect, test } from 'vitest'
import type { FastifyRequest } from 'fastify'
import { rolesOfSender, SenderRolesError } from './sender-roles.js'
import type { SenderRoles } from './sender-roles.js'

/**
 * The roles a deployment's `senderRoles` answers for whoever sent a request (0263), asked once and
 * kept, before a use case is handed them as `capabilities.roles`.
 *
 * The HTTP side — which routes ask, what the browser is handed and what the replay judges — is
 * `viewer-roles.test.ts`. These hold what is done with the answer, which no route can show: that it
 * is a copy, that it is frozen, and that an answer that is not a list is never read as no role.
 */
const anonymous = { actor: undefined, request: {} as FastifyRequest }

describe("a sender's roles", () => {
  test('are a frozen copy of what the deployment answered', async () => {
    // A deployment that keeps the list it answered and changes it afterwards — a cache refreshed,
    // a session's list appended to — would otherwise change whom the replay judges part-way through
    // the request, and hand the browser one list and the replay another.
    const list = ['reviewer']
    const roles = await rolesOfSender(() => list, anonymous)
    list.push('admin')

    expect(roles).toEqual(['reviewer'])
    expect(Object.isFrozen(roles)).toBe(true)
  })

  test('are awaited when the deployment answers later', async () => {
    // A directory is usually asked over the network. A promise handed on as the roles would be
    // refused by the engine on its first pass, a 500 for every sender, or worse taken for a list.
    const later: SenderRoles = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      return ['reviewer']
    }

    expect(await rolesOfSender(later, anonymous)).toEqual(['reviewer'])
  })

  test.each([
    ['nothing', undefined],
    ['null', null],
    ['a string', 'reviewer'],
    ['a list holding a number', [1]],
    ['a list with a gap', Object.assign(new Array<unknown>(2), { 1: 'reviewer' })],
    ['something shaped like a list', { length: 1, 0: 'reviewer' }],
  ])('are refused, never read as no role, when the deployment answers %s', async (_said, answer) => {
    // Read as no role, a deployment that lost its directory would judge every sender as somebody
    // holding none: a field `required` of a reviewer accepted empty from the reviewer, in silence.
    const answering = (() => answer) as unknown as SenderRoles

    await expect(rolesOfSender(answering, anonymous)).rejects.toThrow(SenderRolesError)
  })

  test('are refused when the deployment throws, keeping what it threw as the cause', async () => {
    // The log names a fault by its kind and code, never its message (0168): wrapped, the line says it
    // was the deployment's roles that failed, and the code of what it threw — ECONNREFUSED from a
    // directory — is still found along the cause.
    const failure = Object.assign(new Error('the directory at 10.0.0.3 refused'), { code: 'ECONNREFUSED' })
    const throwing: SenderRoles = () => {
      throw failure
    }

    const refused = await rolesOfSender(throwing, anonymous).catch((error: unknown) => error)
    expect(refused).toBeInstanceOf(SenderRolesError)
    expect((refused as Error).name).toBe('SenderRolesError')
    expect((refused as Error).cause).toBe(failure)
  })

  test("are refused when the deployment's promise rejects", async () => {
    // The asynchronous spelling of the same failure, which a `try` around a call that is not awaited
    // would let through as an unhandled rejection.
    const rejecting: SenderRoles = () => Promise.reject(new Error('timed out'))

    await expect(rolesOfSender(rejecting, anonymous)).rejects.toThrow(SenderRolesError)
  })
})
