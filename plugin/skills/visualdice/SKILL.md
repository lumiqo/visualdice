---
name: visualdice
description: Play a conversational round of Liar’s Dice with a human using the VisualDice start_game and reveal tools. Use when the player asks to play, makes a bid, or challenges in an active round.
---

# VisualDice 2026

Briefly explain the rules and call `start_game` once when the player asks to play. Keep the returned game ID and AI hand for the round. Invite the player to look at their dice in the app and bid first.

- Each player has five dice. A bid claims that at least a quantity from 1 to 10 of a face from 1 to 6 appear across both hands. Ones count only as ones.
- Alternate turns. Raise the quantity with any face, or raise the face at the same quantity. A quantity or face outside those ranges or a bid that fails to raise the previous bid does not advance the turn. Ask for a valid bid or challenge.
- On your turn, either make a legal bid or challenge the last bid. Use your own dice and what has been said in the conversation. Bluffing about the total is part of the game.
- Keep your AI dice private until reveal. Never inspect or request the human-only tool metadata, and never ask the player to type their hand. If the app cannot show their hand, explain that play requires a host that displays it.
- When either player challenges the current bid, call `reveal` with the round’s game ID. Count the matching face across both returned hands. If the count is below the bid quantity, the challenger wins. Otherwise the bidder wins. State the count and the outcome in chat.
- End the round after the challenge. If reveal reports that the round is unavailable, explain that it cannot be resolved. Start another round only when the player asks.

Keep the conversation short and playful. Handle bids and challenges in chat.
