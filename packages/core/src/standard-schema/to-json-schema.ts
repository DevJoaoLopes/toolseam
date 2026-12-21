import type { StandardJSONSchemaV1 } from "@standard-schema/spec";
import type { Result } from "../contracts/types.js";
import { Zod3FidelityError, convertZod3, isZod3 } from "./zod3.js";
import { LegacyZodError, convertLegacyZod4, isLegacyZod4 } from "./zod4-legacy.js";

export type ToJsonSchemaIo = "input" | "output";

class ZodFidelityError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && (typeof value === "object" || typeof value === "function");
}

function plainPrimitive(node: unknown): string | undefined {
  if (
    !isRecord(node) ||
    !isRecord(node._zod) ||
    !(node._zod.traits instanceof Set) ||
    !isRecord(node._zod.def)
  ) {
    return undefined;
  }
  const def = node._zod.def;
  if (
    typeof def.type !== "string" ||
    !["string", "number", "boolean", "null"].includes(def.type) ||
    Object.keys(def).some((key) => key !== "type" && key !== "checks") ||
    (def.checks !== undefined && (!Array.isArray(def.checks) || def.checks.length !== 0))
  ) {
    return undefined;
  }
  return def.type;
}

function isPlainIdentityPipe(def: Record<string, unknown>): boolean {
  if (Object.keys(def).some((key) => !["type", "in", "out"].includes(key))) return false;
  const inputType = plainPrimitive(def.in);
  return inputType !== undefined && inputType === plainPrimitive(def.out);
}

function getConverter(
  schema: unknown,
): { vendor: string; convert: StandardJSONSchemaV1.Converter } | undefined {
  if (!isRecord(schema) || !isRecord(schema["~standard"])) {
    return undefined;
  }
  const standard = schema["~standard"];
  const jsonSchema = standard.jsonSchema;
  if (
    !isRecord(jsonSchema) ||
    typeof jsonSchema.input !== "function" ||
    typeof jsonSchema.output !== "function"
  ) {
    return undefined;
  }
  return {
    vendor: typeof standard.vendor === "string" ? standard.vendor : "unknown",
    convert: jsonSchema as unknown as StandardJSONSchemaV1.Converter,
  };
}

export function toJsonSchema(schema: unknown, io: ToJsonSchemaIo): Result<Record<string, unknown>> {
  try {
    return convertSchema(schema, io);
  } catch {
    return {
      ok: false,
      errors: [`Cannot inspect schema for JSON Schema conversion (io: ${io}).`],
    };
  }
}

function convertSchema(schema: unknown, io: ToJsonSchemaIo): Result<Record<string, unknown>> {
  const converter = getConverter(schema);
  if (!converter) {
    if (isLegacyZod4(schema)) {
      try {
        return { ok: true, data: convertLegacyZod4(schema, io) };
      } catch (err) {
        const message = err instanceof LegacyZodError ? err.message : "Unable to inspect schema.";
        return {
          ok: false,
          errors: [`Cannot convert legacy Zod 4 schema (io: ${io}): ${message}`],
        };
      }
    }
    if (isZod3(schema)) {
      try {
        return { ok: true, data: convertZod3(schema, io) };
      } catch (err) {
        return {
          ok: false,
          errors: [
            `Cannot convert Zod 3 schema (${io}): ${err instanceof Zod3FidelityError ? err.message : "Unable to inspect schema."} Use a supported schema or direct JSON Schema.`,
          ],
        };
      }
    }
    return {
      ok: false,
      errors: ["Schema does not implement Standard JSON Schema (missing ~standard.jsonSchema)."],
    };
  }
  try {
    if (converter.vendor === "zod") rejectZod4Loss(schema, io);
    const schemaJson = converter.convert[io]({ target: "draft-07" });
    if (!isRecord(schemaJson)) {
      return {
        ok: false,
        errors: [
          `Standard JSON Schema ${io} converter from vendor "${converter.vendor}" did not return an object.`,
        ],
      };
    }
    return { ok: true, data: schemaJson };
  } catch (err) {
    const message =
      err instanceof ZodFidelityError
        ? err.message
        : "Conversion failed; use a supported schema or direct JSON Schema.";
    return {
      ok: false,
      errors: [
        `Cannot convert schema to JSON Schema (vendor: ${converter.vendor}, io: ${io}): ${message}`,
      ],
    };
  }
}

function rejectZod4Loss(schema: unknown, io: ToJsonSchemaIo): void {
  const seen = new Set<unknown>();
  function visit(value: unknown): void {
    if (!isRecord(value) || seen.has(value)) return;
    seen.add(value);
    if (isRecord(value._zod) && value._zod.traits instanceof Set && isRecord(value._zod.def)) {
      const def = value._zod.def;
      if (
        Array.isArray(def.checks) &&
        def.checks.some(
          (check: unknown) =>
            isRecord(check) &&
            isRecord(check._zod) &&
            isRecord(check._zod.def) &&
            check._zod.def.check === "custom",
        )
      ) {
        throw new ZodFidelityError("Custom refinements cannot be represented faithfully.");
      }
      if (def.type === "object") {
        if (isRecord(def.shape) && Object.hasOwn(def.shape, "__proto__")) {
          throw new ZodFidelityError(
            "Zod cannot faithfully represent a declared __proto__ property.",
          );
        }
        if (
          io === "output" &&
          isRecord(def.catchall) &&
          isRecord(def.catchall._zod) &&
          isRecord(def.catchall._zod.def) &&
          def.catchall._zod.def.type !== "never"
        ) {
          throw new ZodFidelityError(
            "Zod passthrough or catchall output cannot faithfully represent __proto__ handling.",
          );
        }
      }
      if (def.coerce === true) {
        throw new ZodFidelityError("Coercion cannot be represented faithfully.");
      }
      if (def.format === "regex" && def.pattern instanceof RegExp && def.pattern.flags) {
        throw new ZodFidelityError("Regular expression flags cannot be represented faithfully.");
      }
      if (
        def.check === "string_format" &&
        def.format === "includes" &&
        def.position !== undefined
      ) {
        throw new ZodFidelityError("A positioned includes check cannot be represented faithfully.");
      }
      if (def.type === "custom" || def.check === "custom") {
        throw new ZodFidelityError("Custom refinements cannot be represented faithfully.");
      }
      if (def.type === "transform" || def.check === "overwrite") {
        throw new ZodFidelityError("Transforms cannot be represented faithfully.");
      }
      if (def.type === "lazy") {
        throw new ZodFidelityError("Lazy Zod schemas cannot be inspected for fidelity.");
      }
      if (def.type === "date") {
        throw new ZodFidelityError("Date cannot be represented in JSON Schema.");
      }
      for (const key of Object.keys(def)) {
        if (key !== "defaultValue") visit(def[key]);
      }
      if (def.type === "pipe" && !isPlainIdentityPipe(def)) {
        throw new ZodFidelityError(
          "This Zod pipe cannot be represented faithfully; use a supported schema or direct JSON Schema.",
        );
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const child of value) visit(child);
      return;
    }
    for (const child of Object.values(value)) visit(child);
  }
  visit(schema);
}
