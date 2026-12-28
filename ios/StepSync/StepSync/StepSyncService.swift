import Foundation

/// Sends Health's daily step totals to the accountability app's Apps Script link, the same link the
/// "Send steps" Shortcut uses: GET ?action=steps&user=…&tz=…&count=…&date=YYYY-MM-DD.
/// The script replaces that day's row, so this app and the Shortcut can both run without doubling.
@MainActor
final class StepSyncService: ObservableObject {
    static let shared = StepSyncService()

    enum Reason { case opened, manual, background }

    /// How many days back each sync looks (today included). Late Apple Watch data gets picked up.
    static let daysBack = 7

    @Published var scriptURL: String { didSet { defaults.set(scriptURL, forKey: Keys.scriptURL) } }
    @Published var userID: String { didSet { defaults.set(userID, forKey: Keys.userID) } }
    @Published private(set) var days: [DaySteps] = []
    @Published private(set) var sent: [String: Int]
    @Published private(set) var lastSync: Date?
    @Published private(set) var message: String?
    @Published private(set) var isError = false
    @Published private(set) var isSyncing = false

    private let defaults = UserDefaults.standard

    private enum Keys {
        static let scriptURL = "scriptURL"
        static let userID = "userID"
        static let sent = "sentSteps"
        static let lastSync = "lastSync"
    }

    private init() {
        let saved = UserDefaults.standard
        scriptURL = saved.string(forKey: Keys.scriptURL) ?? ""
        userID = saved.string(forKey: Keys.userID) ?? ""
        sent = (saved.dictionary(forKey: Keys.sent) as? [String: Int]) ?? [:]
        lastSync = saved.object(forKey: Keys.lastSync) as? Date
    }

    var isConfigured: Bool { endpoint != nil && !trimmedUser.isEmpty }

    private var trimmedUser: String { userID.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }

    private var endpoint: URL? {
        let text = scriptURL.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: text), url.scheme == "https", url.host != nil else { return nil }
        return url
    }

    /// Fills the script link and user id from the "sync link" that the web app's Apple Health page copies,
    /// e.g. https://script.google.com/macros/s/…/exec?action=steps&user=manas&tz=…&count=
    /// Returns false when the text isn't such a link.
    @discardableResult
    func applySyncLink(_ text: String) -> Bool {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var parts = URLComponents(string: trimmed), parts.scheme == "https", parts.host != nil,
              let user = parts.queryItems?.first(where: { $0.name == "user" })?.value, !user.isEmpty
        else { return false }
        parts.query = nil
        parts.fragment = nil
        guard let base = parts.string else { return false }
        scriptURL = base
        userID = user
        return true
    }

    /// Reads the last few days from Health and sends what changed (everything on a manual sync).
    func sync(reason: Reason) async {
        guard !isSyncing else { return }
        guard isConfigured, let endpoint else {
            setMessage("Add your sync link in Settings to start.", error: reason == .manual)
            return
        }
        isSyncing = true
        defer { isSyncing = false }

        do {
            try await HealthSteps.shared.requestAccess()
            let totals = try await HealthSteps.shared.dailyTotals(days: Self.daysBack)
            days = totals
            let today = HealthSteps.dayString(Date())
            let toSend = totals.filter { reason == .manual || $0.date == today || sent[$0.date] != $0.steps }

            if totals.isEmpty {
                setMessage("Health has no steps for the last \(Self.daysBack) days. If that's wrong, allow Steps for Step Sync in the Health app under Sharing, then Apps.", error: true)
                return
            }

            for day in toSend {
                try await send(day, to: endpoint)
                sent[day.date] = day.steps
            }
            // Keep only recent days.
            let keep = Set(totals.map(\.date))
            sent = sent.filter { keep.contains($0.key) }
            defaults.set(sent, forKey: Keys.sent)

            lastSync = Date()
            defaults.set(lastSync, forKey: Keys.lastSync)
            setMessage(toSend.isEmpty ? "Up to date." : "Sent \(toSend.count) day\(toSend.count == 1 ? "" : "s").", error: false)
        } catch HealthStepsError.locked {
            setMessage(HealthStepsError.locked.errorDescription, error: reason == .manual)
        } catch {
            setMessage(error.localizedDescription, error: true)
        }
    }

    private func send(_ day: DaySteps, to endpoint: URL) async throws {
        let query = [
            ("action", "steps"),
            ("user", trimmedUser),
            ("tz", TimeZone.current.identifier),
            ("count", String(day.steps)),
            ("date", day.date),
        ].map { "\($0.0)=\(Self.encode($0.1))" }.joined(separator: "&")

        guard var parts = URLComponents(url: endpoint, resolvingAgainstBaseURL: false) else { throw SyncError.badLink }
        parts.percentEncodedQuery = query
        guard let url = parts.url else { throw SyncError.badLink }

        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.httpMethod = "GET"
        // Apps Script answers with a redirect to googleusercontent.com; URLSession follows it.
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            throw SyncError.http(http.statusCode)
        }
        guard let reply = try? JSONDecoder().decode(ScriptReply.self, from: data) else {
            throw SyncError.notJSON
        }
        if reply.ok == false { throw SyncError.script(reply.error ?? "unknown error") }
    }

    private func setMessage(_ text: String?, error: Bool) {
        message = text
        isError = error
    }

    /// Percent-encodes a query value, including "+" and "&", which Apps Script would misread.
    private static func encode(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }
}

private struct ScriptReply: Decodable {
    let ok: Bool?
    let saved: Bool?
    let error: String?
}

enum SyncError: LocalizedError {
    case badLink
    case http(Int)
    case notJSON
    case script(String)

    var errorDescription: String? {
        switch self {
        case .badLink: return "The script link in Settings doesn't look right."
        case .http(let code): return "The script link answered with error \(code)."
        case .notJSON: return "The script link didn't answer as expected. Check that it's the /exec link from the accountability app."
        case .script(let text): return "The script said: \(text)"
        }
    }
}
