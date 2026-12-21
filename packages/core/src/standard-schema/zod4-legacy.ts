type RecordValue = Record<string, unknown>;
type Direction = "input" | "output";

function record(value: unknown): value is RecordValue {
  return value !== null && typeof value === "object";
}

export class LegacyZodError extends Error {}

export function isLegacyZod4(schema: unknown): boolean {
  if (
    !record(schema) ||
    !record(schema["~standard"]) ||
    schema["~standard"].vendor !== "zod" ||
    !record(schema._zod) ||
    !(schema._zod.traits instanceof Set) ||
    !record(schema._zod.version) ||
    !record(schema._zod.def)
  )
    return false;
  const version = schema._zod.version;
  return (
    version.major === 4 &&
    version.minor === 0 &&
    version.patch === 0 &&
    typeof schema._zod.def.type === "string"
  );
}

export function convertLegacyZod4(schema: unknown, io: Direction): RecordValue {
  const active = new Set<unknown>();
  function convert(node: unknown): { json: RecordValue; optional: boolean } {
    if (!isLegacyZod4(node) || !record(node) || !record(node._zod) || !record(node._zod.def)) {
      throw new LegacyZodError("Unsupported or unknown legacy Zod 4 schema node.");
    }
    if (active.has(node)) throw new LegacyZodError("Unsupported recursive legacy Zod 4 schema.");
    active.add(node);
    try {
      const def = node._zod.def;
      const allowed = (...keys: string[]) => {
        if (Object.keys(def).some((key) => !keys.includes(key))) {
          throw new LegacyZodError("Unsupported legacy Zod 4 checks or definition.");
        }
      };
      switch (def.type) {
        case "string":
        case "number":
        case "boolean":
        case "null":
          allowed("type", "checks");
          if (def.checks !== undefined && (!Array.isArray(def.checks) || def.checks.length !== 0)) {
            throw new LegacyZodError("Unsupported legacy Zod 4 checks.");
          }
          return { json: { type: def.type }, optional: false };
        case "optional": {
          allowed("type", "innerType");
          const inner = convert(def.innerType);
          return { json: inner.json, optional: true };
        }
        case "default": {
          allowed("type", "innerType", "defaultValue");
          if (io === "output") {
            throw new LegacyZodError(
              "Unsupported legacy Zod 4 output default; its value is not validated.",
            );
          }
          const inner = convert(def.innerType);
          return { json: inner.json, optional: true };
        }
        case "object": {
          allowed("type", "shape", "catchall");
          if (
            def.catchall !== undefined &&
            (!isLegacyZod4(def.catchall) ||
              !record(def.catchall) ||
              !record(def.catchall._zod) ||
              !record(def.catchall._zod.def) ||
              def.catchall._zod.def.type !== "never")
          )
            throw new LegacyZodError("Unsupported legacy Zod 4 object catchall.");
          const shape = def.shape;
          if (!record(shape)) throw new LegacyZodError("Unsupported legacy Zod 4 object shape.");
          const properties: RecordValue = Object.create(null);
          const required: string[] = [];
          for (const [key, child] of Object.entries(shape)) {
            if (io === "output" && key === "__proto__") {
              throw new LegacyZodError("Unsupported legacy Zod 4 output __proto__ property.");
            }
            const converted = convert(child);
            properties[key] = converted.json;
            if (!converted.optional) required.push(key);
          }
          const json: RecordValue = { type: "object", properties };
          if (required.length) json.required = required;
          if (def.catchall !== undefined || io === "output") json.additionalProperties = false;
          return { json, optional: false };
        }
        default:
          throw new LegacyZodError(
            "Unsupported legacy Zod 4 schema node; use a supported schema or direct JSON Schema.",
          );
      }
    } finally {
      active.delete(node);
    }
  }
  return { $schema: "http://json-schema.org/draft-07/schema#", ...convert(schema).json };
}
