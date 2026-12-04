import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Games } from "./game.js";
import { createMcpServer } from "./mcp.js";

const digest = (value: string) => createHash("sha256").update(value).digest();

interface Options {
  html: string;
  pluginArchive?: URL;
  token?: string;
  allowedOrigins?: string[];
  gameTtlMs?: number;
  now?: () => number;
}

export function createHttpServer({ html, pluginArchive, token, allowedOrigins = [], gameTtlMs, now = Date.now }: Options) {
  const expected = token ? digest(token) : undefined;
  const sessions = new Map<string, {
    transport: StreamableHTTPServerTransport;
    games: Games;
    lastSeen: number;
  }>();
  const sessionIdleMs = 60 * 60_000;
  let initializing = 0;

  function prune() {
    for (const session of sessions.values()) {
      if (now() - session.lastSeen >= sessionIdleMs) {
        void session.transport.close();
      } else {
        session.games.prune();
      }
    }
  }

  const http = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.url === "/visualdice.zip" && pluginArchive) {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { Allow: "GET, HEAD" }).end();
        return;
      }
      let archive: Buffer;
      try {
        archive = await readFile(pluginArchive);
      } catch {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="visualdice.zip"',
        "Content-Length": archive.length,
      }).end(req.method === "HEAD" ? undefined : archive);
      return;
    }
    if (req.url !== "/mcp") {
      res.writeHead(404).end();
      return;
    }
    if (req.headers.origin && !allowedOrigins.includes(req.headers.origin)) {
      res.writeHead(403).end();
      return;
    }
    const supplied = /^Bearer ([^\s,]+)$/i.exec(req.headers.authorization ?? "")?.[1];
    if (expected && (!supplied || !timingSafeEqual(expected, digest(supplied)))) {
      res.writeHead(401, { "WWW-Authenticate": 'Bearer realm="visualdice"' }).end();
      return;
    }

    prune();
    const id = req.headers["mcp-session-id"];
    try {
      if (id !== undefined) {
        const session = typeof id === "string" ? sessions.get(id) : undefined;
        if (!session) {
          res.writeHead(404).end();
          return;
        }
        session.lastSeen = now();
        await session.transport.handleRequest(req, res);
        return;
      }
      if (req.method !== "POST") {
        res.writeHead(405, { Allow: "POST" }).end();
        return;
      }
      if (sessions.size + initializing >= 256) {
        res.writeHead(503, { "Retry-After": "60" }).end();
        return;
      }

      initializing++;
      const games = new Games(gameTtlMs, now);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: randomUUID,
        enableJsonResponse: true,
        onsessioninitialized: (sessionId) => {
          sessions.set(sessionId, { transport, games, lastSeen: now() });
        },
      });
      const mcp = createMcpServer(games, html);
      mcp.server.onclose = () => {
        if (transport.sessionId) sessions.delete(transport.sessionId);
      };
      try {
        await mcp.connect(transport);
        await transport.handleRequest(req, res);
      } finally {
        initializing--;
        if (!transport.sessionId) await transport.close();
      }
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });

  const cleanup = setInterval(prune, 60_000).unref();
  http.once("close", () => {
    clearInterval(cleanup);
    for (const { transport } of sessions.values()) void transport.close();
  });
  return http;
}
