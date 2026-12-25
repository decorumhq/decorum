/**
 * Reads JSON strictly: a field that's missing, unknown, or has the wrong type is an error that says where it is. The generated
 * `core/wire.ts` uses this for the types of the core. The rules are in `conformance/README.steps.md`.
 */

/** A value from `JSON.parse`, and where it was. */
export class Place {
  readonly value: unknown;
  readonly path: string;

  constructor(value: unknown, path: string) {
    this.value = value;
    this.path = path;
  }

  fail(why: string): never {
    throw new Error(`${this.path}: ${why}`);
  }

  private object(): { readonly [name: string]: unknown } {
    const { value } = this;
    if (typeof value !== "object" || value === null || Array.isArray(value)) this.fail("expected an object");
    return value as { readonly [name: string]: unknown };
  }

  /** Allows only these fields. */
  only(...names: readonly string[]): void {
    for (const name of Object.keys(this.object())) {
      if (!names.includes(name)) this.fail(`there is no field "${name}"`);
    }
  }

  /** A field that has to be there. */
  field<T>(name: string, read: (at: Place) => T): T {
    if (!Object.hasOwn(this.object(), name)) this.fail(`the field "${name}" is missing`);
    return this.maybe(name, read) as T;
  }

  /** A field that has a default. */
  maybe<T>(name: string, read: (at: Place) => T): T | undefined {
    const object = this.object();
    return Object.hasOwn(object, name) ? read(new Place(object[name], `${this.path}.${name}`)) : undefined;
  }

  /** An item of a list. */
  item<T>(index: number, read: (at: Place) => T): T {
    return read(new Place((this.value as readonly unknown[])[index], `${this.path}[${index}]`));
  }

  items<T>(read: (at: Place) => T): readonly T[] {
    if (!Array.isArray(this.value)) this.fail("expected a list");
    return this.value.map((_, i) => this.item(i, read));
  }

  oneOf<const T extends string>(...names: readonly T[]): T {
    const found = names.find((name) => name === this.value);
    return found ?? this.fail(`expected ${names.map((name) => `"${name}"`).join(" or ")}`);
  }
}

const most = Number.MAX_SAFE_INTEGER;

const whole = (at: Place, least: number): number => {
  const { value } = at;
  if (typeof value !== "number" || !Number.isInteger(value) || value < least || value > most) {
    at.fail(`expected a whole number from ${least} to ${most}`);
  }
  return value + 0; // -0 becomes 0.
};

export const nat = (at: Place): number => whole(at, 0);
export const int = (at: Place): number => whole(at, -most);
export const flag = (at: Place): boolean => (typeof at.value === "boolean" ? at.value : at.fail("expected true or false"));
/** Halves of surrogate pairs become U+FFFD. */
export const text = (at: Place): string => (typeof at.value === "string" ? at.value.toWellFormed() : at.fail("expected a text"));

export const list = <T>(read: (at: Place) => T) => (at: Place): readonly T[] => at.items(read);
export const option = <T>(read: (at: Place) => T) => (at: Place): T | null => (at.value === null ? null : read(at));
export const pair = <A, B>(first: (at: Place) => A, second: (at: Place) => B) => (at: Place): readonly [A, B] => {
  if (!Array.isArray(at.value) || at.value.length !== 2) at.fail("expected a list with two items");
  return [at.item(0, first), at.item(1, second)];
};
