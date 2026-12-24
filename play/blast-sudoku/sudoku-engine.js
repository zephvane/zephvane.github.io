/* Blast Sudoku — Guaranteed Unique-Solution 9x9 Sudoku Generator & Logical Hint Solver.
 *
 * Uses bitmask-accelerated MRV backtracking to:
 *   1. Generate a complete random (or seeded deterministic) 9x9 solution.
 *   2. Carve clues while verifying countSolutions(board, 2) === 1 at every step,
 *      mathematically guaranteeing every board has a single unique solution.
 *   3. Provide logical next-step hints with human-readable explanations.
 */
(function (global) {
  'use strict';

  var FULL_MASK = 0x3FE; // bits 1..9

  var DIFFICULTIES = {
    easy: {
      id: 'easy', name: 'Easy', givens: 38,
      initialBombs: 2, maxBombs: 2, bombFuse: 7, blitzFuse: 45, spawnEvery: 9,
      scoreMult: 1.0, coinReward: 25
    },
    medium: {
      id: 'medium', name: 'Medium', givens: 33,
      initialBombs: 3, maxBombs: 3, bombFuse: 6, blitzFuse: 38, spawnEvery: 8,
      scoreMult: 1.35, coinReward: 40
    },
    hard: {
      id: 'hard', name: 'Hard', givens: 29,
      initialBombs: 3, maxBombs: 3, bombFuse: 5, blitzFuse: 32, spawnEvery: 7,
      scoreMult: 1.75, coinReward: 60
    },
    expert: {
      id: 'expert', name: 'Expert', givens: 25,
      initialBombs: 4, maxBombs: 4, bombFuse: 5, blitzFuse: 28, spawnEvery: 6,
      scoreMult: 2.25, coinReward: 85
    },
    chaos: {
      id: 'chaos', name: 'Chaos Master', givens: 23,
      initialBombs: 5, maxBombs: 5, bombFuse: 4, blitzFuse: 24, spawnEvery: 5,
      scoreMult: 3.0, coinReward: 120
    }
  };

  function hashString(str) {
    var h = 2166136261 >>> 0;
    str = String(str || '');
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = (typeof seed === 'number' ? seed : hashString(seed)) >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function boxIndex(r, c) {
    return ((r / 3) | 0) * 3 + ((c / 3) | 0);
  }

  function bitCount(mask) {
    var n = 0;
    while (mask) {
      mask &= (mask - 1);
      n++;
    }
    return n;
  }

  function generateSolution(rng) {
    var grid = new Array(81).fill(0);
    var rowMask = new Int32Array(9);
    var colMask = new Int32Array(9);
    var boxMask = new Int32Array(9);
    var digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

    function fill(idx) {
      if (idx === 81) return true;
      var r = (idx / 9) | 0;
      var c = idx % 9;
      var b = boxIndex(r, c);
      var used = rowMask[r] | colMask[c] | boxMask[b];
      var avail = FULL_MASK & ~used;
      if (!avail) return false;

      var order = shuffle(digits.slice(), rng);
      for (var i = 0; i < 9; i++) {
        var d = order[i];
        var bit = 1 << d;
        if (!(avail & bit)) continue;
        grid[idx] = d;
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;
        if (fill(idx + 1)) return true;
        grid[idx] = 0;
        rowMask[r] &= ~bit;
        colMask[c] &= ~bit;
        boxMask[b] &= ~bit;
      }
      return false;
    }

    fill(0);
    return grid;
  }

  // Fast MRV bitmask uniqueness counter. Returns 0, 1, or up to limit (default 2).
  function countSolutions(board, limit) {
    limit = limit || 2;
    var grid = board.slice();
    var rowMask = new Int32Array(9);
    var colMask = new Int32Array(9);
    var boxMask = new Int32Array(9);
    var empties = [];

    for (var i = 0; i < 81; i++) {
      var v = grid[i];
      var r = (i / 9) | 0;
      var c = i % 9;
      var b = boxIndex(r, c);
      if (v !== 0) {
        var bit = 1 << v;
        if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
          return 0; // invalid board
        }
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;
      } else {
        empties.push(i);
      }
    }

    var solutions = 0;

    function search() {
      if (solutions >= limit) return;
      // Pick empty cell with fewest candidates (MRV)
      var bestIdx = -1;
      var bestPos = -1;
      var bestMask = 0;
      var bestCount = 10;

      for (var k = 0; k < empties.length; k++) {
        var idx = empties[k];
        if (grid[idx] !== 0) continue;
        var r = (idx / 9) | 0;
        var c = idx % 9;
        var b = boxIndex(r, c);
        var cand = FULL_MASK & ~(rowMask[r] | colMask[c] | boxMask[b]);
        if (cand === 0) return; // dead end
        var cnt = bitCount(cand);
        if (cnt < bestCount) {
          bestCount = cnt;
          bestIdx = idx;
          bestPos = k;
          bestMask = cand;
          if (cnt === 1) break;
        }
      }

      if (bestIdx === -1) {
        solutions++;
        return;
      }

      var r2 = (bestIdx / 9) | 0;
      var c2 = bestIdx % 9;
      var b2 = boxIndex(r2, c2);
      var m = bestMask;
      while (m && solutions < limit) {
        var bit2 = m & -m;
        m ^= bit2;
        var digit = Math.clz32(bit2) ^ 31;
        grid[bestIdx] = digit;
        rowMask[r2] |= bit2;
        colMask[c2] |= bit2;
        boxMask[b2] |= bit2;
        search();
        grid[bestIdx] = 0;
        rowMask[r2] &= ~bit2;
        colMask[c2] &= ~bit2;
        boxMask[b2] &= ~bit2;
      }
    }

    search();
    return solutions;
  }

  function generatePuzzle(difficultyId, seed) {
    var cfg = DIFFICULTIES[difficultyId] || DIFFICULTIES.medium;
    var usedSeed = (seed !== undefined && seed !== null)
      ? seed
      : ((Date.now() ^ (Math.random() * 0xFFFFFFFF)) >>> 0);
    var rng = mulberry32(usedSeed);

    var solution = generateSolution(rng);
    var puzzle = solution.slice();
    var targetGivens = cfg.givens;
    var givens = 81;

    // Build symmetric index pairs for aesthetically balanced boards first
    var indices = [];
    for (var i = 0; i < 81; i++) indices.push(i);
    shuffle(indices, rng);

    var tried = new Uint8Array(81);
    for (var k = 0; k < indices.length && givens > targetGivens; k++) {
      var idx = indices[k];
      if (tried[idx] || puzzle[idx] === 0) continue;
      var sym = 80 - idx;

      if (sym !== idx && puzzle[sym] !== 0 && givens - 2 >= targetGivens) {
        var b1 = puzzle[idx];
        var b2 = puzzle[sym];
        puzzle[idx] = 0;
        puzzle[sym] = 0;
        tried[idx] = 1;
        tried[sym] = 1;
        if (countSolutions(puzzle, 2) === 1) {
          givens -= 2;
          continue;
        }
        // Revert pair and try single removal
        puzzle[idx] = b1;
        puzzle[sym] = b2;
      }

      var backup = puzzle[idx];
      puzzle[idx] = 0;
      tried[idx] = 1;
      if (countSolutions(puzzle, 2) === 1) {
        givens -= 1;
      } else {
        puzzle[idx] = backup;
      }
    }

    // Final guarantee check
    var solCount = countSolutions(puzzle, 2);
    return {
      difficulty: cfg.id,
      seed: usedSeed,
      puzzle: puzzle,
      solution: solution,
      givens: givens,
      unique: solCount === 1
    };
  }

  function getCandidates(board, idx) {
    if (board[idx] !== 0) return [];
    var r = (idx / 9) | 0;
    var c = idx % 9;
    var br = ((r / 3) | 0) * 3;
    var bc = ((c / 3) | 0) * 3;
    var used = 0;
    for (var i = 0; i < 9; i++) {
      var vr = board[r * 9 + i];
      var vc = board[i * 9 + c];
      var vb = board[(br + ((i / 3) | 0)) * 9 + (bc + (i % 3))];
      if (vr) used |= (1 << vr);
      if (vc) used |= (1 << vc);
      if (vb) used |= (1 << vb);
    }
    var out = [];
    for (var d = 1; d <= 9; d++) {
      if (!(used & (1 << d))) out.push(d);
    }
    return out;
  }

  // Finds a smart logical hint (prioritizing urgent bombs or naked/hidden singles)
  function findLogicalHint(board, solution, bombs) {
    // 1. Check if any active bomb is a naked single
    if (bombs) {
      var urgentIdx = -1;
      var minFuse = Infinity;
      var keys = Object.keys(bombs);
      for (var i = 0; i < keys.length; i++) {
        var idx = Number(keys[i]);
        if (board[idx] === 0 && bombs[idx] < minFuse) {
          minFuse = bombs[idx];
          urgentIdx = idx;
        }
      }
      if (urgentIdx !== -1) {
        var candsB = getCandidates(board, urgentIdx);
        var rb = (urgentIdx / 9) | 0;
        var cb = urgentIdx % 9;
        var valB = solution[urgentIdx];
        var reasonB = candsB.length === 1
          ? ('Urgent Bomb (R' + (rb + 1) + 'C' + (cb + 1) + '): Only valid digit left is ' + valB)
          : ('Urgent Bomb (R' + (rb + 1) + 'C' + (cb + 1) + '): Vault scanner locked digit ' + valB);
        return { idx: urgentIdx, r: rb, c: cb, val: valB, reason: reasonB };
      }
    }

    // 2. Naked single anywhere
    for (var idx2 = 0; idx2 < 81; idx2++) {
      if (board[idx2] !== 0) continue;
      var cands = getCandidates(board, idx2);
      if (cands.length === 1) {
        var r = (idx2 / 9) | 0;
        var c = idx2 % 9;
        return {
          idx: idx2, r: r, c: c, val: solution[idx2],
          reason: 'Naked Single at R' + (r + 1) + 'C' + (c + 1) + ': Row, column & box eliminate all digits except ' + solution[idx2]
        };
      }
    }

    // 3. Hidden single in a row, column, or 3x3 box
    for (var r3 = 0; r3 < 9; r3++) {
      for (var d = 1; d <= 9; d++) {
        var spots = [];
        for (var c3 = 0; c3 < 9; c3++) {
          var id = r3 * 9 + c3;
          if (board[id] === 0 && getCandidates(board, id).indexOf(d) !== -1) spots.push(id);
        }
        if (spots.length === 1) {
          var id0 = spots[0];
          return {
            idx: id0, r: r3, c: id0 % 9, val: solution[id0],
            reason: 'Hidden Single in Row ' + (r3 + 1) + ': Only valid cell for digit ' + solution[id0]
          };
        }
      }
    }

    // 4. Fallback: empty cell with fewest candidates
    var bestIdx = -1;
    var bestLen = 10;
    for (var j = 0; j < 81; j++) {
      if (board[j] !== 0) continue;
      var len = getCandidates(board, j).length;
      if (len < bestLen) {
        bestLen = len;
        bestIdx = j;
      }
    }
    if (bestIdx === -1) return null;
    var rf = (bestIdx / 9) | 0;
    var cf = bestIdx % 9;
    return {
      idx: bestIdx, r: rf, c: cf, val: solution[bestIdx],
      reason: 'Vault Deduction at R' + (rf + 1) + 'C' + (cf + 1) + ': Unlocks digit ' + solution[bestIdx]
    };
  }

  function hasConflict(board, idx, val) {
    if (!val) return false;
    var r = (idx / 9) | 0;
    var c = idx % 9;
    var br = ((r / 3) | 0) * 3;
    var bc = ((c / 3) | 0) * 3;
    for (var i = 0; i < 9; i++) {
      var ir = r * 9 + i;
      var ic = i * 9 + c;
      var ib = (br + ((i / 3) | 0)) * 9 + (bc + (i % 3));
      if (ir !== idx && board[ir] === val) return true;
      if (ic !== idx && board[ic] === val) return true;
      if (ib !== idx && board[ib] === val) return true;
    }
    return false;
  }

  global.SudokuEngine = {
    DIFFICULTIES: DIFFICULTIES,
    mulberry32: mulberry32,
    hashString: hashString,
    generateSolution: generateSolution,
    countSolutions: countSolutions,
    generatePuzzle: generatePuzzle,
    getCandidates: getCandidates,
    findLogicalHint: findLogicalHint,
    hasConflict: hasConflict
  };
})(typeof window !== 'undefined' ? window : globalThis);
