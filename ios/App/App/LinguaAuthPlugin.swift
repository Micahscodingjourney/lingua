import AuthenticationServices
import Capacitor
import CryptoKit
import Foundation

/// Native sign-in for the iOS app, called from lib/native/auth.ts.
///
/// - `openAuthSession` runs a web sign-in (Google via Supabase) in the system
///   sign-in sheet. Google refuses sign-in inside embedded web views, and the
///   sheet hands the result straight back to the app with no "Open in Lingua?"
///   prompt.
/// - `signInWithApple` shows the native Sign in with Apple sheet and returns the
///   identity token, which the server exchanges with Supabase.
@objc(LinguaAuthPlugin)
public class LinguaAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding,
    ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "LinguaAuthPlugin"
    public let jsName = "LinguaAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openAuthSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInWithApple", returnType: CAPPluginReturnPromise)
    ]

    private var webSession: ASWebAuthenticationSession?
    private var appleCall: CAPPluginCall?

    // MARK: Web sign-in sheet

    @objc func openAuthSession(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"), let url = URL(string: urlString) else {
            return call.reject("A valid url is required")
        }
        guard let scheme = call.getString("callbackScheme"), !scheme.isEmpty else {
            return call.reject("callbackScheme is required")
        }

        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callbackURL, error in
                self?.webSession = nil
                if let error = error as? ASWebAuthenticationSessionError, error.code == .canceledLogin {
                    return call.reject("Sign-in was canceled", "CANCELED")
                }
                if let error = error {
                    return call.reject(error.localizedDescription, "FAILED", error)
                }
                guard let callbackURL = callbackURL else {
                    return call.reject("No callback URL", "FAILED")
                }
                call.resolve(["url": callbackURL.absoluteString])
            }
            session.presentationContextProvider = self
            // Keep Safari's Google session so returning users skip the password.
            session.prefersEphemeralWebBrowserSession = false
            self.webSession = session
            if !session.start() {
                self.webSession = nil
                call.reject("Could not open the sign-in sheet", "FAILED")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        anchorWindow()
    }

    // MARK: Sign in with Apple

    @objc func signInWithApple(_ call: CAPPluginCall) {
        guard let rawNonce = call.getString("nonce"), !rawNonce.isEmpty else {
            return call.reject("nonce is required")
        }

        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        // Apple puts the SHA-256 of the nonce in the token; Supabase checks it
        // against the raw nonce we send to the server.
        request.nonce = SHA256.hash(data: Data(rawNonce.utf8)).map { String(format: "%02x", $0) }.joined()

        DispatchQueue.main.async {
            self.appleCall = call
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        anchorWindow()
    }

    public func authorizationController(controller: ASAuthorizationController,
                                        didCompleteWithAuthorization authorization: ASAuthorization) {
        defer { appleCall = nil }
        guard let call = appleCall else { return }
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let token = String(data: tokenData, encoding: .utf8) else {
            return call.reject("Apple did not return an identity token", "FAILED")
        }
        // Apple sends the name and email only the first time a user signs in.
        call.resolve([
            "identityToken": token,
            "givenName": credential.fullName?.givenName ?? "",
            "familyName": credential.fullName?.familyName ?? "",
            "email": credential.email ?? ""
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        defer { appleCall = nil }
        guard let call = appleCall else { return }
        if let error = error as? ASAuthorizationError, error.code == .canceled {
            return call.reject("Sign-in was canceled", "CANCELED")
        }
        call.reject(error.localizedDescription, "FAILED", error)
    }

    // MARK: Helpers

    private func anchorWindow() -> ASPresentationAnchor {
        if let window = bridge?.webView?.window { return window }
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? ASPresentationAnchor()
    }
}
