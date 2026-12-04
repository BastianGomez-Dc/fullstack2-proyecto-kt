import type { VercelRequest, VercelResponse } from "@vercel/node";

// Backend en AWS EC2 (Elastic IP). Sin dominio DuckDNS ni dominio de Vercel como backend.
const BACKEND = "http://34.239.68.146";

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req: VercelRequest): Promise<Buffer> {
  // Vercel puede exponer el body ya leído aunque `bodyParser` esté en false.
  const body = (req as { body?: unknown }).body;
  if (body != null) {
    if (Buffer.isBuffer(body)) return body;
    if (typeof body === "string") return Buffer.from(body);
    return Buffer.from(JSON.stringify(body));
  }

  const stream = req as unknown as {
    readableEnded?: boolean;
    readable?: boolean;
  };
  // Si el stream ya terminó o no hay stream legible, no esperar `for await`.
  if (stream.readableEnded || stream.readable === false) {
    return Buffer.alloc(0);
  }

  const chunks: Buffer[] = [];
  const read = (async () => {
    try {
      for await (const chunk of req as AsyncIterable<Uint8Array | string>) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    } catch {
      // Body incompleto: enviar lo que llegó en vez de colgar la función.
    }
    return Buffer.concat(chunks);
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Buffer>((resolve) => {
    timer = setTimeout(() => resolve(Buffer.concat(chunks)), 5_000);
  });

  try {
    return await Promise.race([read, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // El path viene del query param "path" (configurado en vercel.json rewrite)
  const pathParam = req.query.path;
  const path = Array.isArray(pathParam) ? pathParam.join("/") : (pathParam || "");
  // Quitar el `path` que Vercel agrega por el rewrite; conservar el resto de query.
  const params = new URLSearchParams(req.url?.includes("?") ? req.url.slice(req.url.indexOf("?") + 1) : "");
  params.delete("path");
  const query = params.toString() ? `?${params.toString()}` : "";
  const url = `${BACKEND}/api/${path}${query}`;

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    // Node fetch (undici) no soporta `Expect`; no reenviarlo. Tampoco reenviar longitud original.
    if (v && !["host", "connection", "content-length", "transfer-encoding", "expect"].includes(k.toLowerCase())) {
      headers[k] = Array.isArray(v) ? v.join(", ") : v;
    }
  }

  const init: RequestInit = {
    method: req.method,
    headers,
  };

  if (req.method && !["GET", "HEAD"].includes(req.method)) {
    const raw = await readRawBody(req);
    if (raw.length > 0) {
      init.body = new Uint8Array(raw);
      if (!headers["content-type"]) {
        headers["content-type"] = "application/json";
      }
    }
  }

  try {
    const upstream = await fetch(url, init);
    const text = await upstream.text();
    res.status(upstream.status);
    upstream.headers.forEach((v, k) => {
      if (!["transfer-encoding", "content-encoding", "connection"].includes(k.toLowerCase())) {
        res.setHeader(k, v);
      }
    });
    res.send(text);
  } catch (error) {
    // Sin body, sin Authorization, sin contraseña, sin token. Solo diagnóstico de fetch.
    console.error("[api/proxy] fetch failed", {
      url,
      method: req.method,
      errorName: error instanceof Error ? error.name : "Unknown",
      errorMessage: error instanceof Error ? error.message : String(error),
      errorCause:
        error instanceof Error ? String((error as Error & { cause?: unknown }).cause ?? "") : "",
      stack: error instanceof Error ? error.stack : "",
    });
    res.status(502).json({ error: "No se pudo contactar al backend." });
  }
}
