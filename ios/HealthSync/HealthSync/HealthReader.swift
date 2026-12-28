import CoreLocation
import Foundation
import HealthKit

/// One day's step total (iPhone and Apple Watch counted once), for the accountability app's 7k steps item.
struct DaySteps: Identifiable, Equatable {
    let date: String   // YYYY-MM-DD in the phone's time zone
    let steps: Int
    var id: String { date }
}

/// Rows ready for the Sheet, as text, in the column order of each Health tab (after user_id).
struct HealthBatch {
    var daily: [[String]] = []
    var workouts: [[String]] = []
    var sleep: [[String]] = []

    var isEmpty: Bool { daily.isEmpty && workouts.isEmpty && sleep.isEmpty }
    var count: Int { daily.count + workouts.count + sleep.count }
}

/// A short look at a recent workout, for the app's own screen.
struct WorkoutSummary: Identifiable {
    let id: String
    let name: String
    let start: Date
    let minutes: Double
    let meters: Double?
    let kcal: Double?
}

enum HealthReaderError: LocalizedError {
    case unavailable
    case locked

    var errorDescription: String? {
        switch self {
        case .unavailable: return "Apple Health isn't available on this device."
        case .locked: return "Health data can't be read while the iPhone is locked."
        }
    }
}

final class HealthReader {
    static let shared = HealthReader()

    private let store = HKHealthStore()

    // MARK: Permission

    /// Shows Apple's permission sheet for any type not asked about yet; otherwise returns at once.
    /// iOS never tells an app whether reading was allowed: a type that's off just reads as empty.
    func requestAccess(for categories: Set<HealthCategory>) async throws {
        guard HKHealthStore.isHealthDataAvailable() else { throw HealthReaderError.unavailable }
        try await store.requestAuthorization(toShare: [], read: HealthCatalog.readTypes(for: categories))
    }

    // MARK: Steps

    /// Daily step totals for the days from `start` to now, oldest first. Days with no data are left out.
    func dailySteps(from start: Date) async throws -> [DaySteps] {
        let def = HealthCatalog.metrics.first(where: { $0.key == "steps" })!
        return try await dailyValues(def, from: start).compactMap { row in
            guard let v = row.value else { return nil }
            return DaySteps(date: row.date, steps: Int(v.rounded()))
        }
    }

    // MARK: Everything

    /// Reads every enabled category for the days from `start` up to `end` (now by default).
    func batch(from start: Date, to end: Date = Date(), categories: Set<HealthCategory>) async throws -> (HealthBatch, [WorkoutSummary]) {
        var batch = HealthBatch()
        var recent: [WorkoutSummary] = []

        for def in HealthCatalog.metrics where categories.contains(def.category) {
            do {
                for row in try await dailyValues(def, from: start, to: end) {
                    if let v = row.value { batch.daily.append([row.date, row.key, Self.number(v * def.scale), def.unitLabel]) }
                }
            } catch HealthReaderError.locked {
                throw HealthReaderError.locked
            } catch {
                // One type failing (say, not offered on this iPhone) doesn't stop the rest.
            }
        }
        if categories.contains(.mindfulness) {
            batch.daily += try await mindfulMinutes(from: start, to: end)
        }
        if categories.contains(.sleep) {
            batch.sleep = try await sleepNights(from: start, to: end)
        }
        if categories.contains(.workouts) {
            let reader = WorkoutReader(store: store)
            let found = try await reader.workouts(from: start, to: end)
            batch.workouts = found.map(\.row)
            recent = found.map(\.summary)
        }
        return (batch, recent)
    }

    // MARK: Daily values

    private struct DayValue {
        let date: String
        let key: String
        let value: Double?
    }

    /// One value per day (or three for average/low/high) for a metric.
    private func dailyValues(_ def: MetricDef, from start: Date, to end: Date = Date()) async throws -> [DayValue] {
        let type = HKQuantityType(def.type)
        let options: HKStatisticsOptions
        switch def.kind {
        case .sum: options = .cumulativeSum
        case .average: options = .discreteAverage
        case .averageMinMax: options = [.discreteAverage, .discreteMin, .discreteMax]
        case .latest: options = .mostRecent
        }
        let startDay = Calendar.current.startOfDay(for: start)
        let predicate = HKQuery.predicateForSamples(withStart: startDay, end: end, options: .strictStartDate)
        let descriptor = HKStatisticsCollectionQueryDescriptor(
            predicate: HKSamplePredicate.quantitySample(type: type, predicate: predicate),
            options: options,
            anchorDate: startDay,
            intervalComponents: DateComponents(day: 1)
        )
        let collection: HKStatisticsCollection
        do {
            collection = try await descriptor.result(for: store)
        } catch let error as HKError where error.code == .errorDatabaseInaccessible {
            throw HealthReaderError.locked
        }

        var out: [DayValue] = []
        collection.enumerateStatistics(from: startDay, to: end.addingTimeInterval(-1)) { stats, _ in
            let day = Self.dayString(stats.startDate)
            switch def.kind {
            case .sum:
                if let q = stats.sumQuantity() { out.append(DayValue(date: day, key: def.key, value: q.doubleValue(for: def.unit))) }
            case .average:
                if let q = stats.averageQuantity() { out.append(DayValue(date: day, key: def.key, value: q.doubleValue(for: def.unit))) }
            case .latest:
                if let q = stats.mostRecentQuantity() { out.append(DayValue(date: day, key: def.key, value: q.doubleValue(for: def.unit))) }
            case .averageMinMax:
                if let q = stats.averageQuantity() { out.append(DayValue(date: day, key: def.key, value: q.doubleValue(for: def.unit))) }
                if let q = stats.minimumQuantity() { out.append(DayValue(date: day, key: def.key + "_min", value: q.doubleValue(for: def.unit))) }
                if let q = stats.maximumQuantity() { out.append(DayValue(date: day, key: def.key + "_max", value: q.doubleValue(for: def.unit))) }
            }
        }
        return out
    }

    // MARK: Mindful minutes

    private func mindfulMinutes(from start: Date, to end: Date) async throws -> [[String]] {
        let samples = try await categorySamples(.mindfulSession, from: Calendar.current.startOfDay(for: start), to: end)
        var minutes: [String: Double] = [:]
        for s in samples {
            minutes[Self.dayString(s.startDate), default: 0] += s.endDate.timeIntervalSince(s.startDate) / 60
        }
        return minutes.keys.sorted().map { [$0, "mindful_minutes", Self.number(minutes[$0]!), "min"] }
    }

    // MARK: Sleep

    /// One row per night: [night, start, end, in_bed, asleep, core, deep, rem, awake, source].
    /// A night is filed under the date it ends on; anything ending after 6 PM counts toward the next date.
    /// When several sources (iPhone, Apple Watch, a sleep app) recorded the same night, the one with the most
    /// sleep is used, so nothing is counted twice.
    private func sleepNights(from start: Date, to end: Date) async throws -> [[String]] {
        let from = Calendar.current.startOfDay(for: start).addingTimeInterval(-24 * 3600)
        let samples = try await categorySamples(.sleepAnalysis, from: from, to: end)
        let firstNight = Self.dayString(start)
        let lastNight = Self.dayString(end.addingTimeInterval(-1))

        // night -> source -> samples
        var nights: [String: [String: [HKCategorySample]]] = [:]
        for s in samples {
            let night = Self.dayString(s.endDate.addingTimeInterval(6 * 3600))
            guard night >= firstNight, night <= lastNight else { continue }
            nights[night, default: [:]][s.sourceRevision.source.name, default: []].append(s)
        }

        var rows: [[String]] = []
        for night in nights.keys.sorted() {
            guard let bySource = nights[night] else { continue }
            var best: (source: String, totals: SleepTotals)?
            var inBed = 0.0
            for (source, list) in bySource {
                let t = SleepTotals(list)
                inBed = max(inBed, t.inBed)
                if best == nil || t.asleep > best!.totals.asleep { best = (source, t) }
            }
            guard let chosen = best, chosen.totals.asleep > 0 || inBed > 0 else { continue }
            let t = chosen.totals
            let bed = inBed > 0 ? inBed : t.span
            rows.append([
                night, Self.isoString(t.start), Self.isoString(t.end),
                Self.number(bed), Self.number(t.asleep), Self.number(t.core), Self.number(t.deep),
                Self.number(t.rem), Self.number(t.awake), chosen.source,
            ])
        }
        return rows
    }

    private struct SleepTotals {
        var inBed = 0.0, asleep = 0.0, core = 0.0, deep = 0.0, rem = 0.0, awake = 0.0
        var start = Date.distantFuture, end = Date.distantPast
        var span: Double { max(0, end.timeIntervalSince(start) / 60) }

        init(_ samples: [HKCategorySample]) {
            for s in samples {
                let m = s.endDate.timeIntervalSince(s.startDate) / 60
                start = min(start, s.startDate)
                end = max(end, s.endDate)
                guard let stage = HKCategoryValueSleepAnalysis(rawValue: s.value) else { continue }
                switch stage {
                case .inBed: inBed += m
                case .awake: awake += m
                case .asleepCore: core += m; asleep += m
                case .asleepDeep: deep += m; asleep += m
                case .asleepREM: rem += m; asleep += m
                case .asleepUnspecified: asleep += m
                default: break
                }
            }
        }
    }

    // MARK: Helpers

    private func categorySamples(_ id: HKCategoryTypeIdentifier, from start: Date, to end: Date) async throws -> [HKCategorySample] {
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: [])
        let descriptor = HKSampleQueryDescriptor(
            predicates: [.categorySample(type: HKCategoryType(id), predicate: predicate)],
            sortDescriptors: [SortDescriptor(\.startDate)]
        )
        do {
            return try await descriptor.result(for: store)
        } catch let error as HKError where error.code == .errorDatabaseInaccessible {
            throw HealthReaderError.locked
        }
    }

    static func dayString(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    /// Local time with its offset, e.g. 2026-12-27T07:05:00-08:00.
    static func isoString(_ date: Date) -> String {
        let f = ISO8601DateFormatter()
        f.timeZone = TimeZone.current
        f.formatOptions = [.withInternetDateTime]
        return f.string(from: date)
    }

    /// A number as plain text: whole numbers without decimals, others to 2 places.
    static func number(_ v: Double) -> String {
        guard v.isFinite else { return "" }
        if abs(v - v.rounded()) < 0.005 { return String(Int(v.rounded())) }
        return String(format: "%.2f", locale: Locale(identifier: "en_US_POSIX"), v)
    }
}
