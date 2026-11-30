// Can Apple's on-device model run on this machine? If it can, ask it the
// referee question about one drawn receipt, with the same answer shape the
// app's module uses (mobile/modules/receipt-referee), so the prompt can be
// tried in CI before a phone ever sees it.
//
//   swiftc -O tools/ocr-bench/fm-probe.swift -o fm-probe && ./fm-probe

import Foundation
import FoundationModels

@Generable
struct RefereeAnswer {
  @Guide(description: "The n of the [An] mark on the amount the customer finally paid. Includes a tip only when the receipt prints the total after the tip. 0 if no marked amount is that.")
  var total: Int
  @Guide(description: "The n of the [An] mark on the subtotal before tax. 0 if none is printed.")
  var subtotal: Int
  @Guide(description: "The n of the [An] mark on the sales tax actually charged. Never a tax rate, a suggested tip, a savings figure or a fee. 0 if none.")
  var tax: Int
  @Guide(description: "The n of the [An] mark on a tip or gratuity actually charged. Never a suggested tip. 0 if none.")
  var tip: Int
  @Guide(description: "The n of the Ln line that carries the store's own name. 0 if no line does.")
  var merchantLine: Int
}

let model = SystemLanguageModel.default
print("=== availability: \(model.availability)")
guard case .available = model.availability else {
  print("The on-device model cannot run here, so the referee is tested on a phone.")
  exit(0)
}

let instructions = """
You read a shop receipt and say which marked amount is which. Answer only with \
the numbers of the marks. Never compute or invent an amount.
"""
let prompt = """
L1 WAREHOUSE CLUB
L2 333 KEAHOLE ST
L3 E 1364689 ORG WH MILK [A1] 13.99 A
L4 1795394 SPARKLING VTY [A2] 17.49 A
L5 SUBTOTAL [A3] 95.54
L6 TAX [A4] 4.50
L7 **** TOTAL [A5] 100.04
L8 VISA XXXXXXXXXXXX0525
L9 AMOUNT: [A6] $100.04
L10 CHANGE [A7] 0.00
L11 A 4.712% GET [A8] 4.50
"""
let start = Date()
let session = LanguageModelSession(instructions: instructions)
let r = try await session.respond(to: prompt, generating: RefereeAnswer.self, options: GenerationOptions(sampling: .greedy))
print("=== answer in \(String(format: "%.1f", Date().timeIntervalSince(start)))s: \(r.content)")
print("    expected: total 5 or 6, subtotal 3, tax 4 or 8, tip 0, merchantLine 1")
