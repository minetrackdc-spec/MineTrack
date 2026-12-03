import SwiftUI
import WebKit
import UserNotifications
import AuthenticationServices
import CryptoKit

@main
struct MineTrackApp: App {
    @UIApplicationDelegateAdaptor(PushDelegate.self) private var pushDelegate
    var body: some Scene {
        WindowGroup {
            MineTrackView()
        }
    }
}

final class PushDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    static let tokenEvent = Notification.Name("MineTrackPushToken")

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        let hex = token.map { String(format: "%02x", $0) }.joined()
        NotificationCenter.default.post(name: Self.tokenEvent, object: hex)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: Self.tokenEvent, object: nil)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound])
    }
}

struct MineTrackView: View {
    @State private var loadFailed = false
    @State private var viewID = UUID()

    var body: some View {
        MineTrackWebView { loadFailed = true }
            .id(viewID)
            .overlay {
                if loadFailed {
                    VStack(spacing: 16) {
                        Text("Impossible de charger MineTrack")
                            .font(.headline)
                        Button("Réessayer") {
                            loadFailed = false
                            viewID = UUID()
                        }
                        .buttonStyle(.borderedProminent)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color(uiColor: .systemBackground))
                }
            }
    }
}

private struct MineTrackWebView: UIViewRepresentable {
    static let home = URL(string: "https://project-encua.vercel.app/")!
    let onFailure: () -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onFailure: onFailure)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.userContentController.add(context.coordinator, name: "minetrackPush")
        configuration.userContentController.add(context.coordinator, name: "minetrackApple")
        configuration.userContentController.add(context.coordinator, name: "minetrackGoogle")
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        context.coordinator.webView = webView
        webView.allowsBackForwardNavigationGestures = true
        webView.load(URLRequest(url: Self.home))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "minetrackPush")
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "minetrackApple")
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "minetrackGoogle")
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler,
                             ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding,
                             ASWebAuthenticationPresentationContextProviding {
        private let onFailure: () -> Void
        weak var webView: WKWebView?
        private var appleAuthorization: ASAuthorizationController?
        private var googleAuthorization: ASWebAuthenticationSession?

        init(onFailure: @escaping () -> Void) {
            self.onFailure = onFailure
            super.init()
            NotificationCenter.default.addObserver(self, selector: #selector(receiveToken(_:)),
                                                   name: PushDelegate.tokenEvent, object: nil)
        }

        @objc private func receiveToken(_ notification: Notification) {
            guard webView?.url?.host == MineTrackWebView.home.host else { return }
            let value = (notification.object as? String).map { "'\($0)'" } ?? "null"
            webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('minetrack:ios-push', {detail: \(value)}))")
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame,
                  message.frameInfo.securityOrigin.protocol == "https",
                  message.frameInfo.securityOrigin.host == MineTrackWebView.home.host else { return }
            if message.name == "minetrackGoogle" {
                guard message.body as? String == "login" else { return }
                signInWithGoogle()
                return
            }
            if message.name == "minetrackApple" {
                guard appleAuthorization == nil else { return }
                guard let nonce = message.body as? String,
                      nonce.range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil,
                      let window = webView?.window, !window.isHidden else {
                    sendAppleResult(["error": "unavailable"])
                    return
                }
                let request = ASAuthorizationAppleIDProvider().createRequest()
                request.nonce = nonce
                let controller = ASAuthorizationController(authorizationRequests: [request])
                controller.delegate = self
                controller.presentationContextProvider = self
                appleAuthorization = controller
                controller.performRequests()
                return
            }
            guard message.name == "minetrackPush", message.body as? String == "enable" else { return }
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
                DispatchQueue.main.async {
                    if granted {
                        UIApplication.shared.registerForRemoteNotifications()
                    } else {
                        NotificationCenter.default.post(name: PushDelegate.tokenEvent, object: nil)
                    }
                }
            }
        }

        func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
            webView?.window ?? ASPresentationAnchor()
        }

        func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
            webView?.window ?? ASPresentationAnchor()
        }

        private func signInWithGoogle() {
            guard googleAuthorization == nil, webView?.window != nil else { return }
            let verifier = (UUID().uuidString + UUID().uuidString).replacingOccurrences(of: "-", with: "").lowercased()
            let challenge = SHA256.hash(data: Data(verifier.utf8)).map { String(format: "%02x", $0) }.joined()
            var url = URLComponents(url: MineTrackWebView.home, resolvingAgainstBaseURL: false)!
            url.path = "/api/auth/oauth/google"
            url.queryItems = [URLQueryItem(name: "native_challenge", value: challenge)]
            guard let startURL = url.url else { return }
            let session = ASWebAuthenticationSession(url: startURL, callbackURLScheme: "minetrack-auth") { [weak self] callback, _ in
                DispatchQueue.main.async {
                    self?.googleAuthorization = nil
                    let result = callback.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false) }
                    let values = result?.scheme == "minetrack-auth" && result?.host == "google" ? result?.queryItems : nil
                    let grant = values?.first(where: { $0.name == "grant" })?.value
                    let error = values?.first(where: { $0.name == "error" })?.value
                    self?.finishGoogle(grant.map { ["grant": $0, "verifier": verifier] } ?? ["error": error ?? "failed"])
                }
            }
            session.presentationContextProvider = self
            googleAuthorization = session
            if !session.start() {
                googleAuthorization = nil
                finishGoogle(["error": "failed"])
            }
        }

        private func finishGoogle(_ result: [String: String]) {
            guard webView?.url?.host == MineTrackWebView.home.host,
                  let data = try? JSONEncoder().encode(result),
                  let encoded = String(data: data, encoding: .utf8) else { return }
            webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('minetrack:google-auth', {detail: \(encoded)}))")
        }

        func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
            let token = (authorization.credential as? ASAuthorizationAppleIDCredential)?.identityToken
                .flatMap { String(data: $0, encoding: .utf8) }
            finishApple(token)
        }

        func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
            appleAuthorization = nil
            let nativeError = error as NSError
            if nativeError.domain == ASAuthorizationError.errorDomain {
                sendAppleResult([
                    "error": nativeError.code == ASAuthorizationError.Code.canceled.rawValue ? "cancelled" : "failed",
                    "code": String(nativeError.code),
                ])
            } else {
                sendAppleResult(["error": "failed"])
            }
        }

        private func finishApple(_ token: String?) {
            appleAuthorization = nil
            if let token {
                sendAppleResult(token)
            } else {
                sendAppleResult(["error": "failed"])
            }
        }

        private func sendAppleResult<Result: Encodable>(_ result: Result) {
            guard webView?.url?.host == MineTrackWebView.home.host else { return }
            guard let data = try? JSONEncoder().encode(result),
                  let encoded = String(data: data, encoding: .utf8) else { return }
            webView?.evaluateJavaScript("window.dispatchEvent(new CustomEvent('minetrack:apple-auth', {detail: \(encoded)}))")
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor action: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard action.targetFrame?.isMainFrame != false,
                  let url = action.request.url else {
                decisionHandler(.allow)
                return
            }
            if url.scheme == "https", url.host == MineTrackWebView.home.host {
                if action.targetFrame == nil {
                    webView.load(action.request)
                    decisionHandler(.cancel)
                } else {
                    decisionHandler(.allow)
                }
                return
            }
            if action.navigationType == .linkActivated,
               ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            showFailure(error)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            showFailure(error)
        }

        private func showFailure(_ error: Error) {
            let failure = error as NSError
            guard failure.domain != NSURLErrorDomain || failure.code != NSURLErrorCancelled else { return }
            onFailure()
        }
    }
}
