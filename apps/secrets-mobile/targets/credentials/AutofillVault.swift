import AuthenticationServices
import Foundation
import LocalAuthentication
import Security

// The logins that the credential provider extension may fill.
// The app seals them with the public half of a Secure Enclave key. Only the private half opens them,
// and the Secure Enclave uses it only after Face ID or Touch ID. App and extension share the key and
// the file through the app group. targets/credentials keeps an identical copy of this file.

struct AutofillEntry: Codable {
  let id: String
  let name: String
  let urls: [String]
  let username: String
  let password: String
  /// The otpauth:// link of the login's 2FA code, if it has one.
  let totp: String?
}

enum AutofillVault {
  static let group = "group.dev.soroi.secrets"
  static let tag = Data("dev.soroi.secrets.autofill".utf8)

  static var fileURL: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
      .appendingPathComponent("autofill.sealed")
  }

  static func write(_ json: Data) throws {
    guard let url = fileURL else { throw VaultError.noGroup }
    let entries = try JSONDecoder().decode([AutofillEntry].self, from: json)
    let publicKey = try loadOrCreatePublicKey()
    var error: Unmanaged<CFError>?
    guard
      let sealed = SecKeyCreateEncryptedData(
        publicKey, .eciesEncryptionCofactorVariableIVX963SHA256AESGCM, json as CFData, &error)
    else {
      throw error!.takeRetainedValue() as Error
    }
    try (sealed as Data).write(to: url, options: [.atomic, .completeFileProtection])
    replaceIdentities(entries)
  }

  /// Opens the file. The Secure Enclave asks for Face ID or Touch ID through `context`.
  static func read(context: LAContext) throws -> [AutofillEntry] {
    guard let url = fileURL, let sealed = try? Data(contentsOf: url) else { return [] }
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag,
      kSecAttrAccessGroup as String: group,
      kSecReturnRef as String: true,
      kSecUseAuthenticationContext as String: context,
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let item else {
      throw VaultError.noKey
    }
    let privateKey = item as! SecKey
    var error: Unmanaged<CFError>?
    guard
      let json = SecKeyCreateDecryptedData(
        privateKey, .eciesEncryptionCofactorVariableIVX963SHA256AESGCM, sealed as CFData, &error)
    else {
      throw error!.takeRetainedValue() as Error
    }
    return try JSONDecoder().decode([AutofillEntry].self, from: json as Data)
  }

  static func clear() {
    if let url = fileURL { try? FileManager.default.removeItem(at: url) }
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag,
      kSecAttrAccessGroup as String: group,
    ]
    SecItemDelete(query as CFDictionary)
    ASCredentialIdentityStore.shared.removeAllCredentialIdentities(nil)
  }

  static func isEnabled(_ done: @escaping (Bool) -> Void) {
    ASCredentialIdentityStore.shared.getState { done($0.isEnabled) }
  }

  private static func loadOrCreatePublicKey() throws -> SecKey {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag,
      kSecAttrAccessGroup as String: group,
      kSecReturnRef as String: true,
      // Reading the reference needs no Face ID. Only a private key operation does.
      kSecUseAuthenticationUI as String: kSecUseAuthenticationUISkip,
    ]
    var item: CFTypeRef?
    if SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let item,
      let publicKey = SecKeyCopyPublicKey(item as! SecKey)
    {
      return publicKey
    }
    var error: Unmanaged<CFError>?
    guard
      let access = SecAccessControlCreateWithFlags(
        nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, [.privateKeyUsage, .biometryCurrentSet],
        &error)
    else {
      throw error!.takeRetainedValue() as Error
    }
    let attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
      kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: tag,
        kSecAttrAccessGroup as String: group,
        kSecAttrAccessControl as String: access,
      ],
    ]
    guard let privateKey = SecKeyCreateRandomKey(attributes as CFDictionary, &error),
      let publicKey = SecKeyCopyPublicKey(privateKey)
    else {
      throw error!.takeRetainedValue() as Error
    }
    return publicKey
  }

  // Names the sites and usernames in the QuickType bar. No password leaves the sealed file.
  private static func replaceIdentities(_ entries: [AutofillEntry]) {
    let identities = entries.flatMap { entry in
      entry.urls.compactMap(host).map { host in
        ASPasswordCredentialIdentity(
          serviceIdentifier: ASCredentialServiceIdentifier(identifier: host, type: .domain),
          user: entry.username, recordIdentifier: entry.id)
      }
    }
    ASCredentialIdentityStore.shared.getState { state in
      guard state.isEnabled else { return }
      ASCredentialIdentityStore.shared.replaceCredentialIdentities(with: identities, completion: nil)
    }
  }

  static func host(_ url: String) -> String? {
    let full = url.contains("://") ? url : "https://\(url)"
    guard let host = URL(string: full)?.host?.lowercased() else { return nil }
    return host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
  }

  enum VaultError: Error {
    case noGroup
    case noKey
  }
}
