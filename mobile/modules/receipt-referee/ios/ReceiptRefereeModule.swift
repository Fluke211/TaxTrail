// Apple's on-device language model as a receipt referee (D-114).
//
// It is consulted only for receipts the arithmetic cannot settle, and it is
// never allowed to supply a number. JavaScript marks every amount printed on
// the receipt as [A1], [A2] ... and every line as L1, L2 ..., and the model
// answers with those marks only. JavaScript then looks the figures up itself
// and keeps the answer only if the receipt's own arithmetic agrees.
//
// The model runs on the phone. No network, no account, no charge per use.
// It needs iOS 26 and an Apple Intelligence device with Apple Intelligence
// switched on; `availability()` says which of those is missing, and the app
// carries on without the referee when anything is.
//
// The prompt and instructions come from JavaScript, so they can be improved
// over the air. Only the shape of the answer is fixed here.

import ExpoModulesCore
#if canImport(FoundationModels)
import FoundationModels
#endif

public class ReceiptRefereeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReceiptReferee")

    Constants([
      "version": 1,
      // False when this binary was built with an Xcode whose SDK has no
      // FoundationModels, in which case the referee is not in it at all.
      "compiled": ReceiptRefereeModule.compiled,
    ])

    // "available", or why not: "deviceNotEligible", "appleIntelligenceNotEnabled",
    // "modelNotReady", "osTooOld", "notInThisBuild", "unavailable".
    Function("availability") { () -> String in
      return ReceiptRefereeModule.availability()
    }

    AsyncFunction("judge") { (instructions: String, prompt: String, promise: Promise) in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        Task {
          do {
            let answer = try await Referee.judge(instructions: instructions, prompt: prompt)
            promise.resolve(answer)
          } catch {
            promise.reject("ERR_RECEIPT_REFEREE", String(describing: error))
          }
        }
        return
      }
      #endif
      promise.reject("ERR_RECEIPT_REFEREE_UNAVAILABLE", ReceiptRefereeModule.availability())
    }
  }

  static var compiled: Bool {
    #if canImport(FoundationModels)
    return true
    #else
    return false
    #endif
  }

  static func availability() -> String {
    #if canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      return Referee.availability()
    }
    return "osTooOld"
    #else
    return "notInThisBuild"
    #endif
  }
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
enum Referee {
  static func availability() -> String {
    switch SystemLanguageModel.default.availability {
    case .available:
      return "available"
    case .unavailable(let reason):
      switch reason {
      case .deviceNotEligible: return "deviceNotEligible"
      case .appleIntelligenceNotEnabled: return "appleIntelligenceNotEnabled"
      case .modelNotReady: return "modelNotReady"
      @unknown default: return "unavailable"
      }
    @unknown default:
      return "unavailable"
    }
  }

  static func judge(instructions: String, prompt: String) async throws -> [String: Any] {
    let session = LanguageModelSession(instructions: instructions)
    let response = try await session.respond(
      to: prompt,
      generating: RefereeAnswer.self,
      options: GenerationOptions(sampling: .greedy)
    )
    let a = response.content
    return [
      "total": a.total,
      "subtotal": a.subtotal,
      "tax": a.tax,
      "tip": a.tip,
      "merchantLine": a.merchantLine,
    ]
  }
}

// What the model may answer with: marks, never figures. 0 means "none".
@available(iOS 26.0, *)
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
#endif
