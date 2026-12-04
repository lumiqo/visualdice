import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import type { Games } from "./game.js";

const resourceUri = "ui://visualdice/dice-v1.html";

export function createMcpServer(games: Games, html: string) {
  const server = new McpServer({ name: "visualdice", version: "1.0.0" });
  const ui = { resourceUri, visibility: ["model" as const] };
  const hand = z.array(z.number().int().min(1).max(6)).length(5);
  const gameId = z.string().regex(/^[A-Za-z0-9_-]{32}$/);

  registerAppResource(server, "VisualDice hands", resourceUri, {}, async () => ({
    contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
  }));

  registerAppTool(server, "start_game", {
    description: "Roll a new round of Liar’s Dice. Keep your own dice private. The player sees their hand in the app.",
    inputSchema: z.object({}).strict(),
    outputSchema: z.object({ game_id: gameId, ai_dice: hand }),
    annotations: { destructiveHint: false, openWorldHint: false },
    _meta: { ui },
  }, async () => {
    const { game_id, ai_dice, human_dice } = games.start();
    return {
      content: [{ type: "text", text: "Round started. Your hand and the round ID are in structuredContent. Keep your hand private." }],
      structuredContent: { game_id, ai_dice },
      _meta: { visualdice: { human_dice } },
    };
  });

  registerAppTool(server, "reveal", {
    description: "Show both hands for the current round after a player challenges a bid.",
    inputSchema: z.object({ game_id: gameId }).strict(),
    outputSchema: z.object({ game_id: gameId, ai_dice: hand, human_dice: hand }),
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    _meta: { ui },
  }, async ({ game_id }: { game_id: string }) => {
    const game = games.reveal(game_id);
    if (!game) {
      return {
        isError: true,
        content: [{ type: "text", text: "This round is unavailable in the current session. Start a new round to play again." }],
      };
    }
    return {
      content: [{ type: "text", text: `Player dice: ${game.human_dice.join(", ")}. AI dice: ${game.ai_dice.join(", ")}.` }],
      structuredContent: game,
    };
  });

  return server;
}
