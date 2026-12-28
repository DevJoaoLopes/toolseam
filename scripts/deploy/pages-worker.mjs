function qualityFor(ranges, type) {
  let quality = 0;
  let specificity = -1;

  for (const range of ranges) {
    const [media, ...parameters] = range.match(/(?:[^";]|"(?:[^"\\]|\\.)*")+/g) ?? [];
    const mime = media?.trim().toLowerCase();
    const match = mime === type ? 2 : mime === "text/*" ? 1 : mime === "*/*" ? 0 : -1;
    if (match < 0) continue;

    let weight = 1;
    let parameterCount = 0;
    let supported = true;
    for (const parameter of parameters) {
      const [name, value] = parameter.split("=").map((part) => part.trim().toLowerCase());
      if (name === "q") {
        weight = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value) ? Number(value) : 0;
        break;
      }
      if (name !== "charset" || !/^(?:"utf-8"|utf-8)$/.test(value)) {
        supported = false;
        break;
      }
      parameterCount = 1;
    }
    if (!supported) continue;

    const rank = match * 2 + parameterCount;
    if (rank > specificity || (rank === specificity && weight > quality)) {
      specificity = rank;
      quality = weight;
    }
  }
  return { quality, explicit: specificity >= 4 };
}

function negotiate(accept) {
  if (!accept) return "html";
  const ranges = accept.match(/(?:[^",]|"(?:[^"\\]|\\.)*")+/g) ?? [];
  const html = qualityFor(ranges, "text/html");
  const markdown = qualityFor(ranges, "text/markdown");
  if (!html.quality && !markdown.quality) return undefined;
  if (markdown.quality > html.quality || (markdown.explicit && markdown.quality === html.quality)) {
    return "markdown";
  }
  return "html";
}

function variant(response, status, head) {
  const headers = new Headers(response.headers);
  const vary = (headers.get("Vary") ?? "").split(",").map((value) => value.trim().toLowerCase());
  if (!vary.includes("accept") && !vary.includes("*")) headers.append("Vary", "Accept");
  // Cloudflare's shared cache does not generally key responses on arbitrary Vary fields.
  headers.set("Cache-Control", "no-store");
  headers.delete("Accept-Ranges");
  headers.delete("ETag");
  headers.delete("Last-Modified");
  return new Response(head ? null : response.body, { status, headers });
}

export default {
  async fetch(request, { ASSETS }) {
    const head = request.method === "HEAD";
    if (request.method !== "GET" && !head) return ASSETS.fetch(request);

    const url = new URL(request.url);
    // Asset lookup stays unconditional. A client validator or Range header may refer to the
    // other representation. Pages still owns redirects and the existence/status of HTML URLs.
    const asset = (target) =>
      ASSETS.fetch(new Request(target, { method: request.method, redirect: "manual" }));
    const page = await asset(url);
    if (!/^text\/html\b/i.test(page.headers.get("Content-Type") ?? "")) return page;
    const missing = page.status === 404;
    if (!missing && !page.ok) return page;

    const preference = negotiate(request.headers.get("Accept"));
    if (preference === "markdown") {
      const path = url.pathname.replace(/\/$/, "");
      url.pathname = missing ? "/404.md" : `${path || "/index"}.md`;
      url.search = "";
      const markdown = await asset(url);
      if (markdown.ok && /^text\/markdown\b/i.test(markdown.headers.get("Content-Type") ?? "")) {
        return variant(markdown, page.status, head);
      }
    }
    if (!preference && !missing) return variant(new Response(null), 406, head);
    return variant(page, page.status, head);
  },
};
