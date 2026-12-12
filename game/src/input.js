// Keyboard and pointer input: held-key movement, tool hotkeys, click-to-step
// and right-click chalk marks on the vault canvas.
const KEY_DIRECTIONS = {
  arrowup: { x: 0, y: -1 },
  w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
  s: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 },
  a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  d: { x: 1, y: 0 },
};

export function createInputController(canvas, handlers) {
  const heldDirections = [];
  const state = { sprintHeld: false };

  function currentDirection() {
    return heldDirections.length ? heldDirections[heldDirections.length - 1].dir : null;
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "shift") state.sprintHeld = true;
    const dir = KEY_DIRECTIONS[key];
    if (dir) {
      event.preventDefault();
      if (!heldDirections.some((entry) => entry.key === key)) heldDirections.push({ key, dir });
      handlers.onFirstInteraction();
      return;
    }
    if (event.repeat) return;
    if (key === "f") handlers.onFlare();
    else if (key === "c") handlers.onChalkAtPlayer();
    else if (key === "r") handlers.onRestart();
    else if (key === "enter" || key === " ") handlers.onConfirm();
  });

  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "shift") state.sprintHeld = false;
    const index = heldDirections.findIndex((entry) => entry.key === key);
    if (index >= 0) heldDirections.splice(index, 1);
  });

  function cellFromPointer(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    return handlers.cellAtCanvasPoint(px, py);
  }

  canvas.addEventListener("pointerdown", (event) => {
    handlers.onFirstInteraction();
    const cell = cellFromPointer(event);
    if (!cell) return;
    if (event.button === 2) handlers.onChalkAtCell(cell.x, cell.y);
    else handlers.onClickCell(cell.x, cell.y);
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  return { currentDirection, isSprintHeld: () => state.sprintHeld };
}
