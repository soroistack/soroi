import AuthenticationServices
import LocalAuthentication
import UIKit

// iOS opens this only when the person taps a login field and picks Secrets, or picks a
// Secrets login from the QuickType bar. Every fill asks for Face ID or Touch ID first.
class CredentialProviderViewController: ASCredentialProviderViewController, UITableViewDataSource,
  UITableViewDelegate
{
  private var entries: [AutofillEntry] = []
  private var shown: [AutofillEntry] = []
  private var hosts: [String] = []
  private var wantsCode = false
  private let table = UITableView(frame: .zero, style: .insetGrouped)
  private let search = UISearchBar()
  private let message = UILabel()

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemGroupedBackground
    search.placeholder = "Search logins"
    search.delegate = self
    search.searchBarStyle = .minimal
    table.dataSource = self
    table.delegate = self
    table.register(UITableViewCell.self, forCellReuseIdentifier: "row")
    message.textAlignment = .center
    message.numberOfLines = 0
    message.textColor = .secondaryLabel
    let cancel = UIButton(type: .system)
    cancel.setTitle("Cancel", for: .normal)
    cancel.addTarget(self, action: #selector(cancelTapped), for: .touchUpInside)
    let stack = UIStackView(arrangedSubviews: [cancel, search, message, table])
    stack.axis = .vertical
    stack.alignment = .fill
    stack.spacing = 4
    stack.translatesAutoresizingMaskIntoConstraints = false
    cancel.contentHorizontalAlignment = .trailing
    view.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
      stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 8),
      stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -8),
      stack.bottomAnchor.constraint(equalTo: view.bottomAnchor),
    ])
  }

  override func prepareCredentialList(for serviceIdentifiers: [ASCredentialServiceIdentifier]) {
    hosts = serviceIdentifiers.compactMap { AutofillVault.host($0.identifier) }
    unlock { [weak self] in self?.showMatches() }
  }

  // iOS 18 asks for a 2FA code on its own when a page or app shows a one-time code field.
  @available(iOS 18.0, *)
  override func prepareOneTimeCodeCredentialList(
    for serviceIdentifiers: [ASCredentialServiceIdentifier]
  ) {
    wantsCode = true
    hosts = serviceIdentifiers.compactMap { AutofillVault.host($0.identifier) }
    unlock { [weak self] in
      guard let self else { return }
      self.entries = self.entries.filter { $0.totp != nil }
      if self.entries.isEmpty {
        self.message.text = "No login in Secrets has a 2FA code."
        return
      }
      self.showMatches()
    }
  }

  // A QuickType pick never fills without Face ID. iOS then calls prepareInterfaceToProvideCredential.
  override func provideCredentialWithoutUserInteraction(
    for credentialIdentity: ASPasswordCredentialIdentity
  ) {
    extensionContext.cancelRequest(
      withError: NSError(
        domain: ASExtensionErrorDomain, code: ASExtensionError.userInteractionRequired.rawValue))
  }

  override func prepareInterfaceToProvideCredential(
    for credentialIdentity: ASPasswordCredentialIdentity
  ) {
    unlock { [weak self] in
      guard let self else { return }
      if let entry = self.entries.first(where: { $0.id == credentialIdentity.recordIdentifier }) {
        self.fill(entry)
      } else {
        self.hosts = [credentialIdentity.serviceIdentifier.identifier].compactMap(AutofillVault.host)
        self.showMatches()
      }
    }
  }

  override func prepareInterfaceForExtensionConfiguration() {
    message.text =
      "Secrets fills passwords when you tap a login field.\nOpen Secrets once after you turn this on."
    search.isHidden = true
    table.isHidden = true
  }

  private func unlock(_ then: @escaping () -> Void) {
    let context = LAContext()
    context.localizedReason = "Fill a password from Secrets"
    context.evaluatePolicy(
      .deviceOwnerAuthenticationWithBiometrics, localizedReason: "Fill a password from Secrets"
    ) { ok, _ in
      DispatchQueue.main.async {
        guard ok else { return self.cancel(.userCanceled) }
        do {
          self.entries = try AutofillVault.read(context: context)
        } catch {
          self.message.text = "Open Secrets and unlock it once. Then try again."
          return
        }
        then()
      }
    }
  }

  private func showMatches() {
    let matches = entries.filter { entry in
      entry.urls.compactMap(AutofillVault.host).contains { site in
        hosts.contains { $0 == site || $0.hasSuffix("." + site) || site.hasSuffix("." + $0) }
      }
    }
    if matches.count == 1, let only = matches.first { return fill(only) }
    shown = matches.isEmpty ? entries : matches
    message.text = matches.isEmpty && !hosts.isEmpty ? "No login for \(hosts[0]). Pick one." : nil
    table.reloadData()
  }

  private func fill(_ entry: AutofillEntry) {
    if #available(iOS 18.0, *), wantsCode {
      guard let code = entry.totp.flatMap({ Totp.code($0) }) else {
        return cancel(.credentialIdentityNotFound)
      }
      extensionContext.completeOneTimeCodeRequest(using: ASOneTimeCodeCredential(code: code))
      return
    }
    extensionContext.completeRequest(
      withSelectedCredential: ASPasswordCredential(user: entry.username, password: entry.password))
  }

  private func cancel(_ code: ASExtensionError.Code) {
    extensionContext.cancelRequest(
      withError: NSError(domain: ASExtensionErrorDomain, code: code.rawValue))
  }

  @objc private func cancelTapped() { cancel(.userCanceled) }

  func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { shown.count }

  func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
    let cell = tableView.dequeueReusableCell(withIdentifier: "row", for: indexPath)
    var content = UIListContentConfiguration.subtitleCell()
    content.text = shown[indexPath.row].name
    content.secondaryText = shown[indexPath.row].username
    cell.contentConfiguration = content
    return cell
  }

  func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
    fill(shown[indexPath.row])
  }
}

extension CredentialProviderViewController: UISearchBarDelegate {
  func searchBar(_ searchBar: UISearchBar, textDidChange text: String) {
    let query = text.lowercased()
    shown =
      query.isEmpty
      ? entries
      : entries.filter {
        $0.name.lowercased().contains(query) || $0.username.lowercased().contains(query)
          || $0.urls.contains { $0.lowercased().contains(query) }
      }
    table.reloadData()
  }
}
