import { App } from "@modelcontextprotocol/ext-apps";

const result = document.querySelector("#result")!;
const svgNamespace = "http://www.w3.org/2000/svg";
const faces = [
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];

function isHand(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 5 &&
    value.every((die) => Number.isInteger(die) && die >= 1 && die <= 6);
}

function renderHand(title: string, dice: number[], player: "human" | "ai") {
  const section = document.createElement("section");
  section.className = player;
  const heading = document.createElement("h2");
  heading.textContent = title;
  const hand = document.createElement("div");
  hand.className = "hand";
  for (const value of dice) {
    const die = document.createElementNS(svgNamespace, "svg");
    die.setAttribute("viewBox", "0 0 36 36");
    die.setAttribute("role", "img");
    die.setAttribute("aria-label", `Die showing ${value}`);
    for (const position of faces[value - 1]) {
      const pip = document.createElementNS(svgNamespace, "circle");
      pip.setAttribute("cx", String(9 + 9 * (position % 3)));
      pip.setAttribute("cy", String(9 + 9 * Math.floor(position / 3)));
      pip.setAttribute("r", "2.6");
      pip.setAttribute("fill", "currentColor");
      die.append(pip);
    }
    hand.append(die);
  }
  section.append(heading, hand);
  return section;
}

function showStatus(text: string) {
  const message = document.createElement("p");
  message.textContent = text;
  result.replaceChildren(message);
}

const app = new App({ name: "VisualDice 2026", version: "1.0.0" });
app.ontoolresult = ({ isError, structuredContent, _meta }) => {
  if (isError) {
    showStatus("This round is unavailable.");
    return;
  }
  const revealed = structuredContent as { human_dice?: unknown; ai_dice?: unknown } | undefined;
  const revealedHuman = revealed?.human_dice;
  const revealedAi = revealed?.ai_dice;
  if (isHand(revealedHuman) && isHand(revealedAi)) {
    result.replaceChildren(
      renderHand("Your dice", revealedHuman, "human"),
      renderHand("AI dice", revealedAi, "ai"),
    );
    return;
  }

  const privateHand = (_meta?.visualdice as { human_dice?: unknown } | undefined)?.human_dice;
  if (isHand(privateHand)) {
    result.replaceChildren(renderHand("Your dice", privateHand, "human"));
  } else {
    showStatus("Your dice are unavailable in this host.");
  }
};

function applySafeArea() {
  const insets = app.getHostContext()?.safeAreaInsets;
  for (const side of ["top", "right", "bottom", "left"] as const) {
    document.body.style.setProperty(`padding-${side}`, `${insets?.[side] ?? 0}px`);
  }
}

app.onhostcontextchanged = applySafeArea;
void app.connect().then(applySafeArea).catch(() => showStatus("Could not connect to the game host."));
