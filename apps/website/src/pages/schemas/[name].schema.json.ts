import type { APIRoute, InferGetStaticPropsType } from "astro";
import consumer from "../../../../../packages/core/schemas/consumer.schema.json";
import provider from "../../../../../packages/core/schemas/provider.schema.json";

export function getStaticPaths() {
  return [
    { params: { name: "provider" }, props: { schema: provider } },
    { params: { name: "consumer" }, props: { schema: consumer } },
  ];
}

export const GET: APIRoute<InferGetStaticPropsType<typeof getStaticPaths>> = ({
  props: { schema },
}) =>
  new Response(JSON.stringify(schema, null, 2), {
    headers: { "Content-Type": "application/json" },
  });
