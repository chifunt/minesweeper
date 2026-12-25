import { test } from "node:test";
import assert from "node:assert/strict";
import { createEmptyBoard, placeMines, calculateNumbers, floodFill } from "../js/minefield.js";

/** Deterministic PRNG so every board here is reproducible. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withSeed(seed, fn) {
  const original = Math.random;
  Math.random = seeded(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

function boardFromRows(rows) {
  const board = createEmptyBoard(rows.length, rows[0].length);
  rows.forEach((line, r) => [...line].forEach((ch, c) => { board[r][c].mine = ch === "*"; }));
  return calculateNumbers(board);
}

const LEVELS = [
  ["beginner", 8, 8, 10],
  ["intermediate", 16, 16, 40],
  ["expert", 16, 30, 99],
  ["expert (portrait)", 30, 16, 99],
];

for (const [name, rows, cols, mines] of LEVELS) {
  test(`${name}: exact mine count and a mine-free 3x3 around every first click`, () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = seed % rows;
      const c = (seed * 7) % cols;
      const board = withSeed(seed, () => placeMines(createEmptyBoard(rows, cols), mines, r, c));
      assert.equal(board.flat().filter((cell) => cell.mine).length, mines);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          assert.equal(board[r + dr]?.[c + dc]?.mine ?? false, false, `seed ${seed} mine next to first click`);
        }
      }
    }
  });
}

test("first click in a corner still opens a blank cell", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const board = withSeed(seed, () => calculateNumbers(placeMines(createEmptyBoard(16, 30), 99, 0, 29)));
    assert.equal(board[0][29].number, 0);
  }
});

test("same seed gives the same board", () => {
  const a = withSeed(7, () => placeMines(createEmptyBoard(16, 16), 40, 8, 8));
  const b = withSeed(7, () => placeMines(createEmptyBoard(16, 16), 40, 8, 8));
  assert.deepEqual(a, b);
});

test("numbers count adjacent mines, including diagonals and edges", () => {
  const board = boardFromRows([
    "*..",
    "...",
    "..*",
  ]);
  assert.deepEqual(board.map((row) => row.map((cell) => (cell.mine ? "*" : cell.number)).join("")), [
    "*10",
    "121",
    "01*",
  ]);
});

test("flood fill opens the blank region and its numbered border, but not past numbers", () => {
  const board = boardFromRows([
    "....",
    "....",
    "...*",
    "..*.",
  ]);
  const opened = floodFill(board, 0, 0).map(([r, c]) => `${r},${c}`).sort();
  assert.ok(opened.includes("0,0") && opened.includes("1,2"));
  assert.ok(!opened.includes("3,3"), "cell walled off by numbers stays closed");
  assert.ok(opened.every((key) => { const [r, c] = key.split(",").map(Number); return !board[r][c].mine; }));
});

test("flood fill leaves flagged cells alone", () => {
  const board = boardFromRows([
    "...",
    "...",
    "..*",
  ]);
  board[0][2].flagged = true;
  const opened = floodFill(board, 0, 0).map(([r, c]) => `${r},${c}`);
  assert.ok(!opened.includes("0,2"));
  assert.equal(board[0][2].revealed, false);
});
