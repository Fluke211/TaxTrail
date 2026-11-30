// Apple Vision, run in CI on a macOS runner, the same way the app runs it.
//
// The app calls VNRecognizeTextRequest through expo-text-extractor with every
// setting left at its default, and keeps only `topCandidates(1).string` of
// each observation, in result order. That is "APP VIEW" below, byte for byte
// what classifier.js would be handed.
//
// The rest prints what that wrapper throws away: where each fragment sits on
// the page, how confident Vision was, and its runner-up readings. And it
// rebuilds rows from the geometry, to show what a layout-aware parser would
// see instead.
//
// Receipts are DRAWN here from synthetic specs, so nothing personal is ever in
// these public logs.
//
//   swift tools/ocr-bench/vision-probe.swift <outdir>

import CoreGraphics
import CoreImage
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

// "LEFT|RIGHT" is a two-column row, "^TEXT" is centred, anything else is left.
let receipts: [(String, String)] = [
  ("cafe-tip", """
^MAKAI COIN OP CAFE
^123 KAPAHULU AVE
^HONOLULU HI 96815
09/22/2026 07:41 AM|Order 1042
Drip Coffee 12oz|$3.00
Butter Mochi|$1.00
Subtotal|$4.00
Tax|$0.19
Tip|$0.80
Total|$4.99
VISA CREDIT|XXXX1234
Suggested Additional Tip:
+ 2%: (Tip $0.08 Total $4.27)
+ 5%: (Tip $0.21 Total $4.40)
^THANK YOU
"""),
  ("warehouse", """
^WAREHOUSE CLUB
^333 KEAHOLE ST
^HONOLULU HI
E 1364689 ORG WH MILK|13.99 A
1795394 SPARKLING VTY|17.49 A
T133207 ACAI SORBET|4.49 A
17387 FLOUR 25LB|10.59 A
897342 SELTZER VTY|11.29 A
E 389733 / SELTZER|2.30-A
2025322 GUMMIES 35CT|39.99 A
SUBTOTAL|95.54
TAX|4.50
**** TOTAL|100.04
VISA|XXXXXXXXXXXX0525
AMOUNT: $100.04|
CHANGE|0.00
A 4.712% GET|4.50
TOTAL TAX|4.50
TOTAL NUMBER OF ITEMS SOLD = 7|
09/16/2026 17:14|
"""),
  ("hardware", """
^ISLAND HARDWARE CO
^1234 KAMEHAMEHA HWY
^PEARL CITY HI 96782
SALE  REG 3  TRN 4471|
06/13/2026  2:47 PM|
2X4X8 STUD KD  3 @ 4.97|14.91
DECK SCREW 5LB|29.98
WOOD GLUE 16OZ|8.47
SUBTOTAL|53.36
SALES TAX 4.712%|2.51
TOTAL|55.87
CASH TEND|60.00
CHANGE DUE|4.13
^RETURNS WITHIN 30 DAYS
"""),
]

struct Row { let left: String; let right: String; let center: Bool }

func rows(_ spec: String) -> [Row] {
  spec.split(separator: "\n", omittingEmptySubsequences: false).map { raw in
    let s = String(raw)
    if s.hasPrefix("^") { return Row(left: String(s.dropFirst()), right: "", center: true) }
    let p = s.components(separatedBy: "|")
    return Row(left: p[0], right: p.count > 1 ? p[1] : "", center: false)
  }
}

func ctLine(_ s: String, _ font: CTFont, _ ink: CGFloat) -> CTLine {
  let attrs: [NSAttributedString.Key: Any] = [
    NSAttributedString.Key(kCTFontAttributeName as String): font,
    NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(gray: ink, alpha: 1),
  ]
  return CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: attrs))
}

// 1600 px wide, which is what ocr.ts resizes every scan to before Vision sees it.
func render(_ rs: [Row], rotateDeg: CGFloat, blur: Double, ink: CGFloat = 0.12) -> CGImage {
  let width = 1600, fontSize: CGFloat = 40, lineH: CGFloat = 40 * 1.4, margin: CGFloat = 90
  let height = Int(CGFloat(rs.count) * lineH + margin * 2)
  let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpaceCreateDeviceRGB(),
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.setFillColor(CGColor(red: 0.98, green: 0.97, blue: 0.95, alpha: 1))
  ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
  ctx.translateBy(x: CGFloat(width) / 2, y: CGFloat(height) / 2)
  ctx.rotate(by: rotateDeg * .pi / 180)
  ctx.translateBy(x: -CGFloat(width) / 2, y: -CGFloat(height) / 2)
  let font = CTFontCreateWithName("Courier" as CFString, fontSize, nil)
  for (i, r) in rs.enumerated() {
    let y = CGFloat(height) - margin - CGFloat(i + 1) * lineH + lineH * 0.3
    let l = ctLine(r.left, font, ink)
    let lw = CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil))
    ctx.textPosition = CGPoint(x: r.center ? (CGFloat(width) - lw) / 2 : margin, y: y)
    CTLineDraw(l, ctx)
    if !r.right.isEmpty {
      let rl = ctLine(r.right, font, ink)
      let rw = CGFloat(CTLineGetTypographicBounds(rl, nil, nil, nil))
      ctx.textPosition = CGPoint(x: CGFloat(width) - margin - rw, y: y)
      CTLineDraw(rl, ctx)
    }
  }
  var img = ctx.makeImage()!
  if blur > 0 {
    let ci = CIImage(cgImage: img).clampedToExtent().applyingGaussianBlur(sigma: blur).cropped(to: CGRect(x: 0, y: 0, width: width, height: height))
    img = CIContext().createCGImage(ci, from: ci.extent)!
  }
  return img
}

func save(_ img: CGImage, _ path: String) {
  let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, img, nil)
  CGImageDestinationFinalize(dest)
}

func ocr(_ img: CGImage, languageCorrection: Bool? = nil) throws -> [VNRecognizedTextObservation] {
  let req = VNRecognizeTextRequest()
  if let lc = languageCorrection { req.usesLanguageCorrection = lc }
  try VNImageRequestHandler(cgImage: img).perform([req])
  return req.results ?? []
}

// Rows from geometry, tilt-aware.
//
// A photographed receipt is never quite level, and over the width of the paper
// even one degree puts the price column half a line below its label. So:
// measure the tilt from the fragments' own corner points, rotate every
// fragment's centre back by it, then group fragments whose centres sit within
// half a line of each other, and read each group left to right.
struct Frag { let text: String; let cx: Double; let cy: Double; let h: Double; let angle: Double }

func frags(_ obs: [VNRecognizedTextObservation], _ w: Double, _ h: Double) -> [Frag] {
  obs.compactMap { o in
    guard let s = o.topCandidates(1).first?.string else { return nil }
    let dx = Double(o.topRight.x - o.topLeft.x) * w, dy = Double(o.topRight.y - o.topLeft.y) * h
    let hh = hypot(Double(o.topLeft.x - o.bottomLeft.x) * w, Double(o.topLeft.y - o.bottomLeft.y) * h)
    return Frag(text: s, cx: Double(o.boundingBox.midX) * w, cy: Double(o.boundingBox.midY) * h, h: hh, angle: atan2(dy, dx))
  }
}

func skewOf(_ fs: [Frag]) -> Double {
  let a = fs.filter { $0.text.count >= 8 }.map { $0.angle }.sorted()
  return a.isEmpty ? 0 : a[a.count / 2]
}

func rebuildRows(_ fs: [Frag], skew: Double) -> [String] {
  let c = cos(-skew), s = sin(-skew)
  let r = fs.map { f in (f, f.cx * s + f.cy * c, f.cx * c - f.cy * s) }   // (frag, y', x')
    .sorted { $0.1 > $1.1 }
  var groups: [[(Frag, Double, Double)]] = []
  for it in r {
    if let g = groups.last {
      let gy = g.map { $0.1 }.reduce(0, +) / Double(g.count)
      let gh = g.map { $0.0.h }.min() ?? it.0.h
      if abs(gy - it.1) < 0.5 * min(gh, it.0.h) { groups[groups.count - 1].append(it); continue }
    }
    groups.append([it])
  }
  return groups.map { g in g.sorted { $0.2 < $1.2 }.map { $0.0.text }.joined(separator: "    ") }
}

func json(_ obs: [VNRecognizedTextObservation]) -> String {
  let rows: [[String: Any]] = obs.compactMap { o in
    guard let c = o.topCandidates(1).first else { return nil }
    func p(_ q: CGPoint) -> [Double] { [Double(q.x), Double(q.y)] }
    return ["text": c.string, "confidence": Double(c.confidence),
            "quad": [p(o.topLeft), p(o.topRight), p(o.bottomRight), p(o.bottomLeft)]]
  }
  let d = try! JSONSerialization.data(withJSONObject: rows, options: [.sortedKeys])
  return String(data: d, encoding: .utf8)!
}

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "out"
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)

let probe = VNRecognizeTextRequest()
print("=== Vision defaults on this machine (what the app gets, since it sets nothing)")
print("  revision \(probe.revision) (current \(VNRecognizeTextRequest.currentRevision))")
print("  recognitionLevel \(probe.recognitionLevel == .accurate ? "accurate" : "fast")")
print("  usesLanguageCorrection \(probe.usesLanguageCorrection)")
print("  minimumTextHeight \(probe.minimumTextHeight)")
print("  recognitionLanguages \(probe.recognitionLanguages)")
print("  automaticallyDetectsLanguage \(probe.automaticallyDetectsLanguage)")

for (name, spec) in receipts {
  let rs = rows(spec)
  for (variant, rot, blur, ink) in [("clean", CGFloat(0), 0.0, CGFloat(0.12)), ("tilted-blurred", CGFloat(1.2), 1.6, CGFloat(0.12)),
                                   ("tilted-3deg", CGFloat(-3.0), 0.8, CGFloat(0.12)), ("faded-thermal", CGFloat(0.6), 1.2, CGFloat(0.58))] {
    let img = render(rs, rotateDeg: rot, blur: blur, ink: ink)
    save(img, "\(out)/\(name)-\(variant).png")
    let obs = try ocr(img)
    print("\n\n######## \(name) · \(variant)")
    print("=== APP VIEW (what classifier.js receives today)")
    print(obs.compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n"))
    let fs = frags(obs, Double(img.width), Double(img.height))
    let skew = skewOf(fs)
    print(String(format: "=== ROWS REBUILT FROM GEOMETRY (measured tilt %.2f deg, drawn at %.1f)", skew * 180 / .pi, Double(rot)))
    print(rebuildRows(fs, skew: skew).joined(separator: "\n"))
    try json(obs).write(toFile: "\(out)/\(name)-\(variant).json", atomically: true, encoding: .utf8)
    print("=== WHAT THE WRAPPER DISCARDS: box x,y,w,h · confidence · runner-up readings")
    for o in (variant == "clean" ? obs : []) {
      let c = o.topCandidates(3)
      let b = o.boundingBox
      let alts = c.dropFirst().map { "\"\($0.string)\" \(String(format: "%.2f", $0.confidence))" }.joined(separator: ", ")
      print(String(format: "  %.3f,%.3f,%.3f,%.3f  %.2f  ", b.minX, b.minY, b.width, b.height, c.first?.confidence ?? 0)
            + "\"\(c.first?.string ?? "")\"" + (alts.isEmpty ? "" : "   alt: \(alts)"))
    }
    let noLC = try ocr(img, languageCorrection: false).compactMap { $0.topCandidates(1).first?.string }
    let withLC = obs.compactMap { $0.topCandidates(1).first?.string }
    let diffs = zip(withLC, noLC).filter { $0.0 != $0.1 }
    print("=== LANGUAGE CORRECTION OFF: \(diffs.count) fragments read differently"
          + (noLC.count != withLC.count ? " (and \(noLC.count) fragments vs \(withLC.count))" : ""))
    for d in diffs.prefix(12) { print("  on: \"\(d.0)\"   off: \"\(d.1)\"") }
  }
}
