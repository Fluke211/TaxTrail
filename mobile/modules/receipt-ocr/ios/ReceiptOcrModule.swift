// Apple Vision text recognition that keeps where each piece of text sits.
//
// The app reads receipts through expo-text-extractor, which keeps only each
// fragment's words. On a receipt Vision reads the label column and then the
// price column, so "SUBTOTAL" and "95.54" arrive twenty lines apart, and the
// parser has to guess which price belongs to which label. This makes the SAME
// request with the SAME defaults, and also returns each fragment's four corner
// points and confidence, and the image size, so the lines can be rebuilt
// (D-114, measured on a macOS runner with tools/ocr-bench/).
//
// Nothing here is called unless JavaScript asks for it, and JavaScript reaches
// this module only through requireOptionalNativeModule, so a binary without it
// (build 7 and earlier) simply keeps the old path.

import ExpoModulesCore
import UIKit
import Vision

/*
 * recognize() runs on a queue of its own (D-124). Without one, Expo runs every
 * AsyncFunction on one shared serial queue (expo-modules-core 55,
 * AsyncFunctionDefinition.swift), which also serves expo-text-extractor, the
 * image manipulator and the file system. A slow read here then holds up the
 * next page's resize and read too, so the JavaScript timeout in positions.js
 * would give up on the answer and still make the user wait for it. Builds
 * before this line (build 8) have exactly that behaviour.
 */
private let recognizeQueue = DispatchQueue(label: "receipt-ocr", qos: .userInitiated)

public class ReceiptOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReceiptOcr")

    // Raised whenever the shape of what recognize() returns changes, so
    // JavaScript can tell which binary it is talking to.
    Constants([
      "version": 1
    ])

    AsyncFunction("recognize") { (url: URL, promise: Promise) in
      do {
        let data = try Data(contentsOf: url)
        guard let image = UIImage(data: data), let cgImage = image.cgImage else {
          promise.reject("ERR_RECEIPT_OCR_IMAGE", "The image could not be read")
          return
        }
        // Every setting is left at its default, on purpose: this must read
        // exactly what expo-text-extractor reads, or the two paths would not
        // be comparable and the corpus would split in two.
        let request = VNRecognizeTextRequest()
        try VNImageRequestHandler(cgImage: cgImage).perform([request])
        let observations = request.results ?? []

        var fragments: [[String: Any]] = []
        for o in observations {
          guard let best = o.topCandidates(1).first else { continue }
          fragments.append([
            "text": best.string,
            "confidence": Double(best.confidence),
            // Vision's normalised coordinates: 0 to 1, origin bottom-left.
            "quad": [
              [Double(o.topLeft.x), Double(o.topLeft.y)],
              [Double(o.topRight.x), Double(o.topRight.y)],
              [Double(o.bottomRight.x), Double(o.bottomRight.y)],
              [Double(o.bottomLeft.x), Double(o.bottomLeft.y)],
            ],
          ])
        }
        promise.resolve([
          "width": cgImage.width,
          "height": cgImage.height,
          "fragments": fragments,
        ])
      } catch {
        promise.reject("ERR_RECEIPT_OCR", error.localizedDescription)
      }
    }
    .runOnQueue(recognizeQueue)
  }
}
