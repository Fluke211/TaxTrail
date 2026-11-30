// Draw every receipt in a specs file and read it with Apple Vision, the way
// the app does (D-114, step 3). Each receipt gets its own damage, chosen from
// its index so a run is reproducible: a tilt between -2 and +2 degrees, some
// blur, and ink from crisp to faded thermal.
//
//   swiftc -O tools/ocr-bench/draw-and-read.swift -o draw-and-read
//   ./draw-and-read out/specs.json out/read.json

import CoreGraphics
import CoreImage
import CoreText
import Foundation
import Vision

func ctLine(_ s: String, _ font: CTFont, _ ink: CGFloat) -> CTLine {
  let attrs: [NSAttributedString.Key: Any] = [
    NSAttributedString.Key(kCTFontAttributeName as String): font,
    NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(gray: ink, alpha: 1),
  ]
  return CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: attrs))
}

// 1600 px wide, which is what ocr.ts resizes every scan to.
func render(_ rows: [[String]], tilt: CGFloat, blur: Double, ink: CGFloat) -> CGImage {
  let width = 1600, fontSize: CGFloat = 38, lineH: CGFloat = 38 * 1.4, margin: CGFloat = 90
  let height = Int(CGFloat(rows.count) * lineH + margin * 2)
  let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                      space: CGColorSpaceCreateDeviceRGB(),
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.setFillColor(CGColor(red: 0.98, green: 0.97, blue: 0.95, alpha: 1))
  ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
  ctx.translateBy(x: CGFloat(width) / 2, y: CGFloat(height) / 2)
  ctx.rotate(by: tilt * .pi / 180)
  ctx.translateBy(x: -CGFloat(width) / 2, y: -CGFloat(height) / 2)
  let font = CTFontCreateWithName("Courier" as CFString, fontSize, nil)
  for (i, row) in rows.enumerated() {
    let y = CGFloat(height) - margin - CGFloat(i + 1) * lineH + lineH * 0.3
    let left = row.count > 0 ? row[0] : ""
    let right = row.count > 1 ? row[1] : ""
    if !left.isEmpty {
      ctx.textPosition = CGPoint(x: margin, y: y)
      CTLineDraw(ctLine(left, font, ink), ctx)
    }
    if !right.isEmpty {
      let rl = ctLine(right, font, ink)
      let rw = CGFloat(CTLineGetTypographicBounds(rl, nil, nil, nil))
      ctx.textPosition = CGPoint(x: CGFloat(width) - margin - rw, y: y)
      CTLineDraw(rl, ctx)
    }
  }
  var img = ctx.makeImage()!
  if blur > 0 {
    let ci = CIImage(cgImage: img).clampedToExtent().applyingGaussianBlur(sigma: blur)
      .cropped(to: CGRect(x: 0, y: 0, width: width, height: height))
    img = CIContext().createCGImage(ci, from: ci.extent)!
  }
  return img
}

let args = CommandLine.arguments
let specs = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[1]))) as! [String: Any]
let receipts = specs["receipts"] as! [[String: Any]]
var results: [[String: Any]] = []
let started = Date()

for (i, rec) in receipts.enumerated() {
  let rows = rec["rows"] as! [[String]]
  let tilt = CGFloat((i * 37) % 41 - 20) / 10          // -2.0 ... +2.0 degrees
  let blur = [0.0, 0.6, 1.2, 1.6][i % 4]
  let ink: CGFloat = [0.12, 0.25, 0.42, 0.55][(i / 4) % 4]
  let img = render(rows, tilt: tilt, blur: blur, ink: ink)
  let request = VNRecognizeTextRequest()                // the app's defaults, untouched
  try VNImageRequestHandler(cgImage: img).perform([request])
  var frags: [[String: Any]] = []
  for o in request.results ?? [] {
    guard let c = o.topCandidates(1).first else { continue }
    func p(_ q: CGPoint) -> [Double] { [(Double(q.x) * 1e5).rounded() / 1e5, (Double(q.y) * 1e5).rounded() / 1e5] }
    frags.append(["text": c.string, "confidence": Double(c.confidence),
                  "quad": [p(o.topLeft), p(o.topRight), p(o.bottomRight), p(o.bottomLeft)]])
  }
  results.append(["name": rec["name"]!, "width": img.width, "height": img.height,
                  "damage": ["tilt": Double(tilt), "blur": blur, "ink": Double(ink)], "fragments": frags])
}

let data = try JSONSerialization.data(withJSONObject: ["results": results], options: [])
try data.write(to: URL(fileURLWithPath: args[2]))
print("read \(results.count) drawn receipts in \(String(format: "%.0f", Date().timeIntervalSince(started)))s")
