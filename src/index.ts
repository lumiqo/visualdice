import { readFileSync } from "node:fs";
import { createHttpServer } from "./http.js";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? "3000");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer from 1 to 65535.");
}

const html = readFileSync(new URL("./dice.html", import.meta.url), "utf8");
const server = createHttpServer({
  html,
  pluginArchive: new URL("./visualdice.zip", import.meta.url),
  token: process.env.MCP_BEARER_TOKEN,
  allowedOrigins: process.env.MCP_ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()),
});
server.listen(port, host, () => {
  console.log(`VisualDice listening on ${host} port ${port} at /mcp`);
});
