import { randomBytes, randomInt } from "node:crypto";

export function rollHand(draw = randomInt): number[] {
  return Array.from({ length: 5 }, () => draw(1, 7));
}

interface Game {
  ai_dice: number[];
  human_dice: number[];
  expiresAt: number;
}

export class Games {
  private readonly rounds = new Map<string, Game>();

  constructor(
    private readonly ttlMs = 30 * 60_000,
    private readonly now = Date.now,
  ) {}

  start() {
    this.prune();
    if (this.rounds.size >= 16) {
      const oldest = this.rounds.keys().next().value!;
      this.rounds.delete(oldest);
    }

    const game_id = randomBytes(24).toString("base64url");
    const game = {
      ai_dice: rollHand(),
      human_dice: rollHand(),
      expiresAt: this.now() + this.ttlMs,
    };
    this.rounds.set(game_id, game);
    return { game_id, ai_dice: game.ai_dice, human_dice: game.human_dice };
  }

  reveal(game_id: string) {
    this.prune();
    const game = this.rounds.get(game_id);
    if (game) return { game_id, ai_dice: game.ai_dice, human_dice: game.human_dice };
  }

  prune() {
    const now = this.now();
    for (const [id, game] of this.rounds) {
      if (game.expiresAt <= now) this.rounds.delete(id);
    }
  }
}
