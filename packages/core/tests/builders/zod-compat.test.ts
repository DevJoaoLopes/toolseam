import { Ajv } from "ajv";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z as z4 } from "zod";
import { z as z3copy } from "zod/v3";
import { z as z3 } from "zod3";
import { z as old4 } from "zod3/v4";
import { z as z45 } from "zod45";
import { defineToolContract } from "../../src/builders/index.js";

describe("Zod compatibility", () => {
  it("converts schemas from Zod 3.25's converter-less v4 snapshot", () => {
    const schema = old4.object({ value: old4.string() });
    const result = defineToolContract({ name: "old4", parameters: schema });
    expect(result.tool.parameters).toBe(schema);
    expect(result.requirement.expectedParameters).toMatchObject({
      type: "object",
      properties: { value: { type: "string" } },
      required: ["value"],
    });
  });

  it("converts old-v4 nested optional and default input separately from strict and strip output", () => {
    const parameters = old4.object({
      name: old4.string(),
      count: old4.number().default(1),
      note: old4.string().optional(),
      nested: old4.strictObject({ flag: old4.boolean() }),
    });
    const returns = old4.object({
      name: old4.string(),
      note: old4.string().optional(),
      nested: old4.strictObject({ flag: old4.boolean() }),
    });
    const contract = defineToolContract({ name: "old", parameters, returns });
    expect(contract.tool.parameters).toBe(parameters);
    expectTypeOf(contract.tool.parameters).toEqualTypeOf<typeof parameters>();
    expect(contract.requirement.expectedParameters).toMatchObject({
      required: ["name", "nested"],
      properties: { nested: { additionalProperties: false, required: ["flag"] } },
    });
    expect(contract.requirement.expectedParameters).not.toHaveProperty("additionalProperties");
    expect(contract.requirement.expectedReturns?.schema).toMatchObject({
      required: ["name", "nested"],
      additionalProperties: false,
      properties: { nested: { additionalProperties: false } },
    });
    const input = contract.requirement.expectedParameters;
    const output = contract.requirement.expectedReturns?.schema;
    if (!input || !output) throw new Error("missing schemas");
    const ajv = new Ajv();
    const validInput = ajv.compile(input);
    const validOutput = ajv.compile(output);
    const data = { name: "x", nested: { flag: true }, extra: true };
    expect(validInput(data)).toBe(true);
    expect(parameters.parse(data)).toEqual({ name: "x", count: 1, nested: { flag: true } });
    expect(validOutput(returns.parse(data))).toBe(true);
    expect(validOutput(data)).toBe(false);
    const invalid = { name: "x", nested: { flag: true, extra: true } };
    expect(parameters.safeParse(invalid).success).toBe(false);
    expect(validInput(invalid)).toBe(false);
  });

  it("rejects old-v4 output defaults without running their callback", () => {
    let calls = 0;
    const returns = old4.object({
      value: old4.string().default(() => {
        calls++;
        return "x";
      }),
    });
    expect(() =>
      defineToolContract({ name: "old-default", parameters: old4.object({}), returns }),
    ).toThrow(/returns.*default/i);
    expect(calls).toBe(0);
  });

  it("rejects output defaults even when wrapped in optional, without trusting their result type", () => {
    const value = old4
      .string()
      .default(() => 123 as unknown as string)
      .optional();
    expect(old4.object({ value }).parse({})).toEqual({ value: 123 });
    expect(() =>
      defineToolContract({
        name: "old-unsafe-default",
        parameters: old4.object({}),
        returns: old4.object({ value }),
      }),
    ).toThrow(/returns.*default/i);
  });

  it("does not execute old-v4 input default callbacks during conversion", () => {
    let calls = 0;
    const parameters = old4.object({
      value: old4.string().default(() => {
        calls++;
        return "x";
      }),
    });
    const contract = defineToolContract({ name: "old-input-default", parameters });
    expect(calls).toBe(0);
    expect(contract.requirement.expectedParameters?.required).toBeUndefined();
  });

  it("rejects unknown old-v4 node kinds and object catchalls", () => {
    const unknown = old4.string();
    Object.assign(unknown._zod.def, { type: "future-node" });
    expect(() =>
      defineToolContract({ name: "old-future", parameters: old4.object({ value: unknown }) }),
    ).toThrow(/unsupported/i);
    expect(() =>
      defineToolContract({
        name: "old-catchall",
        parameters: old4.object({ nested: old4.looseObject({}) }),
      }),
    ).toThrow(/catchall/i);
  });

  it("does not leak old-v4 shape getter errors", () => {
    const parameters = old4.object({});
    Object.defineProperty(parameters._zod.def, "shape", {
      enumerable: true,
      get() {
        throw new Error("PRIVATE_SHAPE");
      },
    });
    try {
      defineToolContract({ name: "shape", parameters });
      throw new Error("expected failure");
    } catch (error) {
      expect(String(error)).not.toContain("PRIVATE_SHAPE");
      expect(String(error)).toMatch(/shape/);
    }
  });

  it("rejects unsupported old-v4 nodes, refinements and unknown definitions in both directions", () => {
    const unknown = old4.string();
    Object.assign(unknown._zod.def, { futureValidation: true });
    for (const node of [
      old4.string().refine(() => true),
      old4.string().transform((value) => value.length),
      old4.string().min(2),
      old4.lazy(() => old4.string()),
      unknown,
    ]) {
      const schema = old4.object({ value: node });
      expect(() => defineToolContract({ name: "old-unsupported", parameters: schema })).toThrow(
        /unsupported/i,
      );
      expect(() =>
        defineToolContract({
          name: "old-unsupported",
          parameters: old4.object({}),
          returns: schema,
        }),
      ).toThrow(/returns.*unsupported/i);
    }
  });

  it("accepts old and current Zod 4 schemas from separate installations in one contract", () => {
    const parameters = old4.object({ value: old4.string() });
    const returns = z4.object({ result: z4.boolean() });
    const contract = defineToolContract({ name: "versions", parameters, returns });
    expect(contract.tool.parameters).toBe(parameters);
    expect(contract.requirement.expectedReturns?.schema).toMatchObject({ required: ["result"] });
  });
  it("preserves a Zod 3 schema and represents input and output defaults independently", () => {
    const schema = z3.object({
      required: z3.string(),
      optional: z3.boolean().optional(),
      defaulted: z3.number().default(1),
      nested: z3.object({ value: z3.string() }),
    });
    const result = defineToolContract({ name: "example", parameters: schema, returns: schema });
    expect(result.tool.parameters).toBe(schema);
    expectTypeOf(result.tool.parameters).toEqualTypeOf<typeof schema>();
    expect(result.requirement.expectedParameters).toMatchObject({
      type: "object",
      required: ["required", "nested"],
      properties: { nested: { type: "object" } },
    });
    expect(result.requirement.expectedParameters).not.toHaveProperty("additionalProperties");
    expect(result.requirement.expectedReturns?.schema).toMatchObject({
      type: "object",
      required: ["required", "defaulted", "nested"],
      additionalProperties: false,
      properties: { nested: { type: "object", additionalProperties: false } },
    });
  });

  it("rejects a detectable Zod 4 refinement rather than silently dropping it", () => {
    const schema = z4.object({ value: z4.string().refine((value) => value.startsWith("x")) });
    expect(() => defineToolContract({ name: "example", parameters: schema })).toThrow(
      /refin|custom/i,
    );
    const superChecked = z4.object({
      value: z4.string().superRefine((value, ctx) => {
        if (value !== "yes") ctx.addIssue({ code: "custom", message: "invalid" });
      }),
    });
    expect(() => defineToolContract({ name: "example", parameters: superChecked })).toThrow(
      /refin|custom/i,
    );
  });

  it("rejects nested function-form Zod 4 checks for input and output", () => {
    const checked = z4.string().check((ctx) => {
      if (ctx.value !== "yes") ctx.issues.push({ code: "custom", input: ctx.value });
    });
    expect(checked.safeParse("no").success).toBe(false);
    const nested = z4.object({ nested: z4.object({ value: checked }) });
    expect(() => defineToolContract({ name: "checks", parameters: nested })).toThrow(
      /custom|refin/i,
    );
    expect(() =>
      defineToolContract({ name: "checks", parameters: z4.object({}), returns: nested }),
    ).toThrow(/returns.*(?:custom|refin)/i);
  });

  it("rejects function-form checks from a second Zod 4 installation", () => {
    const checked = z45.string().check((ctx) => {
      if (ctx.value !== "yes") ctx.issues.push({ code: "custom", input: ctx.value });
    });
    expect(checked.safeParse("no").success).toBe(false);
    expect(() =>
      defineToolContract({ name: "old-check", parameters: z45.object({ value: checked }) }),
    ).toThrow(/custom|refin/i);
  });

  it("inspects every property even when a Zod 4 object has a _zod field", () => {
    const schema = z4.object({
      _zod: z4.string(),
      value: z4.string().refine(() => true),
    });
    expect(() => defineToolContract({ name: "special", parameters: schema })).toThrow(/refin/i);
  });

  it("rejects Zod 4 coercion and regular expressions whose flags JSON Schema drops", () => {
    expect(() =>
      defineToolContract({
        name: "coercion",
        parameters: z4.object({ value: z4.coerce.number() }),
      }),
    ).toThrow(/coerc/i);
    expect(() =>
      defineToolContract({
        name: "regex",
        parameters: z4.object({ value: z4.string().regex(/abc/i) }),
      }),
    ).toThrow(/regex|flag/i);
  });

  it.each(["input", "output"] as const)(
    "rejects Zod 4 positioned includes with newline pattern loss for %s",
    (io) => {
      const value = z4.string().includes("x", { position: 2 });
      expect(value.safeParse("a\nx").success).toBe(true);
      expect(value.safeParse("abx").success).toBe(true);
      expect(value.safeParse("ax").success).toBe(false);
      const schema = z4.object({ value });
      const call = () =>
        io === "input"
          ? defineToolContract({ name: "includes", parameters: schema })
          : defineToolContract({ name: "includes", parameters: z4.object({}), returns: schema });
      expect(call).toThrow(/includes|position/i);
    },
  );

  it("does not expose errors while identifying a Zod 3 schema", () => {
    const schema = z3.object({});
    Object.defineProperty(schema, "_def", {
      get() {
        throw new Error("SECRET_DEFINITION");
      },
    });
    try {
      defineToolContract({ name: "safe-identification", parameters: schema });
      throw new Error("expected failure");
    } catch (error) {
      expect(String(error)).not.toContain("SECRET_DEFINITION");
      expect(String(error)).toMatch(/safe-identification/);
    }
  });

  it("rejects explicit zero and empty-needle positions while preserving unpositioned patterns", () => {
    expect(z4.string().includes("", { position: 3 }).safeParse("a").success).toBe(true);
    for (const value of [
      z4.string().includes("x", { position: 0 }),
      z4.string().includes("", { position: 3 }),
    ]) {
      expect(() =>
        defineToolContract({ name: "position", parameters: z4.object({ value }) }),
      ).toThrow(/includes|position/i);
    }
    for (const value of [
      z4.string().includes("x"),
      z4.string().startsWith("x"),
      z4.string().endsWith("x"),
      z4.string().regex(/x/),
    ]) {
      const schema = z4.object({ value });
      expect(() =>
        defineToolContract({ name: "safe-pattern", parameters: schema, returns: schema }),
      ).not.toThrow();
    }
  });

  it("rejects positioned includes in the other tested Zod 4 installation", () => {
    const schema = z45.object({ value: z45.string().includes("x", { position: 2 }) });
    expect(schema.safeParse({ value: "a\nx" }).success).toBe(true);
    expect(() => defineToolContract({ name: "other-version", parameters: schema })).toThrow(
      /position/i,
    );
    expect(() =>
      defineToolContract({ name: "other-version", parameters: z45.object({}), returns: schema }),
    ).toThrow(/position/i);
  });

  it.each([
    ["includes", z4.string().includes("x"), ["a\nx", "x\n"], ["a\nb"]],
    ["startsWith", z4.string().startsWith("x"), ["x\na", "x"], ["a\nx"]],
    ["endsWith", z4.string().endsWith("x"), ["a\nx", "x"], ["x\na"]],
    ["regex", z4.string().regex(/x/), ["a\nx", "x\n"], ["a\nb"]],
  ] as const)(
    "preserves unpositioned %s pattern behavior on newline samples",
    (_label, value, valid, invalid) => {
      const schema = z4.object({ value });
      const contract = defineToolContract({ name: "pattern", parameters: schema, returns: schema });
      for (const schemaJson of [
        contract.requirement.expectedParameters,
        contract.requirement.expectedReturns?.schema,
      ]) {
        if (!schemaJson || !("properties" in schemaJson)) throw new Error("missing schema");
        const properties = schemaJson.properties as Record<string, { pattern: string }>;
        const pattern = new RegExp(properties.value.pattern);
        for (const input of valid) {
          expect(value.safeParse(input).success).toBe(true);
          expect(pattern.test(input)).toBe(true);
        }
        for (const input of invalid) {
          expect(value.safeParse(input).success).toBe(false);
          expect(pattern.test(input)).toBe(false);
        }
      }
    },
  );

  it("rejects nested Zod 4 transformations in parameters and returns", () => {
    const transform = z4.string().transform((value) => value.length);
    expect(() =>
      defineToolContract({
        name: "parameter-transform",
        parameters: z4.object({ value: transform }),
      }),
    ).toThrow(/transform/i);
    expect(() =>
      defineToolContract({
        name: "return-transform",
        parameters: z4.object({}),
        returns: z4.object({ value: transform }),
      }),
    ).toThrow(/returns.*transform/i);
  });

  it("rejects nested pipes whose downstream validation would be omitted in either direction", () => {
    const pipe = z4.string().pipe(z4.string().min(2));
    expect(pipe.safeParse("x").success).toBe(false);
    const nested = z4.object({ nested: z4.object({ value: pipe }) });
    expect(() => defineToolContract({ name: "pipe", parameters: nested })).toThrow(/pipe/i);
    expect(() =>
      defineToolContract({ name: "pipe", parameters: z4.object({}), returns: nested }),
    ).toThrow(/returns.*pipe/i);
    const upstream = z4.object({ value: z4.string().min(2).pipe(z4.string()) });
    expect(() =>
      defineToolContract({ name: "pipe", parameters: z4.object({}), returns: upstream }),
    ).toThrow(/returns.*pipe/i);
  });

  it.each([
    [
      "4.6",
      z4.object({
        nested: z4.object({
          text: z4.string().pipe(z4.string()),
          count: z4.number().pipe(z4.number()),
          flag: z4.boolean().pipe(z4.boolean()),
          empty: z4.null().pipe(z4.null()),
        }),
      }),
    ],
    [
      "4.5",
      z45.object({
        nested: z45.object({
          text: z45.string().pipe(z45.string()),
          count: z45.number().pipe(z45.number()),
          flag: z45.boolean().pipe(z45.boolean()),
          empty: z45.null().pipe(z45.null()),
        }),
      }),
    ],
  ] as const)(
    "preserves plain primitive identity pipes for input and output on Zod %s",
    (_version, schema) => {
      const contract = defineToolContract({
        name: "identity-pipe",
        parameters: schema,
        returns: schema,
      });
      expect(contract.tool.parameters).toBe(schema);
      const input = contract.requirement.expectedParameters;
      const output = contract.requirement.expectedReturns?.schema;
      if (!input || !output) throw new Error("missing schemas");
      const ajv = new Ajv();
      const validatesInput = ajv.compile(input);
      const validatesOutput = ajv.compile(output);
      const valid = { nested: { text: "yes", count: 4, flag: true, empty: null } };
      const invalid = { nested: { text: 4, count: 4, flag: true, empty: null } };
      expect(schema.safeParse(valid).success).toBe(true);
      expect(schema.safeParse(invalid).success).toBe(false);
      expect(validatesInput(valid)).toBe(true);
      expect(validatesOutput(valid)).toBe(true);
      expect(validatesInput(invalid)).toBe(false);
      expect(validatesOutput(invalid)).toBe(false);
      expect(input).toEqual(schema["~standard"].jsonSchema.input({ target: "draft-07" }));
      expect(output).toEqual(schema["~standard"].jsonSchema.output({ target: "draft-07" }));
    },
  );

  it("rejects mismatched stages and pipe-level validation", () => {
    const mismatched = z4.object({ value: z4.any().pipe(z4.string()) });
    const checked = z4.object({
      value: z4.string().pipe(z4.string()).check(z4.minLength(2)),
    });
    for (const schema of [mismatched, checked]) {
      expect(() => defineToolContract({ name: "uncertain", parameters: schema })).toThrow(/pipe/i);
      expect(() =>
        defineToolContract({ name: "uncertain", parameters: z4.object({}), returns: schema }),
      ).toThrow(/pipe/i);
    }
  });

  it("rejects a pipe when a primitive stage has an unrecognized definition field", () => {
    const stage = z4.string();
    Object.assign(stage._zod.def, { futureValidation: true });
    const schema = z4.object({ value: stage.pipe(z4.string()) });
    expect(() => defineToolContract({ name: "future-pipe", parameters: schema })).toThrow(/pipe/i);
    expect(() =>
      defineToolContract({ name: "future-pipe", parameters: z4.object({}), returns: schema }),
    ).toThrow(/pipe/i);
  });

  it("preserves native input and output conversion for non-pipe built-in checks", () => {
    const schema = z4.object({ value: z4.string().min(2) });
    const contract = defineToolContract({ name: "no-pipe", parameters: schema, returns: schema });
    expect(contract.requirement.expectedParameters?.properties).toMatchObject({
      value: { type: "string", minLength: 2 },
    });
    expect(contract.requirement.expectedReturns?.schema).toMatchObject({
      properties: { value: { type: "string", minLength: 2 } },
    });
  });

  it("converts arrays, nullable values and literals in nested Zod 3 schemas", () => {
    const parameters = z3.object({
      tags: z3.array(z3.string()),
      mode: z3.literal("ready"),
      count: z3.number().nullable(),
    });
    const result = defineToolContract({ name: "nested", parameters });
    expect(result.requirement.expectedParameters?.properties).toMatchObject({
      tags: { type: "array", items: { type: "string" } },
      mode: { const: "ready" },
      count: { anyOf: [{ type: "number" }, { type: "null" }] },
    });
  });

  it("preserves nested strict and passthrough unknown-key policies", () => {
    const schema = z3.object({
      strict: z3.object({ value: z3.string() }).strict(),
    });
    const result = defineToolContract({ name: "objects", parameters: schema, returns: schema });
    for (const converted of [
      result.requirement.expectedParameters,
      result.requirement.expectedReturns?.schema,
    ]) {
      expect(converted).toMatchObject({
        properties: { strict: { additionalProperties: false } },
      });
    }
    const pass = defineToolContract({
      name: "passthrough",
      parameters: z3.object({ value: z3.string() }).passthrough(),
    });
    expect(pass.requirement.expectedParameters).not.toHaveProperty("additionalProperties");
  });

  it("rejects unsupported Zod 3 effects and includes only safe tool context", () => {
    const schema = z3.object({ value: z3.string().refine(() => true, "secret validation detail") });
    expect(() => defineToolContract({ name: "example", parameters: schema })).toThrow(
      /parameters.*example.*unsupported/i,
    );
    try {
      defineToolContract({ name: "example", parameters: schema });
    } catch (error) {
      expect(String(error)).not.toContain("secret validation detail");
    }
  });

  it("handles separate Zod 4 installations through the same builder", () => {
    const parameters = z45.object({ item: z45.string().optional() });
    const returns = z4.object({ item: z4.string().default("ok") });
    const contract = defineToolContract({ name: "multiple", parameters, returns });
    expect(contract.tool.parameters).toBe(parameters);
    expect(contract.requirement.expectedParameters?.required).toBeUndefined();
    expect(contract.requirement.expectedReturns?.schema).toMatchObject({ required: ["item"] });
    expect(() =>
      defineToolContract({
        name: "multiple",
        parameters: z45.object({ item: z45.string().refine(() => true) }),
      }),
    ).toThrow(/refin/i);
  });

  it("handles Zod 3 schemas from separate installations", () => {
    const schema = z3.object({ left: z3.string() });
    const returns = z3copy.object({ value: z3copy.boolean() });
    const contract = defineToolContract({ name: "copies", parameters: schema, returns });
    expect(contract.tool.parameters).toBe(schema);
    expect(contract.requirement.expectedReturns?.schema).toMatchObject({
      type: "object",
      required: ["value"],
      additionalProperties: false,
    });
  });

  it("rejects unknown Zod 3 nodes, transformations in returns, and nested catchalls", () => {
    const unknown = z3.string();
    const node = Object.assign(Object.create(Object.getPrototypeOf(unknown)), unknown, {
      _def: { ...unknown._def, typeName: "ZodFutureType" },
    }) as typeof unknown;
    expect(() =>
      defineToolContract({ name: "unknown", parameters: z3.object({ value: node }) }),
    ).toThrow(/unsupported/i);
    expect(() =>
      defineToolContract({
        name: "returns",
        parameters: z3.object({}),
        returns: z3.string().transform((s) => s.length),
      }),
    ).toThrow(/returns.*unsupported/i);
    expect(() =>
      defineToolContract({
        name: "catchall",
        parameters: z3.object({ nested: z3.object({}).catchall(z3.string()) }),
      }),
    ).toThrow(/catchall/i);
  });

  it("does not expose untrusted unsupported node names in errors", () => {
    const unknown = z3.string();
    const node = Object.assign(Object.create(Object.getPrototypeOf(unknown)), unknown, {
      _def: { ...unknown._def, typeName: "private-value" },
    }) as typeof unknown;
    try {
      defineToolContract({ name: "unknown", parameters: z3.object({ value: node }) });
      throw new Error("expected conversion to fail");
    } catch (error) {
      expect(String(error)).not.toContain("private-value");
      expect(String(error)).toMatch(/unsupported/i);
    }
  });

  it("rejects unknown Zod 3 string check encodings instead of dropping them", () => {
    const original = z3.string();
    const future = Object.assign(Object.create(Object.getPrototypeOf(original)), original, {
      _def: { ...original._def, checks: { newCheck: true } },
    }) as typeof original;
    expect(() =>
      defineToolContract({ name: "future", parameters: z3.object({ value: future }) }),
    ).toThrow(/unsupported/i);
  });

  it("does not execute a Zod 4 default callback beyond native conversion", () => {
    let calls = 0;
    const schema = z4.object({
      value: z4.string().default(() => {
        calls++;
        return "x";
      }),
    });
    schema["~standard"].jsonSchema.input({ target: "draft-07" });
    const nativeCalls = calls;
    calls = 0;
    defineToolContract({ name: "default", parameters: schema });
    expect(calls).toBe(nativeCalls);
  });

  it("does not expose errors raised by a schema shape callback", () => {
    const schema = z3.object({});
    const broken = Object.assign(Object.create(Object.getPrototypeOf(schema)), schema, {
      _def: {
        ...schema._def,
        shape: () => {
          throw new Error("private callback detail");
        },
      },
    }) as typeof schema;
    try {
      defineToolContract({ name: "broken", parameters: broken });
      throw new Error("expected conversion to fail");
    } catch (error) {
      expect(String(error)).not.toContain("private callback detail");
      expect(String(error)).toMatch(/broken/);
    }
  });

  it.each(["input", "output"] as const)(
    "does not expose Zod 3 shape-property getter errors in %s",
    (io) => {
      const shape: Record<string, ReturnType<typeof z3.string>> = {};
      Object.defineProperty(shape, "value", {
        enumerable: true,
        get() {
          throw new Error("SECRET_SHAPE_PROPERTY");
        },
      });
      const schema = z3.object(shape);
      const call = () =>
        io === "input"
          ? defineToolContract({ name: "safe-getter", parameters: schema })
          : defineToolContract({ name: "safe-getter", parameters: z3.object({}), returns: schema });
      expect(call).toThrow();
      try {
        call();
      } catch (error) {
        expect(String(error)).not.toContain("SECRET_SHAPE_PROPERTY");
        expect(String(error)).toMatch(/safe-getter/);
        expect(String(error)).toContain(io);
      }
    },
  );

  it.each(["input", "output"] as const)(
    "does not disclose native conversion callback errors for %s",
    (io) => {
      const schema = z4.object({
        value: z4.string().default(() => {
          throw new Error("SECRET_PRIVATE");
        }),
      });
      const build = () =>
        io === "input"
          ? defineToolContract({ name: "safe-name", parameters: schema })
          : defineToolContract({ name: "safe-name", parameters: z4.object({}), returns: schema });
      expect(build).toThrow();
      try {
        build();
      } catch (error) {
        const message = String(error);
        expect(message).not.toContain("SECRET_PRIVATE");
        expect(message).toContain("safe-name");
        expect(message).toContain("zod");
        expect(message).toContain(io);
        expect(message).toContain(io === "input" ? "parameters" : "returns");
      }
    },
  );

  it("matches accepted input and parsed output for defaults and stripped nested keys", () => {
    const schema = z3.object({
      inner: z3.object({ name: z3.string(), size: z3.number().default(1) }),
    });
    const contract = defineToolContract({ name: "test", parameters: schema, returns: schema });
    const ajv = new Ajv();
    const parameters = contract.requirement.expectedParameters;
    const returns = contract.requirement.expectedReturns?.schema;
    if (!parameters || !returns) throw new Error("missing generated schemas");
    const input = ajv.compile(parameters);
    const output = ajv.compile(returns);
    const value = { inner: { name: "a", extra: true }, extra: true };
    expect(input(value)).toBe(true);
    const parsed = schema.parse(value);
    expect(parsed).toEqual({ inner: { name: "a", size: 1 } });
    expect(output(parsed)).toBe(true);
    expect(output(value)).toBe(false);
    expect(input({ inner: {} })).toBe(false);
  });

  it("rejects a Zod 3 output with a declared __proto__ key that parsing drops", () => {
    const schema = z3.object({ ["__proto__"]: z3.string() });
    const input = JSON.parse('{"__proto__":"x"}');
    expect(Object.keys(schema.parse(input))).toEqual([]);
    expect(() =>
      defineToolContract({ name: "unsafe-key", parameters: z3.object({}), returns: schema }),
    ).toThrow(/proto/i);
  });

  it.each([
    ["Zod 3", z3.object({ ["__proto__"]: z3.string().optional() })],
    ["legacy Zod 4", old4.object({ ["__proto__"]: old4.string().optional() })],
  ] as const)("rejects optional __proto__ input for %s", (name, schema) => {
    expect(schema.safeParse(JSON.parse("{}")).success).toBe(false);
    expect(schema.safeParse(JSON.parse('{"__proto__":"x"}')).success).toBe(true);
    expect(schema.safeParse(JSON.parse('{"__proto__":3}')).success).toBe(false);
    expect(() => defineToolContract({ name, parameters: schema })).toThrow(/proto/i);
  });

  it.each([
    ["Zod 3", z3.object({ ["__proto__"]: z3.string() })],
    ["legacy Zod 4", old4.object({ ["__proto__"]: old4.string() })],
  ] as const)("rejects required __proto__ input for %s", (name, schema) => {
    expect(schema.safeParse(JSON.parse("{}")).success).toBe(false);
    expect(schema.safeParse(JSON.parse('{"__proto__":"x"}')).success).toBe(true);
    expect(schema.safeParse(JSON.parse('{"__proto__":3}')).success).toBe(false);
    expect(() => defineToolContract({ name, parameters: schema })).toThrow(/proto/i);
  });

  it("rejects current Zod 4 declared __proto__ input with different parsing semantics", () => {
    const schema = z4.object({ ["__proto__"]: z4.string() });
    expect(schema.safeParse(JSON.parse("{}")).success).toBe(true);
    expect(schema.safeParse(JSON.parse('{"__proto__":3}')).success).toBe(true);
    expect(() => defineToolContract({ name: "current-proto", parameters: schema })).toThrow(
      /proto/i,
    );
  });

  it("rejects nested legacy Zod 4 declared __proto__ in return output", () => {
    const returns = old4.object({
      nested: old4.object({ ["__proto__"]: old4.string().optional() }),
    });
    expect(() =>
      defineToolContract({ name: "old-output-proto", parameters: old4.object({}), returns }),
    ).toThrow(/returns.*proto/i);
  });

  it("rejects nested optional __proto__ inputs in both owned converters", () => {
    const schemas = [
      z3.object({ nested: z3.object({ ["__proto__"]: z3.string().optional() }) }),
      old4.object({ nested: old4.object({ ["__proto__"]: old4.string().optional() }) }),
    ];
    for (const schema of schemas) {
      expect(() => defineToolContract({ name: "nested-proto", parameters: schema })).toThrow(
        /proto/i,
      );
    }
  });

  it("rejects Zod 3 passthrough output because parsing drops __proto__", () => {
    const schema = z3.object({}).passthrough();
    expect(schema.parse(JSON.parse('{"__proto__":"x"}'))).toEqual({});
    expect(() => defineToolContract({ name: "pass", parameters: schema, returns: schema })).toThrow(
      /passthrough/i,
    );
  });

  it("rejects Zod 4 passthrough output because parsing drops __proto__", () => {
    const schema = z4.looseObject({});
    expect(schema.parse(JSON.parse('{"__proto__":"x"}'))).toEqual({});
    expect(() => defineToolContract({ name: "pass", parameters: schema, returns: schema })).toThrow(
      /passthrough|catchall/i,
    );
  });

  it("rejects declared __proto__ properties in Zod 4 outputs", () => {
    const schema = z4.object({ ["__proto__"]: z4.string() });
    expect(schema.parse(JSON.parse('{"__proto__":"x"}'))).toEqual({});
    expect(() =>
      defineToolContract({ name: "proto", parameters: z4.object({}), returns: schema }),
    ).toThrow(/proto/i);
  });

  it("keeps non-Zod Standard JSON Schema conversion and schema identity", () => {
    const parameters = {
      "~standard": {
        version: 1 as const,
        vendor: "example",
        validate: (value: unknown) => ({ value }),
        jsonSchema: {
          input: () => ({ type: "object", properties: { x: { type: "string" } } }),
          output: () => ({ type: "object", additionalProperties: false }),
        },
      },
    };
    const result = defineToolContract({ name: "non-zod", parameters, returns: parameters });
    expect(result.tool.parameters).toBe(parameters);
    expect(result.requirement.expectedParameters).toEqual({
      type: "object",
      properties: { x: { type: "string" } },
    });
    expect(result.requirement.expectedReturns?.schema).toEqual({
      type: "object",
      additionalProperties: false,
    });
  });
});
