/**
 * @module gameController
 * Orchestrates the overall game flow.
 */
import { GameState } from "./gameState.js";
import { createEmptyBoard } from "./minefield.js";
import { showScreen } from "./screens.js";
import { renderGrid, updateGrid } from "./gridRenderer.js";
import { initInput, handleGridKey, cancelPress } from "./inputHandler.js";
import { resetTimer } from "./timer.js";

/**
 * Returns whether the game screen is the one currently shown.
 * @returns {boolean}
 */
function isGameScreenVisible() {
  return document.getElementById("screen-game").style.display === "flex";
}

/**
 * Initializes the game by setting up event listeners.
 */
export function initGame() {
  document.addEventListener("startGame", (e) => {
    GameState.currentDifficulty = e.detail;
    startNewGame();
  });

  document.getElementById("reset-button").addEventListener("click", () => {
    if (GameState.currentDifficulty) startNewGame();
  });

  initInput(document.getElementById("minesweeper-grid"));

  document.addEventListener("keydown", (e) => {
    if (!isGameScreenVisible() || (e.repeat && e.code === "Space")) return;
    if (e.code === "Space" && !(e.metaKey || e.ctrlKey || e.altKey)) {
      // A focused button already responds to Space by itself.
      if (document.activeElement instanceof HTMLButtonElement) return;
      e.preventDefault();
      document.getElementById("reset-button").click();
    } else if (handleGridKey(e)) {
      e.preventDefault();
    }
  });

  window.addEventListener("resize", () => {
    if (GameState.board && isGameScreenVisible()) {
      updateGrid();
    }
  });
}

/**
 * Starts a new game with the current difficulty.
 */
function startNewGame() {
  let { rows, cols, mines } = GameState.currentDifficulty;
  // Stand wide boards upright on portrait screens so the tiles stay tappable.
  if (cols > rows && window.innerHeight > window.innerWidth) {
    [rows, cols] = [cols, rows];
  }

  // A press held across a reset must not land on the new board.
  cancelPress();
  // The clock starts on the first reveal, not when the board appears.
  resetTimer();
  document.getElementById("reset-button").classList.remove("win", "lose");
  document.getElementById("mine-counter").classList.remove("win", "lose");
  document.getElementById("timer").classList.remove("win", "lose");
  document.getElementById("minesweeper-grid").classList.remove("grid-won", "grid-lost");
  document.getElementById("mine-counter").textContent = mines.toString();

  GameState.rows = rows;
  GameState.cols = cols;
  GameState.minesCount = mines;
  GameState.firstClickDone = false;
  GameState.gameOver = false;
  GameState.cursor = null;
  GameState.board = createEmptyBoard(rows, cols);

  // Show the screen first so the grid can be sized to the space it really has.
  showScreen("screen-game");
  renderGrid(rows, cols);
}
