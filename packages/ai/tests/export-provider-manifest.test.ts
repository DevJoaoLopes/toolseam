import { readFileSync } from "node:fs";
import { parseProviderManifest } from "@toolseam/core/contracts";
import { evaluateCompatibility } from "@toolseam/core/core";
import { jsonSchema, tool, zodSchema } from "ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exportProviderManifestFromTools } from "../src/index.js";

const meta = {
  producer: { name: "weather-agent", version: "1.0.0", buildId: "b1" },
  protocolProfile: "ag-ui@0.1",
  contextProfile: "default",
} as const;

const publishedProviderSchemaUrl =
  "https://github.com/DevJoaoLopes/toolseam/raw/main/packages/core/schemas/provider.schema.json";

const weatherTool = tool({
  description: "Get the weather for a city",
  inputSchema: z.object({ city: z.string(), units: z.enum(["c", "f"]).default("c") }),
  outputSchema: z.object({ temperature: z.number(), summary: z.string() }),
  execute: async () => ({ temperature: 21, summary: "sunny" }),
});

const confirmTool = tool({
  description: "Ask the user to confirm",
  inputSchema: z.object({ title: z.string() }),
  outputSchema: z.object({ confirmed: z.boolean() }),
});

const approvalTool = tool({
  description: "Run an action after user approval",
  inputSchema: z.object({ query: z.string() }),
  needsApproval: true,
  execute: async () => ({ count: 1 }),
});

describe("exportProviderManifestFromTools", () => {
  it("exports an AI SDK tool() with Zod schemas as a valid backend provider manifest", async () => {
    const manifest = await exportProviderManifestFromTools({
      tools: { getWeather: weatherTool, searchDocs: approvalTool },
      ...meta,
    });

    expect(manifest.$schema).toBe(publishedProviderSchemaUrl);
    expect(manifest.producer).toEqual(meta.producer);
    expect(manifest.protocolProfile).toBe("ag-ui@0.1");
    expect(manifest.contextProfile).toBe("default");
    expect(parseProviderManifest(JSON.stringify(manifest)).ok).toBe(true);

    expect(manifest.tools).toMatchObject([
      {
        name: "getWeather",
        description: "Get the weather for a city",
        executionSide: "backend",
        parameters: {
          $schema: "http://json-schema.org/draft-07/schema#",
          type: "object",
          properties: {
            city: { type: "string" },
            units: { type: "string", enum: ["c", "f"], default: "c" },
          },
          required: ["city"],
        },
        returns: {
          format: "json",
          schema: {
            $schema: "http://json-schema.org/draft-07/schema#",
            type: "object",
            properties: {
              temperature: { type: "number" },
              summary: { type: "string" },
            },
            required: ["temperature", "summary"],
          },
        },
      },
      {
        name: "searchDocs",
        description: "Run an action after user approval",
        executionSide: "backend",
        requiresApproval: true,
        returns: { format: "json" },
      },
    ]);
    expect(manifest.tools[1]?.returns.schema).toBeUndefined();
  });

  it("maps a tool() without execute to executionSide frontend (covering client and Cloudflare Agents tools)", async () => {
    const cloudflareAgentTools = {
      confirmBooking: confirmTool,
      getLocalTime: tool({
        description: "Ask the client for local time",
        inputSchema: z.object({ format: z.enum(["12h", "24h"]).default("24h") }),
      }),
    };

    const manifest = await exportProviderManifestFromTools({
      tools: cloudflareAgentTools,
      ...meta,
    });

    expect(parseProviderManifest(JSON.stringify(manifest)).ok).toBe(true);
    expect(manifest.tools).toMatchObject([
      {
        name: "confirmBooking",
        executionSide: "frontend",
      },
      {
        name: "getLocalTime",
        executionSide: "frontend",
        returns: { format: "json" },
      },
    ]);
    expect(manifest.tools[1]?.returns.schema).toBeUndefined();
  });

  it("supports jsonSchema(), lazy jsonSchema(), zodSchema(), and Standard JSON Schema", async () => {
    const standardSchema = {
      "~standard": {
        version: 1 as const,
        vendor: "custom-standard",
        validate: (value: unknown) => ({ value }),
        jsonSchema: {
          input: () => ({
            type: "object",
            properties: { term: { type: "string" } },
            required: ["term"],
          }),
          output: () => ({
            type: "object",
            properties: { hits: { type: "integer" } },
            required: ["hits"],
          }),
        },
      },
    };

    const manifest = await exportProviderManifestFromTools({
      tools: {
        fromJsonSchema: tool({
          description: "Tool using jsonSchema()",
          inputSchema: jsonSchema({
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          }),
          outputSchema: jsonSchema(() => ({
            type: "object",
            properties: { ok: { type: "boolean" } },
            required: ["ok"],
          })),
          execute: async () => ({ ok: true }),
        }),
        fromZodSchema: tool({
          description: "Tool using zodSchema()",
          inputSchema: zodSchema(z.object({ page: z.number().int() })),
          execute: async () => ({ items: [] }),
        }),
        fromStandardSchema: tool({
          description: "Tool using Standard JSON Schema",
          inputSchema: standardSchema,
          outputSchema: standardSchema,
          execute: async () => ({ hits: 3 }),
        }),
      },
      ...meta,
    });

    expect(parseProviderManifest(JSON.stringify(manifest)).ok).toBe(true);
    expect(manifest.tools[0]?.parameters).toEqual({
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    });
    expect(manifest.tools[0]?.returns.schema).toEqual({
      type: "object",
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
    });
    expect(manifest.tools[1]?.parameters).toMatchObject({
      type: "object",
      properties: { page: { type: "integer" } },
      required: ["page"],
    });
    expect(manifest.tools[2]?.parameters).toEqual({
      type: "object",
      properties: { term: { type: "string" } },
      required: ["term"],
    });
    expect(manifest.tools[2]?.returns.schema).toEqual({
      type: "object",
      properties: { hits: { type: "integer" } },
      required: ["hits"],
    });
  });

  it("evaluates as compatible against matching consumer expectations", async () => {
    const provider = await exportProviderManifestFromTools({
      tools: { getWeather: weatherTool },
      ...meta,
    });
    const report = evaluateCompatibility(provider, {
      schemaVersion: "1.0.0",
      consumer: { name: "web", version: "1.0.0", buildId: "c1" },
      protocolProfile: "ag-ui@0.1",
      contextProfile: "default",
      requires: [
        {
          toolName: "getWeather",
          executionSide: "backend",
          expectedParameters: { type: "object", properties: { city: { type: "string" } } },
          expectedReturns: {
            format: "json",
            schema: {
              type: "object",
              properties: { temperature: { type: "number" } },
              required: ["temperature"],
            },
          },
        },
      ],
    });
    expect(report.status).toBe("pass");
  });

  it("uses an open object schema when a backend tool omits inputSchema", async () => {
    const pingTool = {
      description: "Ping service",
      execute: async () => ({ alive: true }),
    };
    const manifest = await exportProviderManifestFromTools({
      tools: { ping: pingTool },
      ...meta,
    });
    expect(manifest.tools[0]?.parameters).toEqual({ type: "object", properties: {} });
    expect(manifest.tools[0]?.executionSide).toBe("backend");
  });

  it("throws a TypeError naming the tool for unsupported schemas, non-object tools, and missing source fields", async () => {
    await expect(
      exportProviderManifestFromTools({
        tools: { plainObj: { inputSchema: { type: "object" } } },
        ...meta,
      }),
    ).rejects.toThrow(/inputSchema.*"plainObj".*not a supported AI SDK schema/);

    await expect(
      exportProviderManifestFromTools({
        tools: { plainObj: { inputSchema: { type: "object" } } },
        ...meta,
      }),
    ).rejects.toBeInstanceOf(TypeError);

    await expect(
      exportProviderManifestFromTools({
        tools: { fnSchema: { inputSchema: () => ({ type: "object" }) } },
        ...meta,
      }),
    ).rejects.toThrow(/inputSchema.*"fnSchema".*not a supported AI SDK schema/);

    await expect(
      exportProviderManifestFromTools({
        tools: { missingTool: null as never },
        ...meta,
      }),
    ).rejects.toThrow(/missingTool/);

    await expect(
      exportProviderManifestFromTools({
        tools: { emptyTool: {} },
        ...meta,
      }),
    ).rejects.toThrow(/emptyTool.*neither execute nor inputSchema/);
  });

  it("rejects null/undefined input, array tools, non-function execute, partial Standard JSON Schema, and failing schema converters", async () => {
    await expect(exportProviderManifestFromTools(null as never)).rejects.toThrow(
      /exportProviderManifestFromTools: pass a tools record\./,
    );
    await expect(exportProviderManifestFromTools(undefined as never)).rejects.toThrow(
      /exportProviderManifestFromTools: pass a tools record\./,
    );
    await expect(exportProviderManifestFromTools({ tools: [] as never, ...meta })).rejects.toThrow(
      /exportProviderManifestFromTools: pass a tools record\./,
    );

    await expect(
      exportProviderManifestFromTools({
        tools: { badExecuteNull: { execute: null } },
        ...meta,
      }),
    ).rejects.toThrow(/execute.*"badExecuteNull".*function/);

    await expect(
      exportProviderManifestFromTools({
        tools: {
          badExecuteString: {
            execute: "nope",
            inputSchema: jsonSchema({ type: "object" }),
          },
        },
        ...meta,
      }),
    ).rejects.toThrow(/execute.*"badExecuteString".*function/);

    const partialStandard = {
      "~standard": {
        version: 1 as const,
        vendor: "partial-standard",
        validate: (value: unknown) => ({ value }),
        jsonSchema: {
          input: () => ({ type: "object", properties: { wrong: { type: "string" } } }),
        },
      },
    };
    await expect(
      exportProviderManifestFromTools({
        tools: {
          partialOutput: {
            inputSchema: jsonSchema({ type: "object" }),
            outputSchema: partialStandard,
          },
        },
        ...meta,
      }),
    ).rejects.toThrow(/outputSchema.*"partialOutput".*not a supported AI SDK schema/);

    const failingStandard = {
      "~standard": {
        version: 1 as const,
        vendor: "failing-standard",
        validate: (value: unknown) => ({ value }),
        jsonSchema: {
          input: () => {
            throw new Error("Standard input exploded");
          },
          output: () => ({ type: "object" }),
        },
      },
    };
    await expect(
      exportProviderManifestFromTools({
        tools: { brokenStandard: { inputSchema: failingStandard } },
        ...meta,
      }),
    ).rejects.toThrow(
      /inputSchema.*"brokenStandard".*vendor: failing-standard, io: input.*Conversion failed/,
    );

    const nonObjectStandard = {
      "~standard": {
        version: 1 as const,
        vendor: "bad-return",
        validate: (value: unknown) => ({ value }),
        jsonSchema: {
          input: () => true as unknown as Record<string, unknown>,
          output: () => ({ type: "object" }),
        },
      },
    };
    await expect(
      exportProviderManifestFromTools({
        tools: { boolStandard: { inputSchema: nonObjectStandard } },
        ...meta,
      }),
    ).rejects.toThrow(/inputSchema.*"boolStandard"/);

    const asyncRejectingSchema = jsonSchema((() =>
      Promise.reject(new Error("Async schema failed"))) as never);
    await expect(
      exportProviderManifestFromTools({
        tools: { asyncFail: { inputSchema: asyncRejectingSchema } },
        ...meta,
      }),
    ).rejects.toThrow(/inputSchema.*"asyncFail".*Async schema failed/);
  });

  it("exports an empty tools record as an empty tools array", async () => {
    const manifest = await exportProviderManifestFromTools({ tools: {}, ...meta });
    expect(manifest.tools).toEqual([]);
    expect(parseProviderManifest(JSON.stringify(manifest)).ok).toBe(true);
  });

  it("omits requiresApproval when needsApproval is a conditional function", async () => {
    const dynamicApprovalTool = tool({
      description: "Conditionally approved tool",
      inputSchema: z.object({ amount: z.number() }),
      needsApproval: async ({ amount }) => amount > 100,
      execute: async () => ({ ok: true }),
    });
    const manifest = await exportProviderManifestFromTools({
      tools: { transfer: dynamicApprovalTool },
      ...meta,
    });
    expect(manifest.tools[0]?.requiresApproval).toBeUndefined();
  });

  it("keeps package metadata, README, and source files free of vendor-specific branding", () => {
    for (const file of [
      "../package.json",
      "../README.md",
      "../src/index.ts",
      "../src/export-provider-manifest.ts",
    ]) {
      const content = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(content).not.toMatch(/vercel/i);
    }
  });
});
