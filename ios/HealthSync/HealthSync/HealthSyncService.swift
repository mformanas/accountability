import Foundation
import Security
import UIKit

/// Sends Apple Health to the accountability app's Google Sheet, through the Sheet's Apps Script link:
///  - Daily steps with GET ?action=steps&user=…&tz=…&count=…&date=YYYY-MM-DD, which ticks the app's 7k steps item
///    (the link the old Send steps Shortcut used, unchanged).
///  - Everything else with one POST { action: "health", user, daily, workouts, sleep }, into the health_daily,
///    health_workouts and health_sleep tabs. Rows with the same keys are replaced, so sending again never doubles.
@MainActor
final class HealthSyncService: ObservableObject {
    static let shared = HealthSyncService()

    enum Reason { case opened, manual, background }

    /// How many days back an everyday sync looks (today included), so late Apple Watch data gets picked up.
    static let daysBack = 7
    /// Rows per request, so one request never runs too long for the script.
    static let rowsPerRequest = 1500

    struct TodayFigure: Identifiable {
        let id: String
        let label: String
        let value: String
    }

    @Published var scriptURL: String { didSet { defaults.set(scriptURL, forKey: Keys.scriptURL) } }
    @Published var userID: String { didSet { defaults.set(userID, forKey: Keys.userID) } }
    /// The person's private code from the sync link (code=…). Kept in the Keychain, not in settings. Empty for a link
    /// made before codes existed: then nothing is sent, and the script works as it did.
    @Published private(set) var syncCode: String { didSet { SyncCodeStore.save(syncCode) } }
    @Published var categories: Set<HealthCategory> {
        didSet { defaults.set(categories.map(\.rawValue).sorted(), forKey: Keys.categories) }
    }
    @Published private(set) var today: [TodayFigure] = []
    @Published private(set) var recentWorkouts: [WorkoutSummary] = []
    @Published private(set) var lastSync: Date?
    @Published private(set) var message: String?
    @Published private(set) var isError = false
    @Published private(set) var isSyncing = false
    @Published private(set) var progress: String?
    /// True while a history send runs (it can be stopped).
    @Published private(set) var isSendingHistory = false
    /// Where "Send all my history" picks up: the start of the next 30 days it hasn't sent. Nil when it isn't partway.
    @Published private(set) var allHistoryResume: Date?

    private let defaults = UserDefaults.standard
    private var sentSteps: [String: Int]

    private enum Keys {
        static let scriptURL = "scriptURL"
        static let userID = "userID"
        static let sent = "sentSteps"
        static let lastSync = "lastSync"
        static let categories = "categories"
        static let allHistoryResume = "allHistoryResume"
    }

    private var historyTask: Task<Void, Never>?

    private init() {
        let saved = UserDefaults.standard
        scriptURL = saved.string(forKey: Keys.scriptURL) ?? ""
        userID = saved.string(forKey: Keys.userID) ?? ""
        syncCode = SyncCodeStore.load()
        sentSteps = (saved.dictionary(forKey: Keys.sent) as? [String: Int]) ?? [:]
        lastSync = saved.object(forKey: Keys.lastSync) as? Date
        allHistoryResume = saved.object(forKey: Keys.allHistoryResume) as? Date
        if let list = saved.stringArray(forKey: Keys.categories) {
            categories = Set(list.compactMap(HealthCategory.init(rawValue:)))
        } else {
            categories = Set(HealthCategory.allCases)
        }
    }

    var isConfigured: Bool { endpoint != nil && !trimmedUser.isEmpty }

    private var trimmedUser: String { userID.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }

    private var trimmedCode: String { syncCode.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// True once the link in use carries a private code.
    var hasSyncCode: Bool { !trimmedCode.isEmpty }

    private var endpoint: URL? {
        let text = scriptURL.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: text), url.scheme == "https", url.host != nil else { return nil }
        return url
    }

    /// Fills the script link and user id from the "sync link" that the web app's Apple Health page copies,
    /// e.g. https://script.google.com/macros/s/…/exec?action=steps&user=manas&code=…&tz=…&count=
    /// The link replaces the whole setup, so a link with no code also clears an earlier code.
    @discardableResult
    func applySyncLink(_ text: String) -> Bool {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var parts = URLComponents(string: trimmed), parts.scheme == "https", parts.host != nil,
              let user = parts.queryItems?.first(where: { $0.name == "user" })?.value, !user.isEmpty
        else { return false }
        let code = parts.queryItems?.first(where: { $0.name == "code" })?.value ?? ""
        parts.query = nil
        parts.fragment = nil
        guard let base = parts.string else { return false }
        scriptURL = base
        userID = user
        syncCode = code.trimmingCharacters(in: .whitespacesAndNewlines)
        return true
    }

    // MARK: Syncing

    /// The everyday sync: the last week of everything enabled.
    func sync(reason: Reason) async {
        let start = Calendar.current.date(byAdding: .day, value: -(Self.daysBack - 1), to: Date()) ?? Date()
        await run(from: start, reason: reason, history: false)
    }

    /// Starts sending older data, e.g. the last year, in the background of the screen (it can be stopped).
    func startHistory(days: Int) {
        startHistoryTask { service in
            await service.waitForRunningSync()
            let today = Calendar.current.startOfDay(for: Date())
            let start = Calendar.current.date(byAdding: .day, value: -(days - 1), to: today) ?? today
            await service.run(from: start, reason: .manual, history: true)
        }
    }

    /// Sends everything Apple Health holds, from its oldest sample up to now, 30 days at a time (oldest first).
    /// After each 30 days it remembers where it got to, so a stop, a closed app or a lost connection carries on
    /// from there next time. Days sent twice replace their rows in the Sheet, so nothing doubles.
    func startAllHistory(fromScratch: Bool = false) {
        if fromScratch { setAllHistoryResume(nil) }
        startHistoryTask { service in
            await service.waitForRunningSync()
            var found = service.allHistoryResume
            if found == nil {
                service.progress = "Finding your oldest Apple Health data…"
                do {
                    try await HealthReader.shared.requestAccess(for: service.categories)
                    found = try await HealthReader.shared.oldestSampleDate(for: service.categories)
                } catch {
                    service.progress = nil
                    service.setMessage(error.localizedDescription, error: true)
                    return
                }
                service.progress = nil
            }
            guard let start = found else {
                service.setMessage("Apple Health has nothing this app can read yet.", error: true)
                return
            }
            await service.run(from: start, reason: .manual, history: true, resumable: true)
        }
    }

    /// Stops a history send after the request that's under way. What was sent stays sent.
    func stopHistory() {
        historyTask?.cancel()
    }

    private func startHistoryTask(_ work: @escaping @MainActor (HealthSyncService) async -> Void) {
        guard !isSendingHistory else { return }
        isSendingHistory = true
        historyTask = Task { [weak self] in
            guard let self else { return }
            // Health can't be read while the iPhone is locked, so keep the screen on until it's done.
            UIApplication.shared.isIdleTimerDisabled = true
            await work(self)
            UIApplication.shared.isIdleTimerDisabled = false
            self.isSendingHistory = false
            self.historyTask = nil
        }
    }

    private func waitForRunningSync() async {
        var waited = 0
        while isSyncing && waited < 240 && !Task.isCancelled {
            progress = "Waiting for the current sync to finish…"
            try? await Task.sleep(nanoseconds: 500_000_000)
            waited += 1
        }
    }

    private func setAllHistoryResume(_ date: Date?) {
        allHistoryResume = date
        if let date { defaults.set(date, forKey: Keys.allHistoryResume) } else { defaults.removeObject(forKey: Keys.allHistoryResume) }
    }

    private func run(from start: Date, reason: Reason, history: Bool, resumable: Bool = false) async {
        guard !isSyncing else {
            if reason == .manual { setMessage("A sync is already running. Try again in a moment.", error: true) }
            return
        }
        guard isConfigured, let endpoint else {
            setMessage("Add your sync link in Settings to start.", error: reason == .manual)
            return
        }
        isSyncing = true
        progress = "Reading Apple Health…"
        defer {
            isSyncing = false
            progress = nil
        }

        do {
            let reader = HealthReader.shared
            try await reader.requestAccess(for: categories)

            // 1. Steps for the 7k steps item (the last week only; older days don't change the checklist much).
            let stepStart = history ? max(start, Calendar.current.date(byAdding: .day, value: -(Self.daysBack - 1), to: Date())!) : start
            let steps = try await reader.dailySteps(from: stepStart)
            let todayKey = HealthReader.dayString(Date())
            for day in steps where reason == .manual || day.date == todayKey || sentSteps[day.date] != day.steps {
                try await sendSteps(day, to: endpoint)
                sentSteps[day.date] = day.steps
            }
            let keep = Set(steps.map(\.date))
            sentSteps = sentSteps.filter { keep.contains($0.key) }
            defaults.set(sentSteps, forKey: Keys.sent)

            // 2. Everything else: the whole range for an everyday sync, a month at a time for history.
            var changed = 0
            var totals = (daily: 0, workouts: 0, sleep: 0)
            let windows = history ? Self.windows(from: start, days: 30) : [(start, Date())]
            var stoppedAt: Date?
            for (w, window) in windows.enumerated() {
                if history && Task.isCancelled {
                    stoppedAt = window.0
                    break
                }
                if history {
                    let label = window.0.formatted(.dateTime.month(.abbreviated).day().year())
                    progress = "Sending from \(label) (\(w + 1) of \(windows.count))…"
                }
                let (batch, workouts) = try await reader.batch(from: window.0, to: window.1, categories: categories)
                if !history { updateScreen(batch: batch, workouts: workouts, todayKey: todayKey) }
                totals.daily += batch.daily.count
                totals.workouts += batch.workouts.count
                totals.sleep += batch.sleep.count
                for chunk in Self.chunks(batch) {
                    changed += try await sendHealth(chunk, to: endpoint)
                }
                if resumable { setAllHistoryResume(window.1) }
            }

            lastSync = Date()
            defaults.set(lastSync, forKey: Keys.lastSync)
            if let stoppedAt {
                let label = stoppedAt.formatted(.dateTime.month(.abbreviated).day().year())
                setMessage(resumable
                           ? "Stopped. Everything before \(label) is sent; Carry on picks up from there."
                           : "Stopped. Everything before \(label) is sent.", error: false)
            } else if history {
                if resumable { setAllHistoryResume(nil) }
                setMessage("Done: \(totals.daily) daily values, \(totals.workouts) workouts and \(totals.sleep) nights read from Apple Health; \(changed) rows were new or changed in your Sheet.", error: false)
            } else {
                setMessage(changed == 0 ? "Up to date." : "Sent \(changed) new or changed rows.", error: false)
            }
        } catch HealthReaderError.locked {
            setMessage(HealthReaderError.locked.errorDescription, error: reason == .manual)
        } catch let error where Task.isCancelled || (error as? URLError)?.code == .cancelled || error is CancellationError {
            // Stopped in the middle of a request. The 30 days under way are sent again next time.
            setMessage(resumable ? "Stopped. Carry on picks up where it left off." : "Stopped.", error: false)
        } catch {
            setMessage(error.localizedDescription, error: true)
        }
    }

    private func updateScreen(batch: HealthBatch, workouts: [WorkoutSummary], todayKey: String) {
        let values = Dictionary(batch.daily.filter { $0[0] == todayKey }.map { ($0[1], $0[2]) }, uniquingKeysWith: { _, b in b })
        func number(_ key: String) -> Double? { values[key].flatMap(Double.init) }
        var figures: [TodayFigure] = []
        if let v = number("steps") { figures.append(TodayFigure(id: "steps", label: "Steps", value: v.formatted(.number.precision(.fractionLength(0))))) }
        if let v = number("active_energy") { figures.append(TodayFigure(id: "move", label: "Move", value: "\(Int(v.rounded())) kcal")) }
        if let v = number("exercise_minutes") { figures.append(TodayFigure(id: "exercise", label: "Exercise", value: "\(Int(v.rounded())) min")) }
        if let v = number("stand_minutes") { figures.append(TodayFigure(id: "stand", label: "Stand", value: "\(Int(v.rounded())) min")) }
        if let v = number("resting_heart_rate") { figures.append(TodayFigure(id: "rhr", label: "Resting heart rate", value: "\(Int(v.rounded())) bpm")) }
        if let night = batch.sleep.first(where: { $0[0] == todayKey }), let asleep = Double(night[4]) {
            let m = Int(asleep.rounded())
            figures.append(TodayFigure(id: "sleep", label: "Sleep last night", value: "\(m / 60) h \(m % 60) min"))
        }
        today = figures
        recentWorkouts = workouts.sorted { $0.start > $1.start }
    }

    /// Day-aligned ranges of `days` days from `start` up to now, oldest first.
    private static func windows(from start: Date, days: Int) -> [(Date, Date)] {
        let cal = Calendar.current
        var out: [(Date, Date)] = []
        var from = cal.startOfDay(for: start)
        let now = Date()
        while from < now {
            let to = min(cal.date(byAdding: .day, value: days, to: from) ?? now, now)
            out.append((from, to))
            from = to
        }
        return out
    }

    private static func chunks(_ batch: HealthBatch) -> [HealthBatch] {
        var out: [HealthBatch] = []
        var current = HealthBatch()
        func flushIfFull() {
            if current.count >= rowsPerRequest {
                out.append(current)
                current = HealthBatch()
            }
        }
        for r in batch.workouts { current.workouts.append(r); flushIfFull() }
        for r in batch.sleep { current.sleep.append(r); flushIfFull() }
        for r in batch.daily { current.daily.append(r); flushIfFull() }
        if !current.isEmpty || out.isEmpty { out.append(current) }
        return out
    }

    // MARK: Requests

    private func sendSteps(_ day: DaySteps, to endpoint: URL) async throws {
        let fields = [
            ("action", "steps"),
            ("user", trimmedUser),
            ("tz", TimeZone.current.identifier),
            ("count", String(day.steps)),
            ("date", day.date),
        ] + (hasSyncCode ? [("code", trimmedCode)] : [])
        let query = fields.map { "\($0.0)=\(Self.encode($0.1))" }.joined(separator: "&")

        guard var parts = URLComponents(url: endpoint, resolvingAgainstBaseURL: false) else { throw SyncError.badLink }
        parts.percentEncodedQuery = query
        guard let url = parts.url else { throw SyncError.badLink }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.httpMethod = "GET"
        _ = try await perform(request)
    }

    /// Returns how many rows the script added or changed.
    private func sendHealth(_ batch: HealthBatch, to endpoint: URL) async throws -> Int {
        if batch.isEmpty { return 0 }
        var body: [String: Any] = [
            "action": "health",
            "user": trimmedUser,
            "daily": batch.daily,
            "workouts": batch.workouts,
            "sleep": batch.sleep,
        ]
        if hasSyncCode { body["code"] = trimmedCode }
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 120)
        request.httpMethod = "POST"
        // Same as the web app: JSON sent as plain text. Apps Script answers with a redirect that URLSession follows.
        request.setValue("text/plain;charset=utf-8", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let reply = try await perform(request)
        return ["daily", "workouts", "sleep"].reduce(0) { $0 + ((reply[$1] as? NSNumber)?.intValue ?? 0) }
    }

    private func perform(_ request: URLRequest) async throws -> [String: Any] {
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            throw SyncError.http(http.statusCode)
        }
        guard let reply = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            throw SyncError.notJSON
        }
        if (reply["ok"] as? Bool) == false {
            let text = reply["error"] as? String ?? "unknown error"
            // A script deployed before the Health tabs existed doesn't know the "health" action yet.
            if text.contains("Unknown tab") || text.contains("Unknown action") { throw SyncError.scriptNeedsUpdate }
            throw SyncError.script(text)
        }
        return reply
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

enum SyncError: LocalizedError {
    case badLink
    case http(Int)
    case notJSON
    case script(String)
    case scriptNeedsUpdate

    var errorDescription: String? {
        switch self {
        case .badLink: return "The script link in Settings doesn't look right."
        case .http(let code): return "The script link answered with error \(code)."
        case .notJSON: return "The script link didn't answer as expected. Check that it's the /exec link from the accountability app."
        case .script(let text): return "The script said: \(text)"
        case .scriptNeedsUpdate: return "Steps were sent, but the Sheet's script needs its Health Sync update before the rest can be saved. The steps are in ios/README.md."
        }
    }
}


/// Keeps the private code from the sync link in the Keychain. It is readable after the phone's first unlock, so
/// background syncs can send it, and it stays on this phone (not in backups to other devices).
enum SyncCodeStore {
    private static let service = "HealthSync.syncCode"
    private static let account = "default"

    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account]
    }

    static func load() -> String {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data, let text = String(data: data, encoding: .utf8) else { return "" }
        return text
    }

    static func save(_ code: String) {
        SecItemDelete(query as CFDictionary)
        let trimmed = code.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, let data = trimmed.data(using: .utf8) else { return }
        var q = query
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
}
