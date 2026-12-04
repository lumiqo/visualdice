# VisualDice 2026

Two tools. Ten dice. Unlimited lies.

Play one round of Liar’s Dice with an assistant. You each roll five dice and alternately bid on how many dice of a given face are on the table. Raise the quantity or raise the face at the same quantity. Ones count only as ones. Challenge in chat to reveal both hands. If the last bid overstates the count, the challenger wins. Otherwise the bidder wins.

The TypeScript server provides the dice and the display. The bundled Agent Skill handles bids, challenges, and adjudication in conversation.

## Run locally

Requires Node.js 24+ and npm. Python 3 is used for ZIP packaging and its tests.

```sh
npm ci
npm run build
npm start
```

The Streamable HTTP endpoint defaults to `http://127.0.0.1:3000/mcp`. To use a configuration file, copy `.env.example` to `.env` and run `node --env-file=.env dist/index.js` after building. `npm start` reads environment variables exported by the launcher.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3000` | Bind port |
| `MCP_BEARER_TOKEN` | Empty | When set, require `Authorization: Bearer <token>` on every MCP request. Use a single non-whitespace token. |
| `MCP_ALLOWED_ORIGINS` | Empty | Comma-separated exact allowlist for requests that send an HTTP `Origin`. Direct cross-origin browser use also requires CORS support at the proxy. |

## Local testing

Run `npm test` to build the server and app, exercise the tools and HTML resource with the official MCP client over loopback HTTP, and check the plugin archive. The tests cover D6 draws, channel separation, expiry and eviction, session isolation, repeatable reveal, authentication, and archive contents.

For interactive protocol inspection, start the server and run `npx @modelcontextprotocol/inspector@2.17.0`. Connect using **Streamable HTTP** and the local URL above. If enabled, supply the Bearer header in the client configuration. Within one connection, list the two tools, call `start_game` with `{}`, and call `reveal` with the returned `game_id`. Repeat the reveal to compare both hands. Read the `ui://` resource listed in the tools’ metadata to inspect the HTML. The Inspector is a raw client and exposes the complete result.

## Remote deployment

From the project root, build and package for the current deployment, then start the server with the deployment's environment.

```sh
npm ci
npm run build
npm run package:plugin -- https://visualdice.qrone.org/mcp
npm start
```

For a supervised deployment, ship the built `dist/` (including `visualdice.zip`), `package.json`, and lockfile. Install runtime dependencies with `npm ci --omit=dev` in the runtime directory and use `node dist/index.js` as the process command. The dice UI is bundled inside `dist/dice.html` and served as an MCP resource.

Give the host a stable HTTPS URL for `/mcp` using a reverse proxy or managed equivalent. Preserve `Authorization`, `Mcp-Session-Id`, `MCP-Protocol-Version`, POST/GET/DELETE, and streaming responses. Use one server process or route each existing session to its original instance. Keep tokens in environment secrets and omit headers and response bodies from proxy logs. In a Lumiqot environment, use Lumiqot Gateway for internet publishing.

The download is public at `/visualdice.zip` when the proxy forwards GET and HEAD for that path to this process. The server returns 404 if the archive is unavailable. After rollout, verify the HTTPS download and its MCP URL.

```sh
curl --fail --show-error --silent --output visualdice.zip https://visualdice.qrone.org/visualdice.zip
unzip -p visualdice.zip mcp.json
```

The server retains up to 16 rounds per MCP session and evicts the oldest at capacity. Rounds expire 30 minutes after creation. Up to 256 sessions can be active at a time, and sessions expire after one hour without requests. Closing a session or restarting the process drops its rounds. The host must reuse the MCP session across the round. A session scopes the dice but does not identify a person or a conversation.

## Build and install the standalone plugin

```sh
npm run package:plugin -- https://example.com/mcp
```

Pass your actual deployment URL. The script writes `dist/visualdice.zip` by default. Use `--output /path/to/visualdice.zip` to change the destination. The portable connection declaration contains only the transport and URL. To use a Bearer-protected deployment, configure the header separately in a client that supports it. Use a URL without credentials or secret path segments. The ZIP has the portable `plugin.json`, `mcp.json`, and `skills/` at its root. The source `plugin/mcp.json` contains an example URL that the build replaces.

For a private desktop install, extract the ZIP into `plugins/visualdice/` in a local repository. Add this entry to `.agents/plugins/marketplace.json` at that repository's root, preserving existing entries if the file already exists.

```json
{
  "name": "local-dice",
  "plugins": [
    {
      "name": "visualdice",
      "source": { "source": "local", "path": "./plugins/visualdice" },
      "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
      "category": "Entertainment"
    }
  ]
}
```

Restart the ChatGPT desktop app, find **VisualDice 2026** under the local marketplace in the Plugins Directory, and install it. Select it in a new chat and ask to play a round. Private installation options depend on account and workspace policy. The OpenAI submission portal currently lacks a fixed API-key/Bearer connection form. Use an anonymous deployment for compatible testing or a client that can supply the header. [Agent Plugins packaging](https://developers.openai.com/plugins/build/plugins) · [Connect and test](https://developers.openai.com/plugins/deploy/connect-chatgpt)

## Information hiding and host checks

- `start_game` returns the game ID and AI dice in `structuredContent`, with human dice only in tool-result `_meta`. The app renders only the human hand. ChatGPT documents `_meta` as component-only. Other hosts must honor that separation and forward the metadata to the view. Without it, the human hand cannot be played. [OpenAI MCP server guide](https://developers.openai.com/plugins/build/mcp-server)
- Model-visible responses are not a security boundary against a determined player. A raw MCP client or host inspector can see both result channels. The assistant can also be induced to disclose its hand or call `reveal` early. The server treats a reveal call scoped to the round's session as sufficient and does not record or verify challenges.
- Real ChatGPT desktop, web, and iOS installation and gameplay require host verification. Check skill activation, initial metadata delivery without model exposure, session reuse across conversational turns, reveal rendering, and narrow-screen layout. Check fixed Bearer support separately if enabled. The local tests exercise a real MCP connection, but do not exercise ChatGPT’s host policies.
