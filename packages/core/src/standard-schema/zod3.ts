type RecordValue = Record<string, unknown>;
type Direction = "input" | "output";

export class Zod3FidelityError extends Error {}

function record(value: unknown): value is RecordValue {
  return value !== null && typeof value === "object";
}

export function isZod3(schema: unknown): boolean {
  return (
    record(schema) &&
    record(schema["~standard"]) &&
    schema["~standard"].vendor === "zod" &&
    record(schema._def) &&
    typeof schema._def.typeName === "string"
  );
}

export function convertZod3(schema: unknown, io: Direction): RecordValue {
  const active = new Set<unknown>();
  function convert(node: unknown): { json: RecordValue; optional: boolean } {
    if (!isZod3(node) || !record(node) || !record(node._def)) {
      throw new Zod3FidelityError("Unsupported or unknown Zod 3 schema node.");
    }
    if (active.has(node)) throw new Zod3FidelityError("Recursive Zod 3 schemas are not supported.");
    active.add(node);
    try {
      const def = node._def;
      const kind = def.typeName;
      let result: { json: RecordValue; optional: boolean };
      switch (kind) {
        case "ZodString":
        case "ZodNumber":
        case "ZodBoolean": {
          if (
            def.coerce ||
            (kind !== "ZodBoolean" && (!Array.isArray(def.checks) || def.checks.length > 0)) ||
            (kind === "ZodBoolean" && def.checks !== undefined)
          ) {
            throw new Zod3FidelityError(`Unsupported Zod 3 ${String(kind)} checks or coercion.`);
          }
          const type =
            kind === "ZodString" ? "string" : kind === "ZodNumber" ? "number" : "boolean";
          result = { json: { type }, optional: false };
          break;
        }
        case "ZodEnum":
          if (!Array.isArray(def.values) || !def.values.every((x) => typeof x === "string")) {
            throw new Zod3FidelityError("Unsupported Zod 3 enum.");
          }
          result = { json: { type: "string", enum: def.values }, optional: false };
          break;
        case "ZodLiteral":
          if (
            def.value !== null &&
            typeof def.value !== "string" &&
            typeof def.value !== "boolean" &&
            !(typeof def.value === "number" && Number.isFinite(def.value))
          ) {
            throw new Zod3FidelityError("Unsupported Zod 3 literal.");
          }
          result = { json: { const: def.value }, optional: false };
          break;
        case "ZodNullable": {
          const inner = convert(def.innerType);
          result = { json: { anyOf: [inner.json, { type: "null" }] }, optional: inner.optional };
          break;
        }
        case "ZodArray": {
          if (def.minLength || def.maxLength || def.exactLength) {
            throw new Zod3FidelityError("Unsupported Zod 3 array checks.");
          }
          const inner = convert(def.type);
          result = { json: { type: "array", items: inner.json }, optional: false };
          break;
        }
        case "ZodOptional": {
          const inner = convert(def.innerType);
          result = { json: inner.json, optional: true };
          break;
        }
        case "ZodDefault": {
          const inner = convert(def.innerType);
          if (io === "output" && inner.optional) {
            throw new Zod3FidelityError("Unsupported Zod 3 default of an optional schema.");
          }
          result = { json: inner.json, optional: io === "input" };
          break;
        }
        case "ZodObject": {
          if (
            typeof def.shape !== "function" ||
            !record(def.catchall) ||
            !record(def.catchall._def) ||
            def.catchall._def.typeName !== "ZodNever" ||
            !["strip", "strict", "passthrough"].includes(String(def.unknownKeys))
          ) {
            throw new Zod3FidelityError("Unsupported Zod 3 object catchall or unknown-key policy.");
          }
          if (io === "output" && def.unknownKeys === "passthrough") {
            throw new Zod3FidelityError(
              "Zod 3 passthrough output cannot faithfully represent __proto__ handling.",
            );
          }
          let shape: unknown;
          try {
            shape = def.shape();
          } catch {
            throw new Zod3FidelityError("Cannot inspect the Zod 3 object shape.");
          }
          if (!record(shape)) throw new Zod3FidelityError("Unsupported Zod 3 object shape.");
          const properties: RecordValue = Object.create(null);
          const required: string[] = [];
          for (const [key, child] of Object.entries(shape)) {
            if (key === "__proto__") {
              throw new Zod3FidelityError(
                "Zod 3 cannot faithfully represent a declared __proto__ property.",
              );
            }
            const converted = convert(child);
            properties[key] = converted.json;
            if (!converted.optional) required.push(key);
          }
          const json: RecordValue = { type: "object", properties };
          if (required.length) json.required = required;
          if (def.unknownKeys === "strict" || (def.unknownKeys === "strip" && io === "output")) {
            json.additionalProperties = false;
          }
          result = { json, optional: false };
          break;
        }
        default:
          throw new Zod3FidelityError(
            "Unsupported Zod 3 schema node; use a supported schema or a direct JSON Schema.",
          );
      }
      return result;
    } finally {
      active.delete(node);
    }
  }
  return { $schema: "http://json-schema.org/draft-07/schema#", ...convert(schema).json };
}
