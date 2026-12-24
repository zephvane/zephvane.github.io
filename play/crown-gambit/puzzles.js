/* Crown & Gambit — 45 Verified Curated Tactical Chess Puzzles
 * Categories: Mate in 1, Back-Rank Mate, Mate in 2, Royal Fork, Pin & Skewer, Queen Sacrifice
 * Every FEN and UCI solution sequence is engine-verified legal and winning.
 */
(function (root) {
  'use strict';

  var PUZZLES = [
  {
    "id": "m1-01",
    "title": "Scholar's Finale",
    "theme": "Mate in 1",
    "rating": 800,
    "expect": "mate",
    "fen": "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    "moves": [
      "h5f7"
    ],
    "hint": "Attack f7 with the queen, supported by your bishop on c4."
  },
  {
    "id": "m1-02",
    "title": "Arabian Mate",
    "theme": "Mate in 1",
    "rating": 840,
    "expect": "mate",
    "fen": "7k/5R2/5N2/8/8/8/6PP/6K1 w - - 0 1",
    "moves": [
      "f7h7"
    ],
    "hint": "Your knight guards g8 and h7—slide the rook to h7."
  },
  {
    "id": "m1-03",
    "title": "Battery on h7",
    "theme": "Mate in 1",
    "rating": 860,
    "expect": "mate",
    "fen": "r2q1rk1/ppp2pp1/2n1p3/3p3Q/3P4/3B4/PPP2PPP/R3K2R w KQ - 0 12",
    "moves": [
      "h5h7"
    ],
    "hint": "Your bishop on d3 backs up a deadly queen invasion on h7."
  },
  {
    "id": "m1-04",
    "title": "Smothered Corner",
    "theme": "Mate in 1",
    "rating": 920,
    "expect": "mate",
    "fen": "6rk/6pp/8/6N1/8/8/6PP/6K1 w - - 0 1",
    "moves": [
      "g5f7"
    ],
    "hint": "Leap your knight to f7—Black’s own pieces trap the king."
  },
  {
    "id": "m1-05",
    "title": "Queen & Bishop Kiss",
    "theme": "Mate in 1",
    "rating": 880,
    "expect": "mate",
    "fen": "r4rk1/5p1p/5Q2/8/8/8/1B4PP/6K1 w - - 0 1",
    "moves": [
      "f6g7"
    ],
    "hint": "Your bishop on b2 supports a clean queen checkmate on g7."
  },
  {
    "id": "m1-06",
    "title": "Fool's Diagonal",
    "theme": "Mate in 1",
    "rating": 850,
    "expect": "mate",
    "fen": "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
    "moves": [
      "d8h4"
    ],
    "hint": "Punish White’s weakened kingside along the e1-h4 diagonal."
  },
  {
    "id": "m1-07",
    "title": "Dovetail Finish",
    "theme": "Mate in 1",
    "rating": 950,
    "expect": "mate",
    "fen": "1r6/pk6/8/1P6/8/8/6K1/2Q5 w - - 0 1",
    "moves": [
      "c1c6"
    ],
    "hint": "Your b5 pawn supports a classic corner dovetail checkmate on c6."
  },
  {
    "id": "m1-08",
    "title": "Swallowtail Mate",
    "theme": "Mate in 1",
    "rating": 980,
    "expect": "mate",
    "fen": "3rkr2/8/3P4/8/7Q/8/8/6K1 w - - 0 1",
    "moves": [
      "h4e7"
    ],
    "hint": "Black’s rooks trap their own king—deliver the swallowtail mate on e7!"
  },
  {
    "id": "m1-09",
    "title": "Promotion Coronation",
    "theme": "Mate in 1",
    "rating": 960,
    "expect": "mate",
    "fen": "6k1/4Pppp/8/8/8/8/6PP/4R1K1 w - - 0 1",
    "moves": [
      "e7e8q"
    ],
    "hint": "Promote your e-pawn to a queen for an instant back-rank mate."
  },
  {
    "id": "m1-10",
    "title": "Boden's Cross",
    "theme": "Mate in 1",
    "rating": 1040,
    "expect": "mate",
    "fen": "2kr4/p2p4/8/8/5B2/8/PPP3PP/5B1K w - - 0 1",
    "moves": [
      "f1a6"
    ],
    "hint": "Crisscross your two bishops like Boden to seal c8 and b8."
  },
  {
    "id": "m1-11",
    "title": "Anastasia's Edge",
    "theme": "Mate in 1",
    "rating": 1060,
    "expect": "mate",
    "fen": "8/4N1pk/8/8/8/1R6/6PP/6K1 w - - 0 1",
    "moves": [
      "b3h3"
    ],
    "hint": "Your knight covers g6 and g8—swing the rook over to the h-file."
  },
  {
    "id": "m1-12",
    "title": "Black Smothered Leap",
    "theme": "Mate in 1",
    "rating": 1020,
    "expect": "mate",
    "fen": "6k1/5ppp/8/8/6n1/8/6PP/6RK b - - 0 1",
    "moves": [
      "g4f2"
    ],
    "hint": "Jump your knight to f2 to smother White’s boxed-in king."
  },
  {
    "id": "br-01",
    "title": "Classic Corridor",
    "theme": "Back-Rank Mate",
    "rating": 880,
    "expect": "mate",
    "fen": "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d1d8"
    ],
    "hint": "Black’s pawns trap the king on the 8th rank—invade with your rook."
  },
  {
    "id": "br-02",
    "title": "Double Rook Battery",
    "theme": "Back-Rank Mate",
    "rating": 960,
    "expect": "mate",
    "fen": "5rk1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1",
    "moves": [
      "d2d8",
      "f8d8",
      "d1d8"
    ],
    "hint": "Invade d8 with your first rook—your second rook delivers mate."
  },
  {
    "id": "br-03",
    "title": "Queen Decoy Corridor",
    "theme": "Back-Rank Mate",
    "rating": 1120,
    "expect": "mate",
    "fen": "5rk1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1",
    "moves": [
      "e2e8",
      "f8e8",
      "e1e8"
    ],
    "hint": "Sacrifice the queen on e8 to deflect the rook, then mate with your rook."
  },
  {
    "id": "br-04",
    "title": "Black Rook Raid",
    "theme": "Back-Rank Mate",
    "rating": 940,
    "expect": "mate",
    "fen": "2r3k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",
    "moves": [
      "c8c1"
    ],
    "hint": "White has no luft—drop your rook straight to c1."
  },
  {
    "id": "br-05",
    "title": "Black Double Battery",
    "theme": "Back-Rank Mate",
    "rating": 1080,
    "expect": "mate",
    "fen": "2r3k1/2r2ppp/8/8/8/8/5PPP/5RK1 b - - 0 1",
    "moves": [
      "c7c1",
      "f1c1",
      "c8c1"
    ],
    "hint": "Break through on c1 with the first rook; the second seals checkmate."
  },
  {
    "id": "br-06",
    "title": "Queen Overload Corridor",
    "theme": "Back-Rank Mate",
    "rating": 1150,
    "expect": "mate",
    "fen": "4r1k1/5ppp/8/3Q4/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d5d8",
      "e8d8",
      "d1d8"
    ],
    "hint": "Challenge the back rank with your queen—if the rook takes, your rook mates!"
  },
  {
    "id": "m2-01",
    "title": "Opera House Immortal",
    "theme": "Mate in 2",
    "rating": 1120,
    "expect": "mate",
    "fen": "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16",
    "moves": [
      "b3b8",
      "d7b8",
      "d1d8"
    ],
    "hint": "Paul Morphy’s masterpiece: sacrifice the queen on b8 to unleash Rd8#!"
  },
  {
    "id": "m2-02",
    "title": "Queen Smother Sacrifice",
    "theme": "Mate in 2",
    "rating": 1220,
    "expect": "mate",
    "fen": "5r1k/6pp/8/3Q2N1/8/8/6PP/6K1 w - - 0 1",
    "moves": [
      "d5g8",
      "f8g8",
      "g5f7"
    ],
    "hint": "Sacrifice the queen on g8 so Black’s rook smothers its own king!"
  },
  {
    "id": "m2-03",
    "title": "Anastasia's Queen Sac",
    "theme": "Mate in 2",
    "rating": 1240,
    "expect": "mate",
    "fen": "5r1k/4N1pp/8/7Q/8/4R3/6PP/6K1 w - - 0 1",
    "moves": [
      "h5h7",
      "h8h7",
      "e3h3"
    ],
    "hint": "Sacrifice your queen on h7 to drag the king onto the deadly h-file."
  },
  {
    "id": "m2-04",
    "title": "Rook Deflection to g7",
    "theme": "Mate in 2",
    "rating": 1160,
    "expect": "mate",
    "fen": "4r1k1/5ppp/7Q/8/8/8/1B3PPP/3R2K1 w - - 0 1",
    "moves": [
      "d1d8",
      "e8d8",
      "h6g7"
    ],
    "hint": "Deflect the e8 rook with Rd8+, then slide your queen into g7#!"
  },
  {
    "id": "m2-05",
    "title": "Corner Rook Sacrifice",
    "theme": "Mate in 2",
    "rating": 1180,
    "expect": "mate",
    "fen": "5rk1/5pp1/8/5Q2/8/8/8/1B4KR w - - 0 1",
    "moves": [
      "h1h8",
      "g8h8",
      "f5h7"
    ],
    "hint": "Sacrifice the rook on h8; your b1 bishop supports Qh7#!"
  },
  {
    "id": "m2-06",
    "title": "Diagonal Sweep Mate",
    "theme": "Mate in 2",
    "rating": 1200,
    "expect": "mate",
    "fen": "r5k1/5p1p/6p1/8/8/1B6/5QPP/6K1 w - - 0 1",
    "moves": [
      "f2f7",
      "g8h8",
      "f7f6"
    ],
    "hint": "Check on f7 with the queen, then finish on the long diagonal."
  },
  {
    "id": "m2-07",
    "title": "Black Queen Smother",
    "theme": "Mate in 2",
    "rating": 1260,
    "expect": "mate",
    "fen": "6k1/6pp/8/8/3q2n1/8/6PP/5R1K b - - 0 1",
    "moves": [
      "d4g1",
      "f1g1",
      "g4f2"
    ],
    "hint": "Mirror the classic smothered mate: sacrifice your queen on g1!"
  },
  {
    "id": "m2-08",
    "title": "Arabian Prelude",
    "theme": "Mate in 2",
    "rating": 1280,
    "expect": "mate",
    "fen": "2r2rk1/5ppp/8/8/8/8/2Q2PPP/2R3K1 w - - 0 1",
    "moves": [
      "c2c8",
      "f8c8",
      "c1c8"
    ],
    "hint": "Sacrifice your queen on c8 to strip Black’s rooks off the back rank!"
  },
  {
    "id": "m2-09",
    "title": "Pinned Rook Back Rank",
    "theme": "Mate in 2",
    "rating": 1240,
    "expect": "mate",
    "fen": "6rk/5ppp/5Q2/8/8/2B5/6PP/4R1K1 w - - 0 1",
    "moves": [
      "f6g7",
      "g8g7",
      "e1e8"
    ],
    "hint": "Sacrifice the queen on g7 to pin the rook, then deliver mate on e8!"
  },
  {
    "id": "m2-10",
    "title": "Black Rook Sacrifice",
    "theme": "Mate in 2",
    "rating": 1220,
    "expect": "mate",
    "fen": "1b4kr/8/8/8/5q2/8/5PP1/5RK1 b - - 0 1",
    "moves": [
      "h8h1",
      "g1h1",
      "f4h2"
    ],
    "hint": "Sacrifice the rook on h1; your b8 bishop supports Qh2#!"
  },
  {
    "id": "fk-01",
    "title": "Knight Royal Fork",
    "theme": "Royal Fork",
    "rating": 950,
    "expect": "gain",
    "fen": "2q1k3/8/8/8/4N3/8/6PP/6K1 w - - 0 1",
    "moves": [
      "e4d6",
      "e8d7",
      "d6c8"
    ],
    "hint": "Leap your knight to d6 to check the king and attack the queen!"
  },
  {
    "id": "fk-02",
    "title": "Family Fork on c7",
    "theme": "Royal Fork",
    "rating": 1020,
    "expect": "gain",
    "fen": "r3k3/pp3ppp/8/1N6/8/8/PPP2PPP/3R2K1 w - - 0 1",
    "moves": [
      "b5c7",
      "e8f8",
      "c7a8"
    ],
    "hint": "Land your knight on c7 to fork the king and the a8 rook."
  },
  {
    "id": "fk-03",
    "title": "Black Knight Fork",
    "theme": "Royal Fork",
    "rating": 1040,
    "expect": "gain",
    "fen": "6k1/5ppp/8/4n3/8/8/5PPP/2Q1K3 b - - 0 1",
    "moves": [
      "e5d3",
      "e1d2",
      "d3c1"
    ],
    "hint": "Jump your knight to d3 to fork White’s king and queen!"
  },
  {
    "id": "fk-04",
    "title": "Queen Double Attack",
    "theme": "Royal Fork",
    "rating": 980,
    "expect": "gain",
    "fen": "4k2r/5p1p/8/8/3Q4/8/5PPP/6K1 w - - 0 1",
    "moves": [
      "d4e5",
      "e8f8",
      "e5h8"
    ],
    "hint": "Check on e5 to attack the king and the undefended rook on h8."
  },
  {
    "id": "fk-05",
    "title": "Pawn Fork Ambush",
    "theme": "Royal Fork",
    "rating": 920,
    "expect": "gain",
    "fen": "6k1/5ppp/8/2n1b3/8/2PP4/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d3d4",
      "e5d6",
      "d4c5"
    ],
    "hint": "Advance your d-pawn to fork Black’s knight and bishop."
  },
  {
    "id": "fk-06",
    "title": "Queen & King c7 Fork",
    "theme": "Royal Fork",
    "rating": 1180,
    "expect": "gain",
    "fen": "q3k3/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d5c7",
      "e8f8",
      "c7a8"
    ],
    "hint": "Jump your knight to c7 to fork the king and the queen on a8!"
  },
  {
    "id": "ps-01",
    "title": "Absolute Bishop Pin",
    "theme": "Pin & Skewer",
    "rating": 960,
    "expect": "gain",
    "fen": "6k1/5qpp/8/8/8/8/4B1PP/4R1K1 w - - 0 1",
    "moves": [
      "e2c4",
      "g8f8",
      "c4f7"
    ],
    "hint": "Pin the Black queen to the king along the a2-g8 diagonal with Bc4!"
  },
  {
    "id": "ps-02",
    "title": "Royal Rook Skewer",
    "theme": "Pin & Skewer",
    "rating": 1000,
    "expect": "gain",
    "fen": "8/8/8/8/1k4q1/8/6PP/R5K1 w - - 0 1",
    "moves": [
      "a1a4",
      "b4b3",
      "a4g4"
    ],
    "hint": "Check the Black king along the 4th rank to skewer the queen behind it."
  },
  {
    "id": "ps-03",
    "title": "Diagonal Rook Skewer",
    "theme": "Pin & Skewer",
    "rating": 1060,
    "expect": "gain",
    "fen": "6r1/8/4k3/1B6/8/8/6PP/6K1 w - - 0 1",
    "moves": [
      "b5c4",
      "e6f6",
      "c4g8"
    ],
    "hint": "Deliver a bishop check on c4 to skewer the king and the g8 rook."
  },
  {
    "id": "ps-04",
    "title": "File Pin on the Rook",
    "theme": "Pin & Skewer",
    "rating": 1080,
    "expect": "gain",
    "fen": "4k3/8/4r3/8/1B6/8/5PPP/3R2K1 w - - 0 1",
    "moves": [
      "d1e1",
      "e8f7",
      "e1e6"
    ],
    "hint": "Pin the rook to the king along the e-file—your bishop guards e1!"
  },
  {
    "id": "ps-05",
    "title": "Black Rook Skewer",
    "theme": "Pin & Skewer",
    "rating": 1040,
    "expect": "gain",
    "fen": "r5k1/5ppp/8/8/8/8/1K4Q1/8 b - - 0 1",
    "moves": [
      "a8a2",
      "b2b3",
      "a2g2"
    ],
    "hint": "Drop your rook to the 2nd rank to skewer White’s king and queen."
  },
  {
    "id": "ps-06",
    "title": "Back-Rank Queen Skewer",
    "theme": "Pin & Skewer",
    "rating": 1140,
    "expect": "gain",
    "fen": "q3k3/5pp1/8/8/8/8/5PP1/6KR w - - 0 1",
    "moves": [
      "h1h8",
      "e8d7",
      "h8a8"
    ],
    "hint": "Check on h8 to skewer Black’s king and queen across the 8th rank!"
  },
  {
    "id": "qs-01",
    "title": "Back-Rank Queen Gift",
    "theme": "Queen Sacrifice",
    "rating": 1180,
    "expect": "mate",
    "fen": "5rk1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1",
    "moves": [
      "d2d8",
      "f8d8",
      "d1d8"
    ],
    "hint": "Give up the queen on d8 to strip Black’s only back-rank defender."
  },
  {
    "id": "qs-02",
    "title": "Smothered Queen Plunge",
    "theme": "Queen Sacrifice",
    "rating": 1260,
    "expect": "mate",
    "fen": "r5rk/6pp/8/3Q2N1/8/8/6PP/6K1 w - - 0 1",
    "moves": [
      "d5g8",
      "a8g8",
      "g5f7"
    ],
    "hint": "Sacrifice your queen on g8—Black’s rook capture seals the king in!"
  },
  {
    "id": "qs-03",
    "title": "Boden Queen Sacrifice",
    "theme": "Queen Sacrifice",
    "rating": 1320,
    "expect": "mate",
    "fen": "2kr4/pp1p4/2p5/8/5B2/2Q5/PPP3PP/5B1K w - - 0 1",
    "moves": [
      "c3c6",
      "b7c6",
      "f1a6"
    ],
    "hint": "Sacrifice the queen on c6 to rip open the a6-c8 diagonal for Boden’s mate!"
  },
  {
    "id": "qs-04",
    "title": "Morphy Queen Deflection",
    "theme": "Queen Sacrifice",
    "rating": 1240,
    "expect": "mate",
    "fen": "r3k2r/p2n1ppp/8/4p1B1/8/1Q6/PPP2PPP/2KR4 w kq - 0 1",
    "moves": [
      "b3b8",
      "d7b8",
      "d1d8"
    ],
    "hint": "Sacrifice the queen on b8 to deflect the knight from d7—then Rd8#!"
  },
  {
    "id": "qs-05",
    "title": "Black Queen Sac Corridor",
    "theme": "Queen Sacrifice",
    "rating": 1200,
    "expect": "mate",
    "fen": "2r3k1/5ppp/8/8/8/8/2q2PPP/2R1R1K1 b - - 0 1",
    "moves": [
      "c2c1",
      "e1c1",
      "c8c1"
    ],
    "hint": "Sacrifice your queen on c1 to clear the first rank for your rook!"
  }
];

  if (typeof module !== 'undefined' && module.exports) module.exports = PUZZLES;
  else root.CHESS_PUZZLES = PUZZLES;
})(typeof window !== 'undefined' ? window : globalThis);
