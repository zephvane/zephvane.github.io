/* Crown & Gambit — Custom-Drawn Crisp SVG Staunton Chess Pieces
 * Ivory-Gold White pieces & Obsidian-Silver Black pieces with sculpted highlights & drop shadows.
 * Zero Unicode text glyphs, zero external assets, razor-sharp at any DPI.
 */
(function (root) {
  'use strict';

  function defs(isW, uid) {
    if (isW) {
      return '<defs>' +
        '<linearGradient id="g' + uid + '" x1="18%" y1="8%" x2="86%" y2="95%">' +
          '<stop offset="0%" stop-color="#fffdf6"/>' +
          '<stop offset="48%" stop-color="#f3e2bc"/>' +
          '<stop offset="100%" stop-color="#caa05a"/>' +
        '</linearGradient>' +
        '<linearGradient id="b' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#ffe7a8"/>' +
          '<stop offset="100%" stop-color="#9e6d24"/>' +
        '</linearGradient>' +
        '</defs>';
    }
    return '<defs>' +
      '<linearGradient id="g' + uid + '" x1="15%" y1="10%" x2="85%" y2="92%">' +
        '<stop offset="0%" stop-color="#4e5968"/>' +
        '<stop offset="42%" stop-color="#222832"/>' +
        '<stop offset="100%" stop-color="#0d1016"/>' +
      '</linearGradient>' +
      '<linearGradient id="b' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
        '<stop offset="0%" stop-color="#d8e2ee"/>' +
        '<stop offset="100%" stop-color="#6e7c8f"/>' +
      '</linearGradient>' +
      '</defs>';
  }

  var SHAPES = {
    k: function (f, s, a) {
      return '' +
        '<path d="M22.5 5v6M19.5 8h6" stroke="' + s + '" stroke-width="2.3" stroke-linecap="round"/>' +
        '<path d="M22.5 11.6c0 0 4.8-1.5 7.6 1.5 2.5 2.7 1.6 7.4-.9 10.6-1.2 1.6-2.4 2.7-2.7 4.3h-8c-.3-1.6-1.5-2.7-2.7-4.3-2.5-3.2-3.4-7.9-.9-10.6 2.8-3 7.6-1.5 7.6-1.5z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M22.5 13v13" stroke="' + a + '" stroke-width="1.2" opacity="0.75"/>' +
        '<path d="M13 28.5h19c1 0 1.4 1.3.7 2.2-.8 1-1.7 1.8-1.7 3.3H14c0-1.5-.9-2.3-1.7-3.3-.7-.9-.3-2.2.7-2.2z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<rect x="11" y="34" width="23" height="3.2" rx="1.4" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<rect x="9.5" y="37.2" width="26" height="3.6" rx="1.6" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>';
    },
    q: function (f, s, a) {
      return '' +
        '<circle cx="7.5" cy="13.5" r="2.2" fill="' + a + '" stroke="' + s + '" stroke-width="1.2"/>' +
        '<circle cx="14.5" cy="9.5" r="2.3" fill="' + a + '" stroke="' + s + '" stroke-width="1.2"/>' +
        '<circle cx="22.5" cy="7.5" r="2.5" fill="' + a + '" stroke="' + s + '" stroke-width="1.2"/>' +
        '<circle cx="30.5" cy="9.5" r="2.3" fill="' + a + '" stroke="' + s + '" stroke-width="1.2"/>' +
        '<circle cx="37.5" cy="13.5" r="2.2" fill="' + a + '" stroke="' + s + '" stroke-width="1.2"/>' +
        '<path d="M9 15.5l4.2 13.5h18.6l4.2-13.5-7 7.8-6.5-12.5-6.5 12.5z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M13 29h19c.9 0 1.4 1.2.8 2-.9 1.1-1.6 1.8-1.8 3H14c-.2-1.2-.9-1.9-1.8-3-.6-.8-.1-2 .8-2z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>' +
        '<rect x="11" y="34" width="23" height="3.2" rx="1.4" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<rect x="9.5" y="37.2" width="26" height="3.6" rx="1.6" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>';
    },
    r: function (f, s, a) {
      return '' +
        '<path d="M11 10h4.5v3.5h4.2V10h5.6v3.5h4.2V10H34v7.5l-3 2.5H14l-3-2.5V10z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M15 20h15l1.4 13.5H13.6L15 20z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M14.5 23h16M14.2 30.5h16.6" stroke="' + a + '" stroke-width="1.2" opacity="0.8"/>' +
        '<rect x="11.5" y="33.5" width="22" height="3.5" rx="1.4" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<rect x="9.5" y="37" width="26" height="3.8" rx="1.6" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>';
    },
    b: function (f, s, a) {
      return '' +
        '<circle cx="22.5" cy="7.5" r="2.6" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<path d="M22.5 10.2c-5.8 3.2-9 8.2-7.8 13.8.6 2.8 2 4.3 2.3 5.5h11c.3-1.2 1.7-2.7 2.3-5.5 1.2-5.6-2-10.6-7.8-13.8z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<path d="M19.2 18.8l6.6-5.2" stroke="' + s + '" stroke-width="1.9" stroke-linecap="round"/>' +
        '<path d="M17.5 24.5h10" stroke="' + a + '" stroke-width="1.4" stroke-linecap="round"/>' +
        '<path d="M14 29.5h17l1.2 4.2H12.8L14 29.5z" fill="' + a + '" stroke="' + s + '" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M10.5 37.2c3-2 7.5-2.6 12-1 4.5-1.6 9-1 12 1 .8.5.5 3.6-.8 3.6H11.3c-1.3 0-1.6-3.1-.8-3.6z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>';
    },
    n: function (f, s, a) {
      return '' +
        '<path d="M14.5 34.2c.2-5.2 2.4-8.8 5.4-11.2-1.8.4-4.2 1.3-6.2 2.2-1.7.8-3.3-.2-3.4-1.8-.1-1.9 1.6-4.2 3.2-6.2 1.9-2.4 3.4-4.5 4.2-6.7.4-1.1 1.6-2.3 2.5-2.8l1.6 2c2.2-.8 5.4-.4 7.7 1.8 3.6 3.5 5 9.8 4.2 18.5-.2 1.8-.7 3.6-1.2 4.2H14.5z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<circle cx="17.6" cy="15.8" r="1.3" fill="' + s + '"/>' +
        '<path d="M23.5 11.8c3.6 2.8 5.4 8.2 4.8 16.5" fill="none" stroke="' + a + '" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>' +
        '<rect x="11.5" y="34" width="22" height="3.2" rx="1.4" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<rect x="9.5" y="37.2" width="26" height="3.6" rx="1.6" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>';
    },
    p: function (f, s, a) {
      return '' +
        '<circle cx="22.5" cy="13.5" r="5.2" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>' +
        '<ellipse cx="22.5" cy="19.8" rx="6.2" ry="2.1" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<path d="M18.2 21.5h8.6c.8 4.8 2.4 9 4.7 12.5H13.5c2.3-3.5 3.9-7.7 4.7-12.5z" fill="' + f + '" stroke="' + s + '" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<rect x="11" y="34" width="23" height="3.2" rx="1.4" fill="' + a + '" stroke="' + s + '" stroke-width="1.3"/>' +
        '<rect x="9.5" y="37.2" width="26" height="3.6" rx="1.6" fill="' + f + '" stroke="' + s + '" stroke-width="1.6"/>';
    }
  };

  var cache = {};
  function getSVG(piece) {
    if (!piece) return '';
    if (cache[piece]) return cache[piece];
    var isW = piece === piece.toUpperCase();
    var type = piece.toLowerCase();
    var uid = piece + (isW ? 'W' : 'B');
    var fill = 'url(#g' + uid + ')';
    var accent = 'url(#b' + uid + ')';
    var stroke = isW ? '#4b3112' : '#c9d5e6';
    var svg = '<svg class="chess-svg ' + (isW ? 'piece-w' : 'piece-b') + '" viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      defs(isW, uid) + SHAPES[type](fill, stroke, accent) + '</svg>';
    cache[piece] = svg;
    return svg;
  }

  root.ChessPieces = { getSVG: getSVG };
})(typeof window !== 'undefined' ? window : globalThis);
