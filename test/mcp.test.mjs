import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createHttpServer } from "../dist/http.js";

const html = await readFile(new URL("../dist/dice.html", import.meta.url), "utf8");

async function serve(t, options = {}) {
  const server = createHttpServer({ html, ...options });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return new URL(`http://127.0.0.1:${server.address().port}/mcp`);
}

async function connect(t, url, headers) {
  const client = new Client({ name: "visualdice-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers } });
  t.after(() => client.close());
  await client.connect(transport);
  return { client, transport };
}

test("the public ZIP route serves only the generated archive", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "visualdice-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const archivePath = join(directory, "visualdice.zip");
  const mcp = await serve(t, {
    pluginArchive: pathToFileURL(archivePath),
    token: randomUUID(),
  });
  const download = new URL("/visualdice.zip", mcp);
  assert.equal((await fetch(download)).status, 404);

  execFileSync("python3", [
    fileURLToPath(new URL("../scripts/package-plugin.py", import.meta.url)),
    "https://visualdice.qrone.org/mcp",
    "--output", archivePath,
  ]);
  const archive = await readFile(archivePath);
  const response = await fetch(download);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.equal(response.headers.get("content-disposition"), 'attachment; filename="visualdice.zip"');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), archive);

  const head = await fetch(download, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-length"), String(archive.length));
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const post = await fetch(download, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");

  for (const path of ["/", "/dist/", "/dist/visualdice.zip", "/dice.html", "/visualdice.zip?path=dice.html"]) {
    assert.equal((await fetch(new URL(path, mcp))).status, 404, path);
  }
  assert.equal((await fetch(mcp, { method: "POST" })).status, 401);
  assert.equal((await fetch(mcp, { headers: { Origin: "https://example.invalid" } })).status, 403);
});

function assertHand(hand) {
  assert.equal(hand.length, 5);
  assert.ok(hand.every((die) => Number.isInteger(die) && die >= 1 && die <= 6));
}

test("HTTP MCP exposes two linked tools, separates channels and reveals consistent hands", async (t) => {
  const url = await serve(t);
  const { client } = await connect(t, url);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(({ name }) => name).sort(), ["reveal", "start_game"]);
  const { resources } = await client.listResources();
  assert.equal(resources.length, 1);
  const [resource] = resources;
  for (const tool of tools) {
    assert.equal(tool._meta.ui.resourceUri, resource.uri);
    assert.deepEqual(tool._meta.ui.visibility, ["model"]);
  }
  assert.equal(resource.mimeType, "text/html;profile=mcp-app");
  const view = await client.readResource({ uri: resource.uri });
  assert.equal(view.contents[0].mimeType, resource.mimeType);
  assert.equal(view.contents[0].uri, resource.uri);
  assert.equal(view.contents[0].text, html);
  assert.match(html, /<script>/);

  const start = await client.callTool({ name: "start_game", arguments: {} });
  assert.equal(start.isError, undefined);
  const { game_id, ai_dice } = start.structuredContent;
  const { human_dice } = start._meta.visualdice;
  assert.match(game_id, /^[A-Za-z0-9_-]{32}$/);
  assertHand(ai_dice);
  assertHand(human_dice);
  assert.deepEqual(Object.keys(start.structuredContent).sort(), ["ai_dice", "game_id"]);
  assert.doesNotMatch(JSON.stringify(start.content), /[1-6]|human_dice/);

  const reveal = { name: "reveal", arguments: { game_id } };
  const first = await client.callTool(reveal);
  assert.deepEqual(first.structuredContent, { game_id, ai_dice, human_dice });
  assert.deepEqual(await client.callTool(reveal), first);
});

test("unknown, expired and cross-session game IDs return the same error", async (t) => {
  let timestamp = 0;
  const url = await serve(t, { gameTtlMs: 1000, now: () => timestamp });
  const { client, transport } = await connect(t, url);
  const { client: other } = await connect(t, url);
  const start = await client.callTool({ name: "start_game" });
  const { game_id } = start.structuredContent;
  const reveal = (id) => ({ name: "reveal", arguments: { game_id: id } });
  const missing = await client.callTool(reveal("A".repeat(32)));
  assert.equal(missing.isError, true);
  assert.deepEqual(await other.callTool(reveal(game_id)), missing);
  assert.equal((await client.callTool({ name: "reveal", arguments: {} })).isError, true);
  assert.equal((await client.callTool({ name: "start_game", arguments: { extra: true } })).isError, true);
  timestamp = 999;
  assert.equal((await client.callTool(reveal(game_id))).structuredContent.game_id, game_id);
  timestamp = 1000;
  assert.deepEqual(await client.callTool(reveal(game_id)), missing);
  const retiredId = transport.sessionId;
  await transport.terminateSession();
  const oldSession = await fetch(url, { headers: { "Mcp-Session-Id": retiredId } });
  assert.equal(oldSession.status, 404);
});

test("bearer authentication gates initialization and session requests", async (t) => {
  const token = randomUUID();
  const url = await serve(t, { token });
  const missing = await fetch(url, { method: "POST" });
  assert.equal(missing.status, 401);
  assert.match(missing.headers.get("www-authenticate"), /^Bearer /);
  const wrong = await fetch(url, { method: "POST", headers: { Authorization: "Bearer wrong" } });
  assert.equal(wrong.status, 401);
  const { client, transport } = await connect(t, url, { Authorization: `Bearer ${token}` });
  assert.equal((await client.listTools()).tools.length, 2);
  const headers = { "Mcp-Session-Id": transport.sessionId };
  assert.equal((await fetch(url, { method: "DELETE", headers })).status, 401);
  const deniedOrigin = await fetch(url, {
    method: "DELETE",
    headers: { ...headers, Authorization: `Bearer ${token}`, Origin: "https://example.invalid" },
  });
  assert.equal(deniedOrigin.status, 403);
  await transport.terminateSession();
});
