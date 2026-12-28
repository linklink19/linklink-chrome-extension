import Cocoa
import SafariServices
import WebKit

/// The window of the app. It says if the extension is on, and opens the settings of Safari.
class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let extensionId = Bundle.main.bundleIdentifier! + ".Extension"

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()
        webView.navigationDelegate = self
        webView.configuration.userContentController.add(self, name: "controller")
        let page = Bundle.main.url(forResource: "Main", withExtension: "html")!
        webView.loadFileURL(page, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionId) { state, error in
            // Without an answer, the page keeps its text for an unknown state.
            guard let state else {
                NSLog("The state of the extension is not known: \(String(describing: error))")
                return
            }
            DispatchQueue.main.async {
                webView.evaluateJavaScript("show(\(state.isEnabled))")
            }
        }
    }

    /// The page sends one message: the click on its button.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionId) { error in
            if let error { NSLog("Safari does not open its settings: \(error)") }
            DispatchQueue.main.async {
                NSApplication.shared.terminate(nil)
            }
        }
    }
}
