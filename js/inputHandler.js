/**
 * @module inputHandler
 * Handles user input on the Minesweeper grid (mouse, touch and keyboard).
 */
import { GameState } from "./gameState.js";
import { getTile, updateTileDOM, updateMineCounter, rippleDelay } from "./gridRenderer.js";
import { playSound } from "./sound.js";
import { floodFill, placeMines, calculateNumbers } from "./minefield.js";
import { startTimer, stopTimer } from "./timer.js";

/** How long a touch must be held to place a flag. */
const LONG_PRESS_MS = 400;

/**
 * The press currently in progress, if any.
 * @type {{pointerId: number, row: number|null, col: number|null, pointerType: string, timer: number|null, longPressed: boolean}|null}
 */
let press = null;

/**
 * Returns an array of valid neighbor coordinates for a given cell.
 * @param {number} row
 * @param {number} col
 * @returns {Array<[number, number]>}
 */
export function getNeighbors(row, col) {
  const neighbors = [];
  const { rows, cols } = GameState;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        neighbors.push([r, c]);
      }
    }
  }
  return neighbors;
}

/**
 * Attaches pointer listeners to the grid container. Called once; tiles are
 * handled by delegation so re-rendering the grid needs no re-binding.
 * @param {HTMLElement} grid
 */
export function initInput(grid) {
  grid.addEventListener("contextmenu", (e) => e.preventDefault());
  grid.addEventListener("pointerdown", handlePointerDown);
  grid.addEventListener("pointerover", handlePointerOver);
  grid.addEventListener("pointerleave", handlePointerLeave);
  grid.addEventListener("pointerup", handlePointerUp);
  // A release or cancel anywhere else abandons the press.
  document.addEventListener("pointerup", cancelPress);
  document.addEventListener("pointercancel", cancelPress);
}

/**
 * Returns [row, col] for the tile under a pointer event, or null.
 * @param {Event} e
 * @returns {[number, number]|null}
 */
function tileCoords(e) {
  const tile = e.target.closest?.(".tile");
  return tile ? [parseInt(tile.dataset.row, 10), parseInt(tile.dataset.col, 10)] : null;
}

/**
 * Removes every pressed-tile highlight.
 */
function clearHighlights() {
  document.querySelectorAll(".tile-highlight").forEach((tile) => tile.classList.remove("tile-highlight"));
}

/**
 * Shows which tiles a press would act on: the tile itself, or for a revealed
 * number, the neighbours a chord would open. Every hidden tile presses the same
 * way, so the highlight never hints at what is underneath.
 * @param {number} row
 * @param {number} col
 */
function highlightPress(row, col) {
  clearHighlights();
  const cell = GameState.board[row][col];
  if (cell.flagged) return;
  if (!cell.revealed) {
    getTile(row, col).classList.add("tile-highlight");
  } else if (cell.number > 0) {
    getNeighbors(row, col).forEach(([r, c]) => {
      if (!GameState.board[r][c].revealed && !GameState.board[r][c].flagged) {
        getTile(r, c).classList.add("tile-highlight");
      }
    });
  }
}

/**
 * Moves an in-progress mouse press to another tile (or off the grid with null).
 * @param {[number, number]|null} coords
 */
function followPress(coords) {
  press.row = coords ? coords[0] : null;
  press.col = coords ? coords[1] : null;
  if (coords) highlightPress(...coords);
  else clearHighlights();
}

/**
 * Abandons the current press without acting on it.
 */
export function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press = null;
  clearHighlights();
}

/**
 * Handles a pointer going down on the grid.
 * @param {PointerEvent} e
 */
function handlePointerDown(e) {
  const coords = tileCoords(e);
  if (!coords || GameState.gameOver) return;
  cancelPress();
  setCursor(null);

  // Right click (or Ctrl+click on a Mac) flags straight away.
  if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
    secondaryAction(...coords);
    return;
  }
  if (e.button !== 0) return;

  // Touch captures the pointer to the first tile; release it so the finger
  // lifting elsewhere is seen as leaving the tile.
  if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);

  press = { pointerId: e.pointerId, row: coords[0], col: coords[1], pointerType: e.pointerType, timer: null, longPressed: false };
  highlightPress(...coords);

  // Long-press flags hidden tiles; a slow tap on a number still chords.
  if (e.pointerType !== "mouse" && !GameState.board[coords[0]][coords[1]].revealed) {
    press.timer = setTimeout(() => {
      press.longPressed = true;
      clearHighlights();
      secondaryAction(...coords);
      navigator.vibrate?.(12);
    }, LONG_PRESS_MS);
  }
}

/**
 * Handles a pointer entering a tile: hover sound, and dragging a held press.
 * @param {PointerEvent} e
 */
function handlePointerOver(e) {
  if (GameState.gameOver) return;
  const coords = tileCoords(e);
  const tile = coords && getTile(...coords);
  const enteredNewTile = tile && tile !== e.relatedTarget?.closest?.(".tile");

  if (enteredNewTile && e.pointerType === "mouse" && tile.classList.contains("tile-hidden")) {
    playSound("tileHover");
  }
  if (!press || e.pointerId !== press.pointerId) return;
  // The button was let go somewhere we didn't hear about (e.g. another window).
  if (press.pointerType === "mouse" && !(e.buttons & 1)) return cancelPress();
  if (coords && coords[0] === press.row && coords[1] === press.col) return;
  // A mouse press follows the cursor like the classic game; a finger that
  // slides off its tile cancels, so a nudge never opens the wrong square.
  if (press.pointerType === "mouse") followPress(coords);
  else cancelPress();
}

/**
 * Handles a pointer leaving the board: a mouse press waits to come back,
 * any other press is abandoned.
 * @param {PointerEvent} e
 */
function handlePointerLeave(e) {
  if (!press || e.pointerId !== press.pointerId) return;
  if (press.pointerType === "mouse") followPress(null);
  else cancelPress();
}

/**
 * Handles a pointer being released over the grid.
 * @param {PointerEvent} e
 */
function handlePointerUp(e) {
  if (!press || e.pointerId !== press.pointerId) return;
  const { row, col, longPressed } = press;
  cancelPress();
  const coords = tileCoords(e);
  if (longPressed || !coords || coords[0] !== row || coords[1] !== col) return;
  primaryAction(row, col);
}

/**
 * Handles keyboard play: arrow keys move a cursor, Enter opens/chords, F flags.
 * @param {KeyboardEvent} e
 * @returns {boolean} Whether the key was used.
 */
export function handleGridKey(e) {
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const { rows, cols, cursor } = GameState;
  // Leave browser shortcuts (Cmd/Ctrl+F, Alt+Left, …) alone.
  if (e.metaKey || e.ctrlKey || e.altKey) return false;

  if (moves[e.key]) {
    // Arrow keys move play onto the grid, away from any focused button.
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    if (!cursor) {
      setCursor([Math.floor((rows - 1) / 2), Math.floor((cols - 1) / 2)]);
    } else {
      const [dr, dc] = moves[e.key];
      setCursor([
        Math.min(rows - 1, Math.max(0, cursor[0] + dr)),
        Math.min(cols - 1, Math.max(0, cursor[1] + dc)),
      ]);
    }
    return true;
  }
  if (!cursor || document.activeElement instanceof HTMLButtonElement) return false;
  if (e.key === "Enter") {
    primaryAction(...cursor);
    return true;
  }
  if (e.key === "f" || e.key === "F") {
    secondaryAction(...cursor);
    return true;
  }
  return false;
}

/**
 * Moves the keyboard cursor, or hides it when given null.
 * @param {[number, number]|null} coords
 */
function setCursor(coords) {
  if (GameState.cursor) getTile(...GameState.cursor)?.classList.remove("tile-cursor");
  GameState.cursor = coords;
  if (coords) getTile(...coords).classList.add("tile-cursor");
}

/**
 * Opens a hidden tile, or chords a revealed number.
 * @param {number} row
 * @param {number} col
 */
export function primaryAction(row, col) {
  if (GameState.gameOver || GameState.board[row][col].flagged) return;

  if (!GameState.firstClickDone) {
    // Place mines (avoiding the clicked cell and its neighbors), then calculate numbers.
    GameState.board = placeMines(GameState.board, GameState.minesCount, row, col);
    GameState.board = calculateNumbers(GameState.board);
    GameState.firstClickDone = true;
    startTimer();
  }
  if (GameState.board[row][col].revealed) {
    chordReveal(row, col);
  } else {
    revealTile(row, col);
  }
  updateMineCounter();
  checkWinCondition(row, col);
}

/**
 * Toggles a flag on a tile and refreshes the mine counter.
 * @param {number} row
 * @param {number} col
 */
export function secondaryAction(row, col) {
  toggleFlag(row, col);
  updateMineCounter();
}

/**
 * Reveals the tile at (row, col). For blank cells, a flood-fill is performed.
 * @param {number} row
 * @param {number} col
 * @param {[number, number]} [origin] - Where the reveal started, for the ripple.
 */
export function revealTile(row, col, origin = [row, col]) {
  const cell = GameState.board[row][col];
  if (GameState.gameOver || cell.flagged || cell.revealed) return;

  if (cell.mine) {
    cell.revealed = true;
    updateTileDOM(row, col, true);
    playSound("explosion");
    revealAllMines(row, col);
    stopTimer();
    GameState.gameOver = true;

    // Add lose classes to the reset button, mine counter, timer and board.
    document.getElementById("reset-button").classList.add("lose");
    document.getElementById("mine-counter").classList.add("lose");
    document.getElementById("timer").classList.add("lose");
    document.getElementById("minesweeper-grid").classList.add("grid-lost");
  } else if (cell.number > 0) {
    cell.revealed = true;
    updateTileDOM(row, col, false, rippleDelay(row, col, origin));
    playSound("tileReveal");
  } else {
    const revealedCells = floodFill(GameState.board, row, col);
    revealedCells.forEach(([r, c]) => updateTileDOM(r, c, false, rippleDelay(r, c, origin)));
    playSound("tileReveal");
  }
}

/**
 * If a revealed numbered tile has the same number of flagged neighbors,
 * reveal all adjacent non-flagged tiles.
 * @param {number} row
 * @param {number} col
 */
export function chordReveal(row, col) {
  const cell = GameState.board[row][col];
  if (cell.number === 0) return;
  const flaggedCount = getNeighbors(row, col).reduce(
    (acc, [r, c]) => acc + (GameState.board[r][c].flagged ? 1 : 0),
    0
  );
  if (flaggedCount === cell.number) {
    getNeighbors(row, col).forEach(([r, c]) => {
      if (!GameState.board[r][c].revealed && !GameState.board[r][c].flagged) {
        revealTile(r, c, [row, col]);
      }
    });
  }
}

/**
 * Toggles the flagged state on the tile at (row, col).
 * @param {number} row
 * @param {number} col
 */
export function toggleFlag(row, col) {
  if (GameState.gameOver || GameState.board[row][col].revealed) return;
  GameState.board[row][col].flagged = !GameState.board[row][col].flagged;
  updateTileDOM(row, col);
  playSound("flagPlace");
}

/**
 * Reveals all mines on the board when the game is lost, rippling out from the
 * mine that was hit. Correctly flagged mines remain flagged (and unrevealed),
 * while any unflagged mine is revealed. Incorrect flags are marked as misflags.
 * @param {number} hitRow
 * @param {number} hitCol
 */
export function revealAllMines(hitRow, hitCol) {
  const { board, rows, cols } = GameState;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].mine && !board[r][c].revealed && !board[r][c].flagged) {
        board[r][c].revealed = true;
        updateTileDOM(r, c, false, rippleDelay(r, c, [hitRow, hitCol]));
      } else if (board[r][c].flagged && !board[r][c].mine) {
        getTile(r, c).classList.add("tile-misflag");
      }
    }
  }
}

/**
 * Checks if the win condition is met (all non-mine cells revealed). On a win
 * the remaining mines are flagged, so the counter lands on zero.
 * @param {number} row - The last tile acted on, for the celebration ripple.
 * @param {number} col
 */
export function checkWinCondition(row, col) {
  if (GameState.gameOver) return;
  const { board, rows, cols } = GameState;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!board[r][c].mine && !board[r][c].revealed) return;
    }
  }

  GameState.gameOver = true;
  stopTimer();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = getTile(r, c);
      tile.style.setProperty("--win-delay", `${rippleDelay(r, c, [row, col])}ms`);
      if (board[r][c].mine && !board[r][c].flagged) {
        board[r][c].flagged = true;
        updateTileDOM(r, c, false, rippleDelay(r, c, [row, col]));
      }
    }
  }
  updateMineCounter();

  document.getElementById("reset-button").classList.add("win");
  document.getElementById("mine-counter").classList.add("win");
  document.getElementById("timer").classList.add("win");
  document.getElementById("minesweeper-grid").classList.add("grid-won");
  playSound("gameWon");
}
