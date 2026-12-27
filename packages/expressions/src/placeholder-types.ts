/**
 * What the library says of the elements of a list or a map that is written empty, and what is to be said instead (#353).
 *
 * Nothing says what `[]` holds, so the library types it `list<T>`, and `{}` `map<K, V>`. In a comparison such a `T` fits every type: `e == 2` fits
 * `int == int` and `decimal == int`, the guard of `cel.ts` that refuses a decimal beside a number, and the library refuses the whole expression
 * for not knowing which of the two is meant. `dyn` is its word for a type that is not known, and with that it waits for the value.
 *
 * Apart from `metering.ts`, which knows the shape of the library's nodes, because this changes with how the library types what is empty.
 */

/** What this needs of a type the library's checker gives a node. */
interface CheckedType {
  readonly hasPlaceholderType: boolean
}

/** And of the checker: `formatType` writes a type with `dyn` for each placeholder, and `getType` reads one that is written. */
interface Checker {
  formatType(type: CheckedType): string
  getType(written: string): CheckedType
}

type Check = (checker: Checker, node: unknown, context: unknown) => CheckedType

/** `check`, an operator's own of the library, with `dyn` for each placeholder in the type it gives. */
export function withoutPlaceholders(check: unknown): Check {
  return (checker, node, context) => {
    const type = (check as Check)(checker, node, context)
    return type.hasPlaceholderType ? checker.getType(checker.formatType(type)) : type
  }
}
