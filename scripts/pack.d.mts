export interface Publishable {
  readonly name: string
  readonly dir: string
}
export const repo: string
export function publishable(): Publishable[]
export function closure(all: readonly Publishable[], start: string): Publishable[]
export function run(command: string, args: readonly string[], cwd: string): string
export function pack(packages: readonly Publishable[], work: string): Map<string, string>
