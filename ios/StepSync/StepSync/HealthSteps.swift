import Foundation
import HealthKit

/// One day's step total, as Health shows it (iPhone and Apple Watch counted once).
struct DaySteps: Identifiable, Equatable {
    let date: String   // YYYY-MM-DD in the phone's time zone
    let steps: Int
    var id: String { date }
}

enum HealthStepsError: LocalizedError {
    case unavailable
    case locked

    var errorDescription: String? {
        switch self {
        case .unavailable: return "Apple Health isn't available on this device."
        case .locked: return "Health data can't be read while the iPhone is locked."
        }
    }
}

final class HealthSteps {
    static let shared = HealthSteps()

    private let store = HKHealthStore()
    private let stepType = HKQuantityType(.stepCount)

    /// Shows Apple's permission sheet the first time; later calls return at once.
    /// iOS never tells an app whether reading was allowed: if Steps is off, totals just come back empty.
    func requestAccess() async throws {
        guard HKHealthStore.isHealthDataAvailable() else { throw HealthStepsError.unavailable }
        try await store.requestAuthorization(toShare: [], read: [stepType])
    }

    /// Daily totals for the last `days` days, today included, oldest first.
    /// Days with no step data at all are left out, so they never overwrite a real count with 0.
    func dailyTotals(days: Int) async throws -> [DaySteps] {
        guard HKHealthStore.isHealthDataAvailable() else { throw HealthStepsError.unavailable }
        let calendar = Calendar.current
        let now = Date()
        let startOfToday = calendar.startOfDay(for: now)
        guard let start = calendar.date(byAdding: .day, value: -(days - 1), to: startOfToday) else { return [] }

        let predicate = HKQuery.predicateForSamples(withStart: start, end: nil, options: .strictStartDate)
        let descriptor = HKStatisticsCollectionQueryDescriptor(
            predicate: HKSamplePredicate.quantitySample(type: stepType, predicate: predicate),
            options: .cumulativeSum,
            anchorDate: startOfToday,
            intervalComponents: DateComponents(day: 1)
        )

        let collection: HKStatisticsCollection
        do {
            collection = try await descriptor.result(for: store)
        } catch let error as HKError where error.code == .errorDatabaseInaccessible {
            throw HealthStepsError.locked
        }

        var out: [DaySteps] = []
        collection.enumerateStatistics(from: start, to: now) { stats, _ in
            guard let sum = stats.sumQuantity() else { return }
            let steps = Int(sum.doubleValue(for: .count()).rounded())
            out.append(DaySteps(date: Self.dayString(stats.startDate), steps: steps))
        }
        return out
    }

    static func dayString(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }
}
