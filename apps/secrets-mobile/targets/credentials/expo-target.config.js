/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "credentials-provider",
  name: "SecretsAutofill",
  bundleIdentifier: ".autofill",
  deploymentTarget: "16.4",
  frameworks: ["AuthenticationServices", "LocalAuthentication", "Security"],
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
    "com.apple.developer.authentication-services.autofill-credential-provider": true,
  },
});
