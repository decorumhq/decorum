/*
 * The JSON schema for an agent as plain data. `fromConfig` checks the data with it. It's also published for editors,
 * which use it to complete and explain the fields.
 */

/** The part of JSON Schema that is used here. */
export interface Schema {
  readonly $schema?: string;
  readonly $id?: string;
  readonly $defs?: Readonly<Record<string, Schema>>;
  readonly $ref?: string;
  readonly title?: string;
  readonly description?: string;
  readonly type?: "object" | "array" | "string" | "number" | "integer" | "boolean";
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly pattern?: string;
  readonly items?: Schema;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly required?: readonly string[];
  readonly minProperties?: number;
  readonly maxProperties?: number;
  readonly propertyNames?: Schema;
  readonly additionalProperties?: boolean | Schema;
  readonly anyOf?: readonly Schema[];
}

/** A line that the engine says: one text, or one for each language of the agent. */
const said = (description: string, what: Schema = { type: "string" }): Schema =>
  ({ anyOf: [what, { type: "object", additionalProperties: what, description: "One text for each language." }], description });
const filled = (description: string): Schema => ({ type: "string", minLength: 1, description });
const flag = (description: string): Schema => ({ type: "boolean", description });
const milliseconds = (description: string): Schema => ({ type: "integer", minimum: 0, description: `${description} In milliseconds.` });
const names = (description: string): Schema => ({ type: "array", items: { type: "string", minLength: 1 }, description });
const object = (required: readonly string[], properties: Schema["properties"] & {}, description?: string): Schema =>
  ({ type: "object", required, properties, additionalProperties: false, ...(description !== undefined && { description }) });

const needs: Schema = {
  type: "array", items: { $ref: "#/$defs/need" },
  description: "What has to be known first. If you only give a name, the fact has to be known and can't be false.",
};
const lasts = milliseconds("How long the value is valid. After that, the user has to say it again.");
const secret = flag("The model is told that the value is known, but not what it is.");
const as: Schema = { $ref: "#/$defs/kind" };
const work = {
  needs,
  wait: said("Said if it takes a while. For an act that the user is waiting for, it's said as soon as the act starts."),
  limit: milliseconds("The timeout."),
  tries: { type: "integer", minimum: 1, description: "After this many failed attempts, it isn't tried again in this conversation." },
  secret,
} as const satisfies Schema["properties"];

const optional: Schema = {
  anyOf: [{ const: true }, { type: "string" }, { type: "object", additionalProperties: { type: "string" }, description: "One text for each language." }],
  description: "The user can leave it out, and then your tool gets null. If you write a text instead of true, your lines can use the fact, too.",
};

/** The fields of a fact, by the name of the function that makes it. */
const facts: Readonly<Record<string, Schema>> = {
  ask: object(["ask"], {
    ask: filled("What the user tells the agent, in a few words."), as, needs, lasts, secret, optional,
    unasked: flag("The agent never asks for it, but notes it if the user mentions it."),
    slow: flag("The user needs a moment to answer, for example to look up a code in their email. The agent then waits four times as long before it checks in."),
  }, "The user says it."),
  infer: object(["infer"], { infer: filled("What the model works out, in a few words."), as, needs, lasts, secret, optional }, "The model works it out."),
  pick: object(["pick", "from"], {
    pick: filled("What the user picks, in a few words."), from: filled("The lookup or given fact that has the list."), needs, lasts, secret,
  }, "The user picks an item from a list."),
  lookup: object(["lookup"], {
    lookup: filled("What it looks up, in a few words."), ...work, refresh: milliseconds("How long the result is valid before it's looked up again."),
    suppose: flag("Whether it can also be looked up for a what-if question, with other values than the ones the user wants. Defaults to true."),
  }, "Your tool with the same name looks it up."),
  act: object(["act", "confirm"], {
    act: filled("What it does, in a few words."),
    ...work,
    confirm: {
      anyOf: [{ type: "string", minLength: 1 }, { type: "object", additionalProperties: { type: "string", minLength: 1 }, description: "One text for each language." }, { const: false }],
      description: "The question the user has to say yes to first, with the values in it, like: Move {visit} to {time}? Use false to do it without asking.",
    },
    button: flag("Only accept a button or a key press as a yes."),
    done: said("Said when it's done. The text can use the result."),
    unsure: said("Said if your tool failed or timed out, so it's unknown whether it was done."),
    changes: names("The facts that are out of date once this is done."),
    again: flag("Your tool can safely be called again with the same key, because it won't do it twice."),
    away: flag("The user leaves the conversation for this, as in a call transfer, and comes back if the answer is no."),
  }, "Your tool with the same name does it once, when everything it needs is there."),
  say: object(["say"], { say: said("The exact text that the user has to hear in full.", { type: "string", minLength: 1 }), needs, lasts }, "The engine says this text word for word."),
  watch: object(["watch"], { watch: filled("What to look for in every message, in one sentence.") },
    "A small model checks every message for it before the agent replies. It's false until it's found."),
  know: object(["know", "text"], { know: filled("What the text is about, in a few words."), text: filled("The text itself."), needs }, "Reference text. The model only sees it once its needs are met."),
  given: object(["given"], {
    given: filled("What your app provides, in a few words."), lasts, secret,
    chosen: flag("The user chooses it in your app, so something done for one value doesn't count as done for another."),
  }, "Your app provides it."),
};

/** The two ways to need one fact. An `either` can only contain these, and not another `either`. */
const factNeeds: readonly Schema[] = [
  filled("The name of a fact."),
  object(["fact"], {
    fact: filled("The name of the fact."),
    answered: { const: true, description: "Any answer is fine, even false." },
    is: { description: "The fact has this value." },
    isNot: { description: "The fact has any other value." },
    atMost: { type: "number", description: "The fact is a number no greater than this. It can have up to four decimals." },
    atLeast: { type: "number", description: "The fact is a number no less than this. It can have up to four decimals." },
  }, "A fact and the condition it has to meet."),
];

/** The JSON schema for an agent as plain data. It's published at `https://decorumhq.com/schema/agent.json`. */
export const agentSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://decorumhq.com/schema/agent.json",
  title: "Decorum agent",
  ...object(["role", "facts"], {
    $schema: { type: "string", description: "The URL of this schema, so that your editor can check the file." },
    role: filled("Who the agent is, written to the agent: You are Robin, the AI receptionist at Elm Dental."),
    languages: { type: "array", minItems: 1, items: filled("A language tag, like en or es-MX."), description: "The languages the agent speaks, starting with the one it begins in. You can then write the engine's lines in each of them." },
    opening: said("The first thing the agent says. Mention here that it's an AI."),
    facts: {
      type: "object", additionalProperties: { $ref: "#/$defs/fact" },
      description: "Everything the agent can know or do, by name. Lookups and acts call the tool with the same name.",
    },
    can: names("What the user can ask for."),
    always: names("Facts that are noted, looked up or said as soon as possible, without the user asking for them."),
    knows: {
      type: "object", description: "Reference text, by name.",
      additionalProperties: { anyOf: [filled("A text that the model always sees."), { $ref: "#/$defs/know" }] },
    },
    guidance: { type: "array", items: filled("One instruction."), description: "Advice for the model, which follows it most of the time. Put anything that must always be true in needs." },
    human: flag("Whether the conversation can be handed over to a person."),
    pace: object([], {
      first: milliseconds("The longest silence before the first word of a reply."),
      again: milliseconds("The longest silence after that, while work is still running."),
      limit: { type: "integer", minimum: 1, description: "The timeout for your tools and the model. In milliseconds." },
      quiet: milliseconds("How long the user can be quiet before the agent checks in. 0 means it never does."),
      nudges: { type: "integer", minimum: 0, maximum: 10, description: "How often the agent checks in before it says goodbye." },
      watch: milliseconds("How long a reply waits for the check of watch facts."),
    }, "How long silences can be. The defaults are different for chat and voice."),
    fillers: said("Said to fill a silence while the model hasn't started its reply.", { type: "array", items: filled("One filler.") }),
    fallback: said("Said if the model can't be reached."),
    bare: flag("Leave out the built-in advice on how to have a conversation."),
  }, "An agent as plain data."),
  $defs: {
    fact: { anyOf: Object.values(facts) },
    know: facts["know"]!,
    need: {
      anyOf: [
        ...factNeeds,
        object(["either", "as"], {
          either: { type: "array", minItems: 1, items: { type: "array", minItems: 1, items: { anyOf: factNeeds } }, description: "One of these is enough. Everything inside it has to be met." },
          as: filled("The name for it in your lines and in the values your tool gets."),
        }, "Several ways to meet a need."),
      ],
    },
    kind: {
      anyOf: [
        { enum: ["text", "number", "yesNo", "date", "time", "phone", "email"] },
        object(["digits"], { digits: { type: "integer", minimum: 1, maximum: 100, description: "How many digits." } }, "A code with this many digits."),
        object(["date"], { date: filled("A locale, like de-DE.") }),
        object(["time"], { time: filled("A locale, like de-DE.") }),
        object(["phone"], { phone: { type: "string", pattern: "^\\+[1-9]\\d{0,2}$", description: "The country code for numbers without one, like +1." } }),
        object(["yesNo"], { yesNo: { type: "array", items: said("The text for it in your lines.", { type: "string", minLength: 1 }), minItems: 2, maxItems: 2 } }),
        object(["oneOf"], { oneOf: { type: "array", items: filled("One of the values."), minItems: 1 } }),
      ],
      description: "The type of the value.",
    },
  },
} as const satisfies Schema;

/** Everything in `value` that the schema doesn't allow. Each message says where it is, like `facts.book.needs[0]`. */
export function faults(schema: Schema, value: unknown, at = "", root: Schema = schema): string[] {
  const here = at === "" ? "the agent" : at;
  if (schema.$ref !== undefined) {
    return faults(root.$defs![schema.$ref.slice("#/$defs/".length)]!, value, at, root);
  }
  if (schema.anyOf !== undefined) return closest(schema.anyOf, value, at, root);
  if ("const" in schema && value !== schema.const) return [`${here} must be ${JSON.stringify(schema.const)}`];
  if (schema.enum !== undefined && !schema.enum.includes(value)) return [`${here} must be one of ${schema.enum.join(", ")}`];
  const { type } = schema;
  if (type === undefined) return value === undefined ? [`${here} is missing`] : [];
  if (!isA(type, value)) return [`${here} must be ${article(type)}`];
  if (typeof value === "string") {
    if (value.trim().length < (schema.minLength ?? 0)) return [`${here} is empty`];
    if (value.length > (schema.maxLength ?? Infinity)) return [`${here} has more than ${schema.maxLength} characters`];
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(value)) {
      return [`${here} has the wrong format${schema.description === undefined ? "" : `. ${schema.description}`}`];
    }
  }
  if (typeof value === "number") {
    if (value < (schema.minimum ?? -Infinity)) return [`${here} must be ${schema.minimum} or more`];
    if (value > (schema.maximum ?? Infinity)) return [`${here} must be ${schema.maximum} or less`];
  }
  if (Array.isArray(value)) {
    if (value.length < (schema.minItems ?? 0)) return [`${here} needs at least ${counted(schema.minItems!)}`];
    if (value.length > (schema.maxItems ?? Infinity)) return [`${here} can have at most ${counted(schema.maxItems!)}`];
    return schema.items === undefined ? [] : value.flatMap((item, i) => faults(schema.items!, item, `${at}[${i}]`, root));
  }
  return type === "object" ? inObject(schema, value as Record<string, unknown>, at, root) : [];
}

function inObject(schema: Schema, value: Record<string, unknown>, at: string, root: Schema): string[] {
  const here = at === "" ? "the agent" : at;
  const { properties = {}, required = [], minProperties = 0, maxProperties = Infinity, propertyNames, additionalProperties: rest = true } = schema;
  return [
    ...(Object.keys(value).length < minProperties ? [`${here} needs at least ${counted(minProperties)}`] : []),
    ...(Object.keys(value).length > maxProperties ? [`${here} can have at most ${counted(maxProperties)}`] : []),
    ...(propertyNames === undefined ? [] : Object.keys(value).flatMap((name) => faults(propertyNames, name, `${here}: the name ${JSON.stringify(name)}`, root))),
    ...required.filter((name) => value[name] === undefined).map((name) => `${here} is missing "${name}"`),
    ...Object.entries(value).flatMap(([name, x]) => {
      const inside = at === "" ? name : `${at}.${name}`;
      const known = Object.hasOwn(properties, name) ? properties[name] : undefined;
      if (known !== undefined) return faults(known, x, inside, root);
      if (rest === false) return [`${here} has an unknown field, "${name}"`];
      return rest === true ? [] : faults(rest, x, inside, root);
    }),
  ];
}

/** Checks `value` against several shapes. If none of them fits, this returns the problems with the one that was most
 * likely meant. Objects are told apart by the first field that a shape requires. */
function closest(shapes: readonly Schema[], value: unknown, at: string, root: Schema): string[] {
  const all = shapes.map((shape) => (shape.$ref === undefined ? shape : root.$defs![shape.$ref.slice("#/$defs/".length)]!));
  // Each shape is only checked once. Otherwise the time would double with every level of a nested value.
  const found = new Map<Schema, string[]>();
  for (const shape of all) {
    const problems = faults(shape, value, at, root);
    if (problems.length === 0) return [];
    found.set(shape, problems);
  }
  const here = at === "" ? "the agent" : at;
  if (!isA("object", value)) {
    const same = all.find((shape) => shape.type !== undefined && shape.type !== "object" && isA(shape.type, value));
    return same ? found.get(same)! : [`${here} has the wrong format`];
  }
  const objects = all.filter((shape) => shape.type === "object");
  const meant = objects.length === 1 ? objects[0]
    : objects.find((shape) => shape.required !== undefined && Object.hasOwn(value as object, shape.required[0]!));
  if (meant !== undefined) return found.get(meant)!;
  return [`${here} needs one of ${all.flatMap((shape) => shape.required?.slice(0, 1) ?? []).map((name) => `"${name}"`).join(", ")}`];
}

const isA = (type: Schema["type"] & {}, value: unknown): boolean => {
  if (type === "array") return Array.isArray(value);
  if (type === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  if (type === "integer") return Number.isSafeInteger(value);
  return typeof value === type && (type !== "number" || Number.isFinite(value));
};

const counted = (n: number): string => (n === 1 ? "1 entry" : `${n} entries`);

const article = (type: string): string =>
  type === "array" ? "an array" : type === "integer" ? "a whole number" : type === "boolean" ? "true or false" : type === "string" ? "a string" : /^[aeio]/.test(type) ? `an ${type}` : `a ${type}`;
