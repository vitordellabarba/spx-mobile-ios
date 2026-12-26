import SwiftUI
import WebKit

struct ContentView: View {
    @StateObject private var store = SPXScriptStore()

    var body: some View {
        let spxRed = Color(red: 224.0 / 255.0, green: 62.0 / 255.0, blue: 35.0 / 255.0)
        GeometryReader { geo in
            ZStack(alignment: .top) {
                Color.white.ignoresSafeArea(edges: .bottom)

                spxRed
                    .frame(height: max(geo.safeAreaInsets.top, 1))
                    .frame(maxWidth: .infinity)
                    .ignoresSafeArea(edges: .top)

                SPXWebView(store: store)
                    .background(Color.white)

                spxRed
                    .frame(height: geo.safeAreaInsets.top)
                    .frame(maxWidth: .infinity)
                    .ignoresSafeArea(edges: .top)

                if let toast = store.toastMessage {
                    Text(toast)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(.white)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Color.black.opacity(0.78))
                        .clipShape(Capsule())
                        .padding(.top, 8)
                        .transition(.opacity)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}

final class SPXScriptStore: ObservableObject {
    static let cloudURL = "https://spx-gestor-3235795376.southamerica-east1.run.app/spx_mobile_suite_v6.js"
    private let cacheKey = "spx_cloud_cached_js_v6"

    @Published var toastMessage: String?
    weak var webView: WKWebView?
    private(set) var currentScript: String = ""

    init() {
        if let cached = UserDefaults.standard.string(forKey: cacheKey), !cached.isEmpty {
            currentScript = cached
        } else if let path = Bundle.main.path(forResource: "spx_mobile_suite_v6", ofType: "js"),
                  let bundled = try? String(contentsOfFile: path, encoding: .utf8) {
            currentScript = bundled
        }
        syncFromCloud()
    }

    func wrappedScript(_ rawJS: String) -> String {
        return """
        (function() {
          if (window.location.hostname !== 'spx.shopee.com.br') return;
          if (document.getElementById('spx-suite-v6')) return;
          \(rawJS)
        })();
        """
    }

    func syncFromCloud() {
        guard let url = URL(string: "\(Self.cloudURL)?t=\(Int(Date().timeIntervalSince1970))") else { return }
        var req = URLRequest(url: url)
        req.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        req.timeoutInterval = 20

        URLSession.shared.dataTask(with: req) { [weak self] data, response, error in
            guard let self = self,
                  error == nil,
                  let http = response as? HTTPURLResponse,
                  http.statusCode == 200,
                  let data = data,
                  let remoteJS = String(data: data, encoding: .utf8),
                  remoteJS.contains("spx-suite-v6") else {
                return
            }

            DispatchQueue.main.async {
                let changed = (remoteJS != self.currentScript)
                self.currentScript = remoteJS
                UserDefaults.standard.set(remoteJS, forKey: self.cacheKey)
                self.refreshUserScripts()

                if changed {
                    self.reinjectActivePage()
                    self.showToast("SPX Mobile atualizado da nuvem")
                }
            }
        }.resume()
    }

    func refreshUserScripts() {
        guard let webView = webView, !currentScript.isEmpty else { return }
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        let script = WKUserScript(
            source: wrappedScript(currentScript),
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        )
        controller.addUserScript(script)
    }

    func injectIfNeeded() {
        guard let webView = webView,
              !currentScript.isEmpty,
              let host = webView.url?.host,
              host == "spx.shopee.com.br" else { return }
        webView.evaluateJavaScript(wrappedScript(currentScript), completionHandler: nil)
    }

    private func reinjectActivePage() {
        guard let webView = webView,
              let host = webView.url?.host,
              host == "spx.shopee.com.br" else { return }
        let removeOld = """
        (function() {
          var el = document.getElementById('spx-suite-v6');
          if (el) {
            if (window.__sxTm) { clearInterval(window.__sxTm); window.__sxTm = null; }
            if (window.__sxCamStop) { window.__sxCamStop(); }
            el.remove();
          }
        })();
        """
        webView.evaluateJavaScript(removeOld) { [weak self] _, _ in
            self?.injectIfNeeded()
        }
    }

    private func showToast(_ msg: String) {
        withAnimation { toastMessage = msg }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.8) { [weak self] in
            withAnimation { self?.toastMessage = nil }
        }
    }
}

struct SPXWebView: UIViewRepresentable {
    @ObservedObject var store: SPXScriptStore

    func makeCoordinator() -> Coordinator {
        Coordinator(store: store)
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()

        let contentController = WKUserContentController()
        contentController.add(context.coordinator, name: "spxHaptic")
        if !store.currentScript.isEmpty {
            let userScript = WKUserScript(
                source: store.wrappedScript(store.currentScript),
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true
            )
            contentController.addUserScript(userScript)
        }
        config.userContentController = contentController

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = .white
        webView.scrollView.backgroundColor = .white
        webView.scrollView.contentInsetAdjustmentBehavior = .automatic
        // User-Agent Safari iOS padrao para permitir login SSO / Google sem bloqueio
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"

        // Pull-to-refresh sincroniza tambem o script do Google Cloud Run
        let refresh = UIRefreshControl()
        refresh.addTarget(context.coordinator, action: #selector(Coordinator.handleRefresh(_:)), for: .valueChanged)
        webView.scrollView.refreshControl = refresh

        store.webView = webView

        if let url = URL(string: "https://spx.shopee.com.br/") {
            webView.load(URLRequest(url: url))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        let store: SPXScriptStore

        init(store: SPXScriptStore) {
            self.store = store
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "spxHaptic" else { return }
            let kind = (message.body as? String) ?? "delivery"
            DispatchQueue.main.async {
                Self.triggerHaptic(kind)
            }
        }

        private static func pulse(_ style: UIImpactFeedbackGenerator.FeedbackStyle, intensity: CGFloat = 1.0, delay: TimeInterval = 0) {
            let run = {
                let gen = UIImpactFeedbackGenerator(style: style)
                gen.prepare()
                if #available(iOS 13.0, *) {
                    gen.impactOccurred(intensity: intensity)
                } else {
                    gen.impactOccurred()
                }
            }
            if delay > 0 {
                DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: run)
            } else {
                run()
            }
        }

        private static func triggerHaptic(_ kind: String) {
            let notif = UINotificationFeedbackGenerator()
            notif.prepare()
            switch kind {
            case "super_expedite":
                pulse(.heavy, intensity: 1.0, delay: 0.0)
                pulse(.heavy, intensity: 1.0, delay: 0.08)
                pulse(.heavy, intensity: 1.0, delay: 0.16)
                pulse(.rigid, intensity: 1.0, delay: 0.25)
            case "expedite":
                pulse(.heavy, intensity: 1.0, delay: 0.0)
                pulse(.heavy, intensity: 1.0, delay: 0.10)
                pulse(.rigid, intensity: 1.0, delay: 0.20)
            case "return":
                pulse(.heavy, intensity: 1.0, delay: 0.0)
                pulse(.heavy, intensity: 1.0, delay: 0.12)
            case "exception":
                notif.notificationOccurred(.warning)
                pulse(.heavy, intensity: 1.0, delay: 0.12)
                pulse(.rigid, intensity: 1.0, delay: 0.24)
            case "missort":
                pulse(.rigid, intensity: 1.0, delay: 0.0)
                pulse(.heavy, intensity: 1.0, delay: 0.09)
                pulse(.rigid, intensity: 1.0, delay: 0.18)
                pulse(.heavy, intensity: 1.0, delay: 0.27)
            case "liquidate":
                pulse(.heavy, intensity: 1.0, delay: 0.0)
                pulse(.heavy, intensity: 1.0, delay: 0.10)
                pulse(.rigid, intensity: 1.0, delay: 0.20)
                pulse(.heavy, intensity: 1.0, delay: 0.30)
            case "lookup":
                pulse(.heavy, intensity: 1.0, delay: 0.0)
                pulse(.rigid, intensity: 1.0, delay: 0.08)
            case "eah_inbound":
                pulse(.rigid, intensity: 1.0, delay: 0.0)
                pulse(.heavy, intensity: 1.0, delay: 0.11)
            case "eah_resolve":
                notif.notificationOccurred(.success)
                pulse(.heavy, intensity: 1.0, delay: 0.10)
                pulse(.heavy, intensity: 1.0, delay: 0.21)
            case "eah_cancel":
                notif.notificationOccurred(.error)
                pulse(.heavy, intensity: 1.0, delay: 0.12)
                pulse(.rigid, intensity: 1.0, delay: 0.23)
            case "error":
                notif.notificationOccurred(.error)
                pulse(.heavy, intensity: 1.0, delay: 0.12)
                pulse(.heavy, intensity: 1.0, delay: 0.24)
            case "light":
                pulse(.medium, intensity: 1.0, delay: 0.0)
            default:
                notif.notificationOccurred(.success)
                pulse(.heavy, intensity: 1.0, delay: 0.09)
            }
        }

        @objc func handleRefresh(_ sender: UIRefreshControl) {
            store.syncFromCloud()
            store.webView?.reload()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                sender.endRefreshing()
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            store.injectIfNeeded()
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = navigationAction.request.url {
                webView.load(URLRequest(url: url))
            }
            return nil
        }

        @available(iOS 15.0, *)
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            if origin.host.contains("shopee.com.br") {
                decisionHandler(.grant)
            } else {
                decisionHandler(.prompt)
            }
        }

        // Suporte a alert() e confirm() dentro do WKWebView
        func webView(
            _ webView: WKWebView,
            runJavaScriptAlertPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping () -> Void
        ) {
            guard let vc = topViewController() else { completionHandler(); return }
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            vc.present(alert, animated: true)
        }

        func webView(
            _ webView: WKWebView,
            runJavaScriptConfirmPanelWithMessage message: String,
            initiatedByFrame frame: WKFrameInfo,
            completionHandler: @escaping (Bool) -> Void
        ) {
            guard let vc = topViewController() else { completionHandler(false); return }
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            vc.present(alert, animated: true)
        }

        private func topViewController() -> UIViewController? {
            guard let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
                  var top = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController else {
                return nil
            }
            while let presented = top.presentedViewController {
                top = presented
            }
            return top
        }
    }
}
