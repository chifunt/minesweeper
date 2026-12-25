/**
 * @module timer
 * Provides timer functionality for the game.
 */
import { GameState } from "./gameState.js";

/**
 * Writes the elapsed time to the timer display as mm:ss.
 * @param {number} elapsed - Elapsed time in milliseconds.
 */
function renderTime(elapsed) {
  const minutes = String(Math.floor(elapsed / 60000)).padStart(2, "0");
  const seconds = String(Math.floor((elapsed % 60000) / 1000)).padStart(2, "0");
  document.getElementById("timer").textContent = `${minutes}:${seconds}`;
}

/**
 * Starts the game timer and updates the display every second.
 */
export function startTimer() {
  stopTimer();
  GameState.startTime = Date.now();
  GameState.timerInterval = setInterval(() => {
    renderTime(Date.now() - GameState.startTime);
  }, 1000);
}

/**
 * Stops the game timer.
 */
export function stopTimer() {
  clearInterval(GameState.timerInterval);
  GameState.timerInterval = null;
}

/**
 * Stops the timer and resets the display to 00:00.
 */
export function resetTimer() {
  stopTimer();
  renderTime(0);
}
