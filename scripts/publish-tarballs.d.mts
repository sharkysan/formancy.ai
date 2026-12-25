import type { Publishable } from './pack.mjs'

export interface PackageOfRelease {
  readonly name: string
  readonly version: string
  readonly file: string
}
export function inOrder(all: readonly Publishable[]): PackageOfRelease[]
export function problems(packages: readonly PackageOfRelease[], files: readonly string[]): string[]
