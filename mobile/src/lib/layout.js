// Printed lines rebuilt from Apple Vision fragments (D-114).
//
// Vision returns each run of text as a separate fragment with four corner
// points, and on a receipt it reads the label column top to bottom and THEN
// the price column, so "SUBTOTAL" and "95.54" arrive twenty lines apart. This
// puts them back on one line.
//
// Fragments: [{ text, quad: [[x,y] topLeft, topRight, bottomRight, bottomLeft] }]
// in Vision's normalised coordinates (0..1, origin bottom-left), plus the
// image's pixel size, because a tilt only means anything in real units.
//
// Measured on the OCR bench before it was written here: 120 of 120 label and
// price rows over 12 drawn images, clean, tilted, blurred and faded, and the
// parser from 44 to 48 of 48 fields (docs/PARSER_ACCURACY_2026-11.md).
'use strict';

function prep(frags, W, H) {
  return frags.map(function (f) {
    var tl = f.quad[0], tr = f.quad[1], br = f.quad[2], bl = f.quad[3];
    var cx = (tl[0] + tr[0] + br[0] + bl[0]) / 4 * W;
    var cy = (tl[1] + tr[1] + br[1] + bl[1]) / 4 * H;
    var h = Math.hypot((tl[0] - bl[0]) * W, (tl[1] - bl[1]) * H);
    var minX = Math.min(tl[0], bl[0]) * W;
    var maxX = Math.max(tr[0], br[0]) * W;
    return { text: f.text, cx: cx, cy: cy, h: h || 1, minX: minX, maxX: maxX, W: W };
  });
}

function median(a) {
  if (!a.length) return null;
  var s = a.slice().sort(function (x, y) { return x - y; });
  return s[Math.floor(s.length / 2)];
}

/*
 * The tilt, from the receipt's own margins. Labels are printed flush left and
 * prices flush right, so on a tilted photo each margin is a slanted straight
 * edge. The median slope between pairs of points on an edge (Theil-Sen) shrugs
 * off the centred header and the odd indented line. Unlike pairing labels with
 * prices, an edge has no "one line off" answer that fits just as well.
 */
function marginTilt(ps) {
  var W = ps[0].W;
  var slopes = [];
  function edge(pts, key) {
    for (var i = 0; i < pts.length; i++) {
      for (var j = i + 1; j < pts.length; j++) {
        var dy = pts[j].cy - pts[i].cy;
        if (Math.abs(dy) > 2 * Math.min(pts[i].h, pts[j].h)) slopes.push((pts[j][key] - pts[i][key]) / dy);
      }
    }
  }
  edge(ps.filter(function (p) { return p.minX < 0.2 * W; }), 'minX');
  edge(ps.filter(function (p) { return p.maxX > 0.8 * W; }), 'maxX');
  var m = median(slopes);
  // Rotating the page counter-clockwise by t moves higher points left: dx/dy = -tan(t).
  return m == null ? 0 : Math.atan(-m);
}

// Greedy grouping at one candidate angle: rotate every centre back by the
// angle, then walk top to bottom, joining a fragment to the current line when
// its centre is within half a text height of the line's.
function groupAt(ps, angle) {
  var c = Math.cos(-angle), s = Math.sin(-angle);
  var r = ps.map(function (p) {
    return { p: p, y: p.cx * s + p.cy * c, x: p.cx * c - p.cy * s };
  }).sort(function (a, b) { return b.y - a.y; });
  var groups = [];
  r.forEach(function (it) {
    var g = groups[groups.length - 1];
    if (g) {
      var gy = g.reduce(function (t, e) { return t + e.y; }, 0) / g.length;
      var gh = Math.min.apply(null, g.map(function (e) { return e.p.h; }));
      if (Math.abs(gy - it.y) < 0.5 * Math.min(gh, it.p.h)) { g.push(it); return; }
    }
    groups.push([it]);
  });
  return groups;
}

var DEG = Math.PI / 180;

/*
 * The tilt is SEARCHED, not read off the corner points. The first bench run
 * found Vision reporting level corners for a receipt drawn 1.2 degrees off,
 * which is exactly the range a hand-held phone produces. So: try every angle
 * from -4 to +4 degrees in tenths, keep the one that makes the fewest lines
 * (labels and prices only merge at the right angle), and among equals take
 * the angle nearest level, because one line's worth of over-correction can
 * pair every label with the price of its neighbour and make just as few.
 */
function rebuildLines(frags, W, H) {
  if (!frags || !frags.length) return { lines: [], tilt: 0 };
  var ps = prep(frags, W || 1, H || 1);
  var est = marginTilt(ps);
  // Refine within half a degree of the margin estimate, nearest first.
  var best = null;
  for (var t = 0; t <= 5; t++) {
    for (var sign = 1; sign >= -1; sign -= 2) {
      if (t === 0 && sign < 0) continue;
      var a = est + sign * t * 0.1 * DEG;
      var g = groupAt(ps, a);
      if (!best || g.length < best.groups.length) best = { groups: g, angle: a };
    }
  }
  var lines = best.groups.map(function (g) {
    return g.sort(function (a, b) { return a.x - b.x; }).map(function (e) { return e.p.text; }).join('    ');
  });
  return { lines: lines, tilt: best.angle / DEG };
}

module.exports = { rebuildLines: rebuildLines };
