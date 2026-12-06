import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

public class SecretsNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SecretsNative")

    AsyncFunction("argon2id") {
      (password: String, salt: String, memoryKiB: Int, iterations: Int, parallelism: Int, length: Int) throws -> String in
      guard let pwd = Data(base64Encoded: password), let saltData = Data(base64Encoded: salt) else {
        throw Exception(name: "BadInput", description: "Password and salt must be base64.")
      }
      var out = Data(count: length)
      let code = out.withUnsafeMutableBytes { outPtr in
        pwd.withUnsafeBytes { pwdPtr in
          saltData.withUnsafeBytes { saltPtr in
            argon2id_hash_raw(
              UInt32(iterations), UInt32(memoryKiB), UInt32(parallelism),
              pwdPtr.baseAddress, pwd.count,
              saltPtr.baseAddress, saltData.count,
              outPtr.baseAddress, length)
          }
        }
      }
      guard code == ARGON2_OK.rawValue else {
        throw Exception(name: "Argon2", description: String(cString: argon2_error_message(code)))
      }
      return out.base64EncodedString()
    }

    Function("bootTime") { () -> Double in
      var boot = timeval()
      var size = MemoryLayout<timeval>.stride
      var mib: [Int32] = [CTL_KERN, KERN_BOOTTIME]
      guard sysctl(&mib, 2, &boot, &size, nil, 0) == 0 else { return 0 }
      return Double(boot.tv_sec) * 1000 + Double(boot.tv_usec) / 1000
    }

    // iOS clears the item itself when it expires, even when Secrets is not running.
    AsyncFunction("copySecret") { (text: String, seconds: Double) in
      UIPasteboard.general.setItems(
        [[UTType.utf8PlainText.identifier: text]],
        options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(seconds)])
    }.runOnQueue(.main)

    AsyncFunction("writeAutofill") { (entriesJson: String) throws in
      try AutofillVault.write(Data(entriesJson.utf8))
    }

    AsyncFunction("clearAutofill") {
      AutofillVault.clear()
    }

    AsyncFunction("autofillEnabled") { (promise: Promise) in
      AutofillVault.isEnabled { promise.resolve($0) }
    }

    AsyncFunction("openAutofillSettings") {
      if let url = URL(string: UIApplication.openSettingsURLString) {
        UIApplication.shared.open(url)
      }
    }.runOnQueue(.main)
  }
}
