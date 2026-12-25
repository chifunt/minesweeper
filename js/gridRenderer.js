/**
 * @module gridRenderer
 * Handles the rendering and updating of the game grid.
 */
import { GameState } from "./gameState.js";

/** Tile elements indexed as tiles[row][col], rebuilt on every render. */
let tiles = [];

/** Delay between each ring of a reveal ripple, and the cap so big openings stay snappy. */
const RIPPLE_STEP_MS = 22;
const RIPPLE_MAX_MS = 320;

/**
 * Returns the DOM element for a tile.
 * @param {number} row
 * @param {number} col
 * @returns {HTMLElement|undefined}
 */
export function getTile(row, col) {
  return tiles[row]?.[col];
}

/**
 * Calculates the optimal tile size (in pixels) for the given grid dimensions,
 * based on the space actually left over once the top UI is laid out.
 * The game screen must be visible when this is called.
 * @param {number} rows
 * @param {number} cols
 * @returns {number} Tile size in pixels.
 */
export function getTileSize(rows, cols) {
  const screen = document.getElementById("screen-game");
  const topUI = document.getElementById("top-ui");
  const style = getComputedStyle(screen);
  const gap = parseFloat(style.rowGap) || 0;
  const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const availableWidth = screen.clientWidth - padX;
  const availableHeight = screen.clientHeight - padY - topUI.offsetHeight - gap;
  const tileWidth = availableWidth / cols;
  const tileHeight = availableHeight / rows;
  return Math.max(8, Math.floor(Math.min(tileWidth, tileHeight)));
}

/**
 * Renders the grid of tiles in the DOM.
 * @param {number} rows - Number of rows.
 * @param {number} cols - Number of columns.
 */
export function renderGrid(rows, cols) {
  const gridContainer = document.getElementById("minesweeper-grid");
  gridContainer.innerHTML = "";
  tiles = [];

  for (let i = 0; i < rows; i++) {
    const row = [];
    for (let j = 0; j < cols; j++) {
      const tile = document.createElement("div");
      tile.classList.add("tile", "tile-hidden");
      tile.dataset.row = i.toString();
      tile.dataset.col = j.toString();
      gridContainer.appendChild(tile);
      row.push(tile);
    }
    tiles.push(row);
  }
  updateGrid();

  // Replay the board entrance animation.
  gridContainer.classList.remove("grid-enter");
  void gridContainer.offsetWidth;
  gridContainer.classList.add("grid-enter");
}

/**
 * Returns a stagger delay for a tile based on its distance from an origin tile.
 * @param {number} row
 * @param {number} col
 * @param {[number, number]|null} origin
 * @returns {number} Delay in milliseconds.
 */
export function rippleDelay(row, col, origin) {
  if (!origin) return 0;
  const distance = Math.max(Math.abs(row - origin[0]), Math.abs(col - origin[1]));
  return Math.min(distance * RIPPLE_STEP_MS, RIPPLE_MAX_MS);
}

/**
 * Updates the DOM for a single tile based on its state.
 * @param {number} row
 * @param {number} col
 * @param {boolean} [hit=false] - If true, indicates that this mine was the hit mine.
 * @param {number} [delay=0] - Animation delay (ms) so reveals ripple outwards.
 */
export function updateTileDOM(row, col, hit = false, delay = 0) {
  const { board } = GameState;
  const cell = board[row][col];
  const tile = getTile(row, col);
  if (!tile) return;

  tile.style.setProperty("--delay", `${delay}ms`);
  if (cell.revealed) {
    tile.classList.remove("tile-hidden", "tile-flagged", "tile-highlight");
    tile.classList.add("tile-revealed");
    tile.innerHTML = "";
    if (cell.mine) {
      tile.classList.add("tile-bomb");
      if (hit) tile.classList.add("tile-hit");
      tile.innerHTML = `<img src="assets/images/mine.png" alt="mine" draggable="false">`;
    } else if (cell.number > 0) {
      tile.classList.add("tile-number", `tile-number-${cell.number}`);
      tile.textContent = cell.number.toString();
    }
  } else {
    tile.classList.add("tile-hidden");
    tile.classList.remove("tile-revealed", "tile-number", "tile-bomb");
    if (cell.flagged) {
      tile.classList.add("tile-flagged");
      tile.innerHTML = `<img src="assets/images/flag.png" alt="flag" draggable="false">`;
    } else {
      tile.classList.remove("tile-flagged");
      tile.innerHTML = "";
    }
  }
}

/**
 * Updates the mine counter display in the UI.
 */
export function updateMineCounter() {
  const { board, minesCount, rows, cols } = GameState;
  let flagsPlaced = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].flagged) flagsPlaced++;
    }
  }
  document.getElementById("mine-counter").textContent = (minesCount - flagsPlaced).toString();
}

/**
 * Recalculates the grid layout (e.g., on window resize). Tile contents scale
 * with --tile-size, so the tiles themselves don't need re-rendering.
 */
export function updateGrid() {
  const gridContainer = document.getElementById("minesweeper-grid");
  const { rows, cols } = GameState;
  const tileSize = getTileSize(rows, cols);
  gridContainer.style.setProperty("--tile-size", `${tileSize}px`);
  gridContainer.style.gridTemplateRows = `repeat(${rows}, ${tileSize}px)`;
  gridContainer.style.gridTemplateColumns = `repeat(${cols}, ${tileSize}px)`;
}
