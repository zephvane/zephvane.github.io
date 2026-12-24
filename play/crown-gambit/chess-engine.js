/* Crown & Gambit — 100% Legal Chess Rules Engine + 4-Level Offline AI
 * Zero dependencies. Works in browser (window.ChessEngine) and Node (module.exports).
 */
(function (root) {
  'use strict';

  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var FILES = 'abcdefgh';
  var RANKS = '87654321';

  var PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

  // Piece-square tables (White perspective, index 0 = a8, 63 = h1)
  var PST = {
    p: [
       0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
       5,  5, 10, 27, 27, 10,  5,  5,
       0,  0,  0, 24, 24,  0,  0,  0,
       5, -5,-10,  0,  0,-10, -5,  5,
       5, 10, 10,-22,-22, 10, 10,  5,
       0,  0,  0,  0,  0,  0,  0,  0
    ],
    n: [
     -50,-40,-30,-30,-30,-30,-40,-50,
     -40,-20,  0,  0,  0,  0,-20,-40,
     -30,  0, 12, 16, 16, 12,  0,-30,
     -30,  5, 16, 22, 22, 16,  5,-30,
     -30,  0, 16, 22, 22, 16,  0,-30,
     -30,  5, 12, 16, 16, 12,  5,-30,
     -40,-20,  0,  5,  5,  0,-20,-40,
     -50,-40,-30,-30,-30,-30,-40,-50
    ],
    b: [
     -20,-10,-10,-10,-10,-10,-10,-20,
     -10,  0,  0,  0,  0,  0,  0,-10,
     -10,  0,  8, 12, 12,  8,  0,-10,
     -10,  6,  8, 14, 14,  8,  6,-10,
     -10,  0, 12, 14, 14, 12,  0,-10,
     -10, 10, 10, 10, 10, 10, 10,-10,
     -10,  6,  0,  0,  0,  0,  6,-10,
     -20,-10,-10,-10,-10,-10,-10,-20
    ],
    r: [
       0,  0,  0,  2,  2,  0,  0,  0,
       5, 10, 10, 10, 10, 10, 10,  5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
       0,  0,  0,  6,  6,  0,  0,  0
    ],
    q: [
     -20,-10,-10, -5, -5,-10,-10,-20,
     -10,  0,  0,  0,  0,  0,  0,-10,
     -10,  0,  5,  5,  5,  5,  0,-10,
      -5,  0,  5,  6,  6,  5,  0, -5,
       0,  0,  5,  6,  6,  5,  0, -5,
     -10,  5,  5,  5,  5,  5,  0,-10,
     -10,  0,  5,  0,  0,  0,  0,-10,
     -20,-10,-10, -5, -5,-10,-10,-20
    ],
    k: [
     -30,-40,-40,-50,-50,-40,-40,-30,
     -30,-40,-40,-50,-50,-40,-40,-30,
     -30,-40,-40,-50,-50,-40,-40,-30,
     -30,-40,-40,-50,-50,-40,-40,-30,
     -20,-30,-30,-40,-40,-30,-30,-20,
     -10,-20,-20,-20,-20,-20,-20,-10,
      20, 20,  0,  0,  0,  0, 20, 20,
      20, 30, 10,  0,  0, 10, 30, 20
    ]
  };

  function isWhite(p) { return p && p === p.toUpperCase(); }
  function isBlack(p) { return p && p === p.toLowerCase(); }
  function pieceColor(p) { return !p ? null : (p === p.toUpperCase() ? 'w' : 'b'); }
  function opp(c) { return c === 'w' ? 'b' : 'w'; }

  function sqToAlgebraic(sq) {
    return FILES[sq & 7] + RANKS[sq >> 3];
  }
  function algebraicToSq(str) {
    if (!str || str.length < 2) return -1;
    var f = FILES.indexOf(str[0]);
    var r = RANKS.indexOf(str[1]);
    if (f < 0 || r < 0) return -1;
    return (r << 3) | f;
  }

  function positionKey(state) {
    return state.board.map(function (p) { return p || '.'; }).join('') +
      ' ' + state.turn + ' ' + state.castling + ' ' + (state.ep >= 0 ? state.ep : '-');
  }

  function parseFEN(fen) {
    fen = (fen || START_FEN).trim();
    var parts = fen.split(/\s+/);
    var rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('Invalid FEN rows: ' + fen);
    var board = new Array(64).fill(null);
    for (var r = 0; r < 8; r++) {
      var c = 0;
      for (var i = 0; i < rows[r].length; i++) {
        var ch = rows[r][i];
        if (ch >= '1' && ch <= '8') {
          c += parseInt(ch, 10);
        } else {
          if (c > 7) throw new Error('Invalid FEN file overflow: ' + fen);
          board[(r << 3) | c] = ch;
          c++;
        }
      }
      if (c !== 8) throw new Error('Invalid FEN rank length: ' + fen);
    }
    var turn = parts[1] === 'b' ? 'b' : 'w';
    var castling = parts[2] && parts[2] !== '-' ? parts[2] : '';
    var ep = parts[3] && parts[3] !== '-' ? algebraicToSq(parts[3]) : -1;
    var halfmove = parseInt(parts[4] || '0', 10) || 0;
    var fullmove = parseInt(parts[5] || '1', 10) || 1;
    var st = {
      board: board,
      turn: turn,
      castling: castling,
      ep: ep,
      halfmove: halfmove,
      fullmove: fullmove,
      history: [],
      captured: { w: [], b: [] },
      positionCounts: {}
    };
    st.positionCounts[positionKey(st)] = 1;
    return st;
  }

  function toFEN(state) {
    var rows = [];
    for (var r = 0; r < 8; r++) {
      var empty = 0, s = '';
      for (var c = 0; c < 8; c++) {
        var p = state.board[(r << 3) | c];
        if (!p) { empty++; }
        else { if (empty) { s += empty; empty = 0; } s += p; }
      }
      if (empty) s += empty;
      rows.push(s);
    }
    return rows.join('/') + ' ' + state.turn + ' ' + (state.castling || '-') + ' ' +
      (state.ep >= 0 ? sqToAlgebraic(state.ep) : '-') + ' ' + state.halfmove + ' ' + state.fullmove;
  }

  function cloneState(state) {
    var counts = {};
    for (var k in state.positionCounts) counts[k] = state.positionCounts[k];
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: state.castling,
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      history: state.history.slice(),
      captured: { w: state.captured.w.slice(), b: state.captured.b.slice() },
      positionCounts: counts
    };
  }

  function findKing(board, color) {
    var target = color === 'w' ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (board[i] === target) return i;
    return -1;
  }

  var KNIGHT_D = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  var KING_D   = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  var BISHOP_D = [[-1,-1],[-1,1],[1,-1],[1,1]];
  var ROOK_D   = [[-1,0],[1,0],[0,-1],[0,1]];
  var QUEEN_D  = BISHOP_D.concat(ROOK_D);

  function isSquareAttacked(board, sq, byColor) {
    var r = sq >> 3, c = sq & 7;
    // Pawns
    var pawn = byColor === 'w' ? 'P' : 'p';
    var pr = byColor === 'w' ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      if (c > 0 && board[(pr << 3) | (c - 1)] === pawn) return true;
      if (c < 7 && board[(pr << 3) | (c + 1)] === pawn) return true;
    }
    // Knights
    var knight = byColor === 'w' ? 'N' : 'n';
    for (var i = 0; i < 8; i++) {
      var nr = r + KNIGHT_D[i][0], nc = c + KNIGHT_D[i][1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[(nr << 3) | nc] === knight) return true;
    }
    // King
    var king = byColor === 'w' ? 'K' : 'k';
    for (var i = 0; i < 8; i++) {
      var kr = r + KING_D[i][0], kc = c + KING_D[i][1];
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8 && board[(kr << 3) | kc] === king) return true;
    }
    // Bishop / Queen
    var bishop = byColor === 'w' ? 'B' : 'b';
    var queen = byColor === 'w' ? 'Q' : 'q';
    for (var i = 0; i < 4; i++) {
      var dr = BISHOP_D[i][0], dc = BISHOP_D[i][1];
      var tr = r + dr, tc = c + dc;
      while (tr >= 0 && tr < 8 && tc >= 0 && tc < 8) {
        var p = board[(tr << 3) | tc];
        if (p) { if (p === bishop || p === queen) return true; break; }
        tr += dr; tc += dc;
      }
    }
    // Rook / Queen
    var rook = byColor === 'w' ? 'R' : 'r';
    for (var i = 0; i < 4; i++) {
      var dr = ROOK_D[i][0], dc = ROOK_D[i][1];
      var tr = r + dr, tc = c + dc;
      while (tr >= 0 && tr < 8 && tc >= 0 && tc < 8) {
        var p = board[(tr << 3) | tc];
        if (p) { if (p === rook || p === queen) return true; break; }
        tr += dr; tc += dc;
      }
    }
    return false;
  }

  function isInCheck(board, color) {
    var kSq = findKing(board, color);
    if (kSq < 0) return false;
    return isSquareAttacked(board, kSq, opp(color));
  }

  function generatePseudoMoves(state, capturesOnly) {
    var moves = [];
    var b = state.board;
    var turn = state.turn;
    var enemy = opp(turn);

    for (var sq = 0; sq < 64; sq++) {
      var p = b[sq];
      if (!p || pieceColor(p) !== turn) continue;
      var r = sq >> 3, c = sq & 7;
      var type = p.toLowerCase();

      if (type === 'p') {
        var dir = turn === 'w' ? -1 : 1;
        var startRank = turn === 'w' ? 6 : 1;
        var promoRank = turn === 'w' ? 0 : 7;
        var nr = r + dir;

        if (!capturesOnly && nr >= 0 && nr < 8) {
          var fwd = (nr << 3) | c;
          if (!b[fwd]) {
            if (nr === promoRank) {
              ['q', 'r', 'b', 'n'].forEach(function (pr) {
                moves.push({ from: sq, to: fwd, piece: p, promo: turn === 'w' ? pr.toUpperCase() : pr });
              });
            } else {
              moves.push({ from: sq, to: fwd, piece: p });
              if (r === startRank) {
                var fwd2 = ((r + dir * 2) << 3) | c;
                if (!b[fwd2]) moves.push({ from: sq, to: fwd2, piece: p, doublePush: true });
              }
            }
          }
        }
        // Captures + En Passant
        for (var dc = -1; dc <= 1; dc += 2) {
          var nc = c + dc;
          if (nc < 0 || nc > 7 || nr < 0 || nr > 7) continue;
          var target = (nr << 3) | nc;
          var tp = b[target];
          if (tp && pieceColor(tp) === enemy) {
            if (nr === promoRank) {
              ['q', 'r', 'b', 'n'].forEach(function (pr) {
                moves.push({ from: sq, to: target, piece: p, captured: tp, promo: turn === 'w' ? pr.toUpperCase() : pr });
              });
            } else {
              moves.push({ from: sq, to: target, piece: p, captured: tp });
            }
          } else if (target === state.ep) {
            var epCapSq = (r << 3) | nc;
            moves.push({ from: sq, to: target, piece: p, captured: b[epCapSq], ep: true });
          }
        }
      } else if (type === 'n') {
        for (var i = 0; i < 8; i++) {
          var nr = r + KNIGHT_D[i][0], nc = c + KNIGHT_D[i][1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          var t = (nr << 3) | nc, tp = b[t];
          if (!tp) { if (!capturesOnly) moves.push({ from: sq, to: t, piece: p }); }
          else if (pieceColor(tp) === enemy) moves.push({ from: sq, to: t, piece: p, captured: tp });
        }
      } else if (type === 'b' || type === 'r' || type === 'q') {
        var dirs = type === 'b' ? BISHOP_D : (type === 'r' ? ROOK_D : QUEEN_D);
        for (var i = 0; i < dirs.length; i++) {
          var dr = dirs[i][0], dc = dirs[i][1];
          var tr = r + dr, tc = c + dc;
          while (tr >= 0 && tr < 8 && tc >= 0 && tc < 8) {
            var t = (tr << 3) | tc, tp = b[t];
            if (!tp) {
              if (!capturesOnly) moves.push({ from: sq, to: t, piece: p });
            } else {
              if (pieceColor(tp) === enemy) moves.push({ from: sq, to: t, piece: p, captured: tp });
              break;
            }
            tr += dr; tc += dc;
          }
        }
      } else if (type === 'k') {
        for (var i = 0; i < 8; i++) {
          var nr = r + KING_D[i][0], nc = c + KING_D[i][1];
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          var t = (nr << 3) | nc, tp = b[t];
          if (!tp) { if (!capturesOnly) moves.push({ from: sq, to: t, piece: p }); }
          else if (pieceColor(tp) === enemy) moves.push({ from: sq, to: t, piece: p, captured: tp });
        }
        // Castling
        if (!capturesOnly && !isSquareAttacked(b, sq, enemy)) {
          if (turn === 'w' && sq === 60) {
            if (state.castling.indexOf('K') >= 0 && !b[61] && !b[62] && b[63] === 'R' &&
                !isSquareAttacked(b, 61, 'b') && !isSquareAttacked(b, 62, 'b')) {
              moves.push({ from: 60, to: 62, piece: 'K', castle: 'K' });
            }
            if (state.castling.indexOf('Q') >= 0 && !b[59] && !b[58] && !b[57] && b[56] === 'R' &&
                !isSquareAttacked(b, 59, 'b') && !isSquareAttacked(b, 58, 'b')) {
              moves.push({ from: 60, to: 58, piece: 'K', castle: 'Q' });
            }
          } else if (turn === 'b' && sq === 4) {
            if (state.castling.indexOf('k') >= 0 && !b[5] && !b[6] && b[7] === 'r' &&
                !isSquareAttacked(b, 5, 'w') && !isSquareAttacked(b, 6, 'w')) {
              moves.push({ from: 4, to: 6, piece: 'k', castle: 'k' });
            }
            if (state.castling.indexOf('q') >= 0 && !b[3] && !b[2] && !b[1] && b[0] === 'r' &&
                !isSquareAttacked(b, 3, 'w') && !isSquareAttacked(b, 2, 'w')) {
              moves.push({ from: 4, to: 2, piece: 'k', castle: 'q' });
            }
          }
        }
      }
    }
    return moves;
  }

  function applyMoveFast(state, m) {
    var b = state.board.slice();
    var p = m.piece;
    b[m.from] = null;
    b[m.to] = m.promo || p;
    if (m.ep) {
      var capSq = ((m.from >> 3) << 3) | (m.to & 7);
      b[capSq] = null;
    }
    if (m.castle === 'K') { b[63] = null; b[61] = 'R'; }
    else if (m.castle === 'Q') { b[56] = null; b[59] = 'R'; }
    else if (m.castle === 'k') { b[7] = null; b[5] = 'r'; }
    else if (m.castle === 'q') { b[0] = null; b[3] = 'r'; }

    var castling = state.castling;
    if (castling) {
      if (m.from === 60 || m.to === 60) castling = castling.replace(/[KQ]/g, '');
      if (m.from === 4 || m.to === 4) castling = castling.replace(/[kq]/g, '');
      if (m.from === 63 || m.to === 63) castling = castling.replace('K', '');
      if (m.from === 56 || m.to === 56) castling = castling.replace('Q', '');
      if (m.from === 7 || m.to === 7) castling = castling.replace('k', '');
      if (m.from === 0 || m.to === 0) castling = castling.replace('q', '');
    }

    var ep = -1;
    if (m.doublePush) ep = (m.from + m.to) >> 1;

    return {
      board: b,
      turn: opp(state.turn),
      castling: castling,
      ep: ep,
      halfmove: (p.toLowerCase() === 'p' || m.captured) ? 0 : state.halfmove + 1,
      fullmove: state.turn === 'b' ? state.fullmove + 1 : state.fullmove,
      history: state.history,
      captured: state.captured,
      positionCounts: state.positionCounts
    };
  }

  function generateLegalMoves(state, capturesOnly) {
    var pseudo = generatePseudoMoves(state, capturesOnly);
    var legal = [];
    for (var i = 0; i < pseudo.length; i++) {
      var next = applyMoveFast(state, pseudo[i]);
      if (!isInCheck(next.board, state.turn)) legal.push(pseudo[i]);
    }
    return legal;
  }

  function moveToSAN(state, m, legalMoves) {
    if (m.castle === 'K' || m.castle === 'k') return 'O-O';
    if (m.castle === 'Q' || m.castle === 'q') return 'O-O-O';
    var type = m.piece.toLowerCase();
    var san = '';
    if (type === 'p') {
      if (m.captured) san += FILES[m.from & 7] + 'x';
      san += sqToAlgebraic(m.to);
      if (m.promo) san += '=' + m.promo.toUpperCase();
    } else {
      san += type.toUpperCase();
      // Disambiguation
      var same = (legalMoves || generateLegalMoves(state)).filter(function (o) {
        return o !== m && o.from !== m.from && o.to === m.to && o.piece === m.piece;
      });
      if (same.length > 0) {
        var sameFile = same.some(function (o) { return (o.from & 7) === (m.from & 7); });
        var sameRank = same.some(function (o) { return (o.from >> 3) === (m.from >> 3); });
        if (!sameFile) san += FILES[m.from & 7];
        else if (!sameRank) san += RANKS[m.from >> 3];
        else san += sqToAlgebraic(m.from);
      }
      if (m.captured) san += 'x';
      san += sqToAlgebraic(m.to);
    }
    var next = applyMoveFast(state, m);
    if (isInCheck(next.board, next.turn)) {
      var oppMoves = generateLegalMoves(next);
      san += oppMoves.length === 0 ? '#' : '+';
    }
    return san;
  }

  function makeMove(state, m) {
    var legal = generateLegalMoves(state);
    var san = moveToSAN(state, m, legal);
    var next = applyMoveFast(state, m);
    var captured = { w: state.captured.w.slice(), b: state.captured.b.slice() };
    if (m.captured) {
      captured[state.turn].push(m.captured);
    }
    var counts = {};
    for (var k in state.positionCounts) counts[k] = state.positionCounts[k];
    var key = positionKey(next);
    counts[key] = (counts[key] || 0) + 1;

    var rec = {
      from: m.from, to: m.to, piece: m.piece,
      captured: m.captured || null, promo: m.promo || null,
      castle: m.castle || null, ep: !!m.ep,
      san: san, uci: moveToUci(m),
      fenBefore: toFEN(state)
    };
    next.history = state.history.concat([rec]);
    next.captured = captured;
    next.positionCounts = counts;
    return next;
  }

  function moveToUci(m) {
    return sqToAlgebraic(m.from) + sqToAlgebraic(m.to) + (m.promo ? m.promo.toLowerCase() : '');
  }

  function uciToMove(state, uci) {
    if (!uci || uci.length < 4) return null;
    var from = algebraicToSq(uci.slice(0, 2));
    var to = algebraicToSq(uci.slice(2, 4));
    var promo = uci.length >= 5 ? uci[4].toLowerCase() : null;
    var legal = generateLegalMoves(state);
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      if (m.from === from && m.to === to) {
        if (!promo && !m.promo) return m;
        if (promo && m.promo && m.promo.toLowerCase() === promo) return m;
      }
    }
    return null;
  }

  function isInsufficientMaterial(board) {
    var pieces = [];
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (p && p.toLowerCase() !== 'k') pieces.push({ p: p.toLowerCase(), c: pieceColor(p), sq: i });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && (pieces[0].p === 'n' || pieces[0].p === 'b')) return true;
    if (pieces.length === 2 && pieces[0].p === 'b' && pieces[1].p === 'b' && pieces[0].c !== pieces[1].c) {
      var sqColor = function (sq) { return ((sq >> 3) + (sq & 7)) & 1; };
      if (sqColor(pieces[0].sq) === sqColor(pieces[1].sq)) return true;
    }
    return false;
  }

  function getStatus(state) {
    var legal = generateLegalMoves(state);
    var inCheck = isInCheck(state.board, state.turn);
    if (legal.length === 0) {
      if (inCheck) return { over: true, type: 'checkmate', winner: opp(state.turn), inCheck: true };
      return { over: true, type: 'stalemate', winner: null, inCheck: false };
    }
    if (state.halfmove >= 100) return { over: true, type: 'draw_50', winner: null, inCheck: inCheck };
    if (isInsufficientMaterial(state.board)) return { over: true, type: 'draw_insufficient', winner: null, inCheck: inCheck };
    var key = positionKey(state);
    if ((state.positionCounts[key] || 0) >= 3) return { over: true, type: 'draw_repetition', winner: null, inCheck: inCheck };
    return { over: false, type: inCheck ? 'check' : 'playing', winner: null, inCheck: inCheck };
  }

  function materialBalance(board) {
    var w = 0, bl = 0;
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p) continue;
      var t = p.toLowerCase();
      if (t === 'k') continue;
      var v = Math.round(PIECE_VAL[t] / 100);
      if (isWhite(p)) w += v; else bl += v;
    }
    return { w: w, b: bl, diff: w - bl };
  }

  // ---------------- Evaluation & Alpha-Beta AI ----------------
  function evaluate(state) {
    var b = state.board;
    var score = 0;
    for (var sq = 0; sq < 64; sq++) {
      var p = b[sq];
      if (!p) continue;
      var t = p.toLowerCase();
      var val = PIECE_VAL[t];
      if (isWhite(p)) {
        score += val + PST[t][sq];
      } else {
        var mirror = ((7 - (sq >> 3)) << 3) | (sq & 7);
        score -= (val + PST[t][mirror]);
      }
    }
    return state.turn === 'w' ? score : -score;
  }

  function orderMoves(moves) {
    return moves.sort(function (a, b) {
      var sa = (a.captured ? PIECE_VAL[a.captured.toLowerCase()] * 10 - PIECE_VAL[a.piece.toLowerCase()] : 0) + (a.promo ? 800 : 0);
      var sb = (b.captured ? PIECE_VAL[b.captured.toLowerCase()] * 10 - PIECE_VAL[b.piece.toLowerCase()] : 0) + (b.promo ? 800 : 0);
      return sb - sa;
    });
  }

  function quiescence(state, alpha, beta, qDepth, deadline) {
    var standPat = evaluate(state);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0 || Date.now() > deadline) return alpha;

    var caps = orderMoves(generateLegalMoves(state, true));
    for (var i = 0; i < caps.length; i++) {
      var next = applyMoveFast(state, caps[i]);
      var score = -quiescence(next, -beta, -alpha, qDepth - 1, deadline);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(state, depth, alpha, beta, useQ, deadline) {
    if (Date.now() > deadline) return evaluate(state);
    var legal = generateLegalMoves(state);
    if (legal.length === 0) {
      if (isInCheck(state.board, state.turn)) return -30000 - depth;
      return 0;
    }
    if (depth <= 0) {
      return useQ ? quiescence(state, alpha, beta, 3, deadline) : evaluate(state);
    }
    orderMoves(legal);
    var best = -Infinity;
    for (var i = 0; i < legal.length; i++) {
      var next = applyMoveFast(state, legal[i]);
      var score = -negamax(next, depth - 1, -beta, -alpha, useQ, deadline);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  function chooseAIMove(state, level) {
    var legal = generateLegalMoves(state);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    var depth = level === 'grandmaster' ? 4 : (level === 'strategist' ? 3 : (level === 'club' ? 2 : 1));
    var useQ = level === 'grandmaster';
    var budget = level === 'grandmaster' ? 520 : (level === 'strategist' ? 320 : 180);
    var deadline = Date.now() + budget;

    orderMoves(legal);
    var scored = [];
    var bestScore = -Infinity;

    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      var next = applyMoveFast(state, m);
      var sc = -negamax(next, depth - 1, -Infinity, Infinity, useQ, deadline);
      if (level === 'novice') {
        // Add friendly human-like noise so beginners can win
        sc += (Math.random() - 0.5) * 260;
      } else if (level === 'club') {
        sc += (Math.random() - 0.5) * 45;
      } else {
        sc += (Math.random() - 0.5) * 8;
      }
      scored.push({ move: m, score: sc });
      if (sc > bestScore) bestScore = sc;
      if (Date.now() > deadline && i >= 3) break;
    }

    scored.sort(function (a, b) { return b.score - a.score; });
    return scored[0].move;
  }

  function getBestHintMove(state) {
    return chooseAIMove(state, 'strategist');
  }

  var api = {
    START_FEN: START_FEN,
    FILES: FILES,
    RANKS: RANKS,
    PIECE_VAL: PIECE_VAL,
    isWhite: isWhite,
    isBlack: isBlack,
    pieceColor: pieceColor,
    opp: opp,
    sqToAlgebraic: sqToAlgebraic,
    algebraicToSq: algebraicToSq,
    parseFEN: parseFEN,
    toFEN: toFEN,
    cloneState: cloneState,
    findKing: findKing,
    isSquareAttacked: isSquareAttacked,
    isInCheck: isInCheck,
    generateLegalMoves: generateLegalMoves,
    makeMove: makeMove,
    moveToUci: moveToUci,
    uciToMove: uciToMove,
    moveToSAN: moveToSAN,
    getStatus: getStatus,
    materialBalance: materialBalance,
    evaluate: evaluate,
    chooseAIMove: chooseAIMove,
    getBestHintMove: getBestHintMove
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChessEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
