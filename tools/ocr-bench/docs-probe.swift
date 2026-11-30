// Apple's document recognizer (RecognizeDocumentsRequest, iOS 26 / macOS 26):
// does it hand back a receipt's rows as a table, and does it find the money?
//
//   swiftc -O tools/ocr-bench/docs-probe.swift -o docs-probe && ./docs-probe out/*.png

import Foundation
import Vision

for path in CommandLine.arguments.dropFirst() {
  print("\n######## \(URL(fileURLWithPath: path).lastPathComponent)")
  let request = RecognizeDocumentsRequest()
  let docs = try await request.perform(on: URL(fileURLWithPath: path))
  for d in docs {
    let doc = d.document
    print("=== tables: \(doc.tables.count)")
    for (ti, t) in doc.tables.enumerated() {
      print("  table \(ti): \(t.rows.count) rows")
      for row in t.rows {
        print("    | " + row.map { $0.content.text.transcript.replacingOccurrences(of: "\n", with: " / ") }.joined(separator: " | "))
      }
    }
    print("=== lines: \(doc.text.lines.count)")
    for l in doc.text.lines { print("  " + l.transcript) }
    print("=== detected data: \(doc.text.detectedData.count)")
    for dd in doc.text.detectedData { print("  \(dd.match.details)") }
  }
}
