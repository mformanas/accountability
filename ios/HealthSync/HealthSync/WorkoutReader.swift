import CoreLocation
import Foundation
import HealthKit

/// Reads Apple Health workouts with everything they carry, as rows for the health_workouts tab:
/// [workout_id, date, start, end, type, indoor, duration_min, distance_m, active_kcal, total_kcal, avg_hr, max_hr,
///  elevation_m, avg_power_w, max_power_w, avg_cadence, avg_speed_mps, laps, strokes, pool_length_m, source, details_json]
/// details_json holds the rest: every statistic, metadata, heart rate zones, mile splits, laps, activities and the route.
struct WorkoutReader {
    let store: HKHealthStore

    struct Found {
        let row: [String]
        let summary: WorkoutSummary
    }

    private static let distanceTypes: [HKQuantityTypeIdentifier] = [
        .distanceWalkingRunning, .distanceCycling, .distanceSwimming, .distanceWheelchair, .distanceDownhillSnowSports,
    ]
    private static let metersPerMile = 1609.344

    func workouts(from start: Date, to end: Date = Date()) async throws -> [Found] {
        let predicate = HKQuery.predicateForSamples(withStart: Calendar.current.startOfDay(for: start), end: end, options: .strictStartDate)
        let descriptor = HKSampleQueryDescriptor(
            predicates: [.workout(predicate)],
            sortDescriptors: [SortDescriptor(\.startDate)]
        )
        let list: [HKWorkout]
        do {
            list = try await descriptor.result(for: store)
        } catch let error as HKError where error.code == .errorDatabaseInaccessible {
            throw HealthReaderError.locked
        }
        let maxHR = maxHeartRate()
        var out: [Found] = []
        for w in list {
            out.append(await read(w, maxHR: maxHR))
        }
        return out
    }

    // MARK: One workout

    private func read(_ w: HKWorkout, maxHR: Double?) async -> Found {
        let n = HealthReader.number
        var details: [String: Any] = [:]

        // Every statistic the workout has: sum, average, min, max in a set unit.
        var stats: [String: [String: Any]] = [:]
        for (type, s) in w.allStatistics {
            guard let known = HealthCatalog.workoutStatUnits[type.identifier] else { continue }
            let (unit, label) = known
            var entry: [String: Any] = ["unit": label]
            if let q = s.sumQuantity() { entry["sum"] = round2(q.doubleValue(for: unit)) }
            if let q = s.averageQuantity() { entry["avg"] = round2(q.doubleValue(for: unit)) }
            if let q = s.minimumQuantity() { entry["min"] = round2(q.doubleValue(for: unit)) }
            if let q = s.maximumQuantity() { entry["max"] = round2(q.doubleValue(for: unit)) }
            stats[shortName(type.identifier)] = entry
        }
        details["stats"] = stats

        func stat(_ id: HKQuantityTypeIdentifier, _ pick: (HKStatistics) -> HKQuantity?) -> Double? {
            guard let s = w.statistics(for: HKQuantityType(id)), let q = pick(s),
                  let known = HealthCatalog.workoutStatUnits[id.rawValue] else { return nil }
            return q.doubleValue(for: known.0)
        }

        let minutes = w.duration / 60
        var distanceType: HKQuantityTypeIdentifier?
        var meters: Double?
        for id in Self.distanceTypes {
            if let d = stat(id, { $0.sumQuantity() }), d > 0 {
                distanceType = id
                meters = d
                break
            }
        }
        let active = stat(.activeEnergyBurned, { $0.sumQuantity() })
        let basal = stat(.basalEnergyBurned, { $0.sumQuantity() })
        let total: Double? = active.map { $0 + (basal ?? 0) }
        let avgHR = stat(.heartRate, { $0.averageQuantity() })
        let maxHRSeen = stat(.heartRate, { $0.maximumQuantity() })
        let power = stat(.runningPower, { $0.averageQuantity() }) ?? stat(.cyclingPower, { $0.averageQuantity() })
        let powerMax = stat(.runningPower, { $0.maximumQuantity() }) ?? stat(.cyclingPower, { $0.maximumQuantity() })
        var cadence = stat(.cyclingCadence, { $0.averageQuantity() })
        if cadence == nil, let steps = stat(.stepCount, { $0.sumQuantity() }), minutes > 0,
           [.running, .walking, .hiking].contains(w.workoutActivityType) {
            cadence = steps / minutes
        }
        var speed = stat(.runningSpeed, { $0.averageQuantity() }) ?? stat(.cyclingSpeed, { $0.averageQuantity() })
        if speed == nil, let m = meters, w.duration > 0 { speed = m / w.duration }
        let strokes = stat(.swimmingStrokeCount, { $0.sumQuantity() })

        // Metadata: indoor, elevation, pool length, weather and anything else Health keeps.
        let meta = w.metadata ?? [:]
        let indoor = meta[HKMetadataKeyIndoorWorkout] as? Bool
        var elevation = (meta[HKMetadataKeyElevationAscended] as? HKQuantity)?.doubleValue(for: .meter())
        let poolLength = (meta[HKMetadataKeyLapLength] as? HKQuantity)?.doubleValue(for: .meter())
        var metaOut: [String: Any] = [:]
        for (k, v) in meta { metaOut[k.replacingOccurrences(of: "HKMetadataKey", with: "")] = Self.plain(v) }
        details["metadata"] = metaOut

        // Laps and segments the watch marked.
        let events = w.workoutEvents ?? []
        let laps = events.filter { $0.type == .lap }
        if !laps.isEmpty {
            details["laps"] = laps.map { e -> [String: Any] in ["start": HealthReader.isoString(e.dateInterval.start), "seconds": round2(e.dateInterval.duration)] }
        }
        let segments = events.filter { $0.type == .segment }
        if !segments.isEmpty {
            details["segments"] = segments.map { e -> [String: Any] in ["start": HealthReader.isoString(e.dateInterval.start), "seconds": round2(e.dateInterval.duration)] }
        }

        // Parts of a multisport workout.
        if w.workoutActivities.count > 1 {
            details["activities"] = w.workoutActivities.map { a -> [String: Any] in
                ["type": HealthCatalog.workoutName(a.workoutConfiguration.activityType),
                 "start": HealthReader.isoString(a.startDate),
                 "minutes": round2(a.duration / 60)]
            }
        }

        // Heart rate zones (seconds in zones 1 to 5) from the heart rate readings during the workout.
        if let maxHR, let zones = await heartRateZones(w, maxHR: maxHR) {
            details["hr_zones_seconds"] = zones
            details["hr_zones_method"] = "Percent of max heart rate \(Int(maxHR)) (220 minus age): under 60, 60-70, 70-80, 80-90, 90 and up"
        }

        // Mile splits for running, walking, hiking and riding.
        if let distanceType, let m = meters, m >= Self.metersPerMile,
           [.running, .walking, .hiking, .cycling].contains(w.workoutActivityType),
           let splits = await mileSplits(w, type: distanceType), !splits.isEmpty {
            details["splits_mile_seconds"] = splits
        }

        // The route, simplified to at most 300 points, as a Google encoded polyline.
        if let route = await routeLocations(w), route.count >= 2 {
            details["route_polyline"] = Polyline.encode(Self.thin(route, to: 300).map(\.coordinate))
            details["route_points"] = route.count
            if elevation == nil { elevation = Self.climb(route) }
        }

        details["source_app"] = w.sourceRevision.source.name
        if let device = w.device?.name { details["device"] = device }

        let json = (try? JSONSerialization.data(withJSONObject: details, options: [.sortedKeys]))
            .flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        let opt = { (v: Double?) in v.map(n) ?? "" }
        let type = HealthCatalog.workoutName(w.workoutActivityType)
        let row: [String] = [
            w.uuid.uuidString,
            HealthReader.dayString(w.startDate),
            HealthReader.isoString(w.startDate),
            HealthReader.isoString(w.endDate),
            type,
            indoor.map { $0 ? "true" : "false" } ?? "",
            n(minutes),
            opt(meters),
            opt(active),
            opt(total),
            opt(avgHR),
            opt(maxHRSeen),
            opt(elevation),
            opt(power),
            opt(powerMax),
            opt(cadence),
            opt(speed),
            laps.isEmpty ? "" : String(laps.count),
            opt(strokes),
            opt(poolLength),
            w.device?.name ?? w.sourceRevision.source.name,
            json,
        ]
        let summary = WorkoutSummary(id: w.uuid.uuidString, name: type.replacingOccurrences(of: "_", with: " ").capitalized,
                                     start: w.startDate, minutes: minutes, meters: meters, kcal: active)
        return Found(row: row, summary: summary)
    }

    // MARK: Heart rate zones

    private func maxHeartRate() -> Double? {
        guard let dob = try? store.dateOfBirthComponents(), let birth = Calendar.current.date(from: dob),
              let age = Calendar.current.dateComponents([.year], from: birth, to: Date()).year, age > 5, age < 110
        else { return nil }
        return Double(220 - age)
    }

    private func heartRateZones(_ w: HKWorkout, maxHR: Double) async -> [Int]? {
        let predicate = HKQuery.predicateForSamples(withStart: w.startDate, end: w.endDate, options: [])
        let descriptor = HKSampleQueryDescriptor(
            predicates: [.quantitySample(type: HKQuantityType(.heartRate), predicate: predicate)],
            sortDescriptors: [SortDescriptor(\.startDate)]
        )
        guard let samples = try? await descriptor.result(for: store), !samples.isEmpty else { return nil }
        var seconds = [Double](repeating: 0, count: 5)
        let unit = HealthCatalog.perMinute
        for (i, s) in samples.enumerated() {
            let next = i + 1 < samples.count ? samples[i + 1].startDate : w.endDate
            let span = min(60, max(0, next.timeIntervalSince(s.startDate)))
            let pct = s.quantity.doubleValue(for: unit) / maxHR
            let zone = pct < 0.6 ? 0 : pct < 0.7 ? 1 : pct < 0.8 ? 2 : pct < 0.9 ? 3 : 4
            seconds[zone] += span
        }
        return seconds.map { Int($0.rounded()) }
    }

    // MARK: Splits

    /// Seconds for each whole mile, from the distance readings recorded during the workout.
    private func mileSplits(_ w: HKWorkout, type: HKQuantityTypeIdentifier) async -> [Int]? {
        let predicate = HKQuery.predicateForSamples(withStart: w.startDate, end: w.endDate, options: [])
        let descriptor = HKSampleQueryDescriptor(
            predicates: [.quantitySample(type: HKQuantityType(type), predicate: predicate)],
            sortDescriptors: [SortDescriptor(\.startDate)]
        )
        guard let samples = try? await descriptor.result(for: store), !samples.isEmpty else { return nil }
        var splits: [Int] = []
        var covered = 0.0
        var boundary = Self.metersPerMile
        var lastCross = w.startDate
        for s in samples {
            let d = s.quantity.doubleValue(for: .meter())
            guard d > 0 else { continue }
            while covered + d >= boundary {
                let f = (boundary - covered) / d
                let cross = s.startDate.addingTimeInterval(f * s.endDate.timeIntervalSince(s.startDate))
                splits.append(Int(cross.timeIntervalSince(lastCross).rounded()))
                lastCross = cross
                boundary += Self.metersPerMile
            }
            covered += d
        }
        return splits
    }

    // MARK: Route

    private func routeLocations(_ w: HKWorkout) async -> [CLLocation]? {
        let descriptor = HKSampleQueryDescriptor(
            predicates: [.workoutRoute(HKQuery.predicateForObjects(from: w))],
            sortDescriptors: [SortDescriptor(\.startDate)]
        )
        guard let routes = try? await descriptor.result(for: store), !routes.isEmpty else { return nil }
        var all: [CLLocation] = []
        for route in routes {
            all += await locations(of: route)
        }
        return all
    }

    private func locations(of route: HKWorkoutRoute) async -> [CLLocation] {
        await withCheckedContinuation { (cont: CheckedContinuation<[CLLocation], Never>) in
            var collected: [CLLocation] = []
            var finished = false
            let query = HKWorkoutRouteQuery(route: route) { _, batch, done, error in
                if finished { return }
                if let batch { collected += batch }
                if done || error != nil {
                    finished = true
                    cont.resume(returning: collected)
                }
            }
            store.execute(query)
        }
    }

    /// Every nth point, so at most `limit` remain (first and last kept).
    private static func thin(_ points: [CLLocation], to limit: Int) -> [CLLocation] {
        guard points.count > limit else { return points }
        let step = Double(points.count - 1) / Double(limit - 1)
        return (0..<limit).map { points[Int((Double($0) * step).rounded())] }
    }

    /// Total climb in metres from the route's altitudes, ignoring wobbles under 2 m.
    private static func climb(_ points: [CLLocation]) -> Double? {
        let good = points.filter { $0.verticalAccuracy >= 0 && $0.verticalAccuracy < 20 }
        guard var base = good.first?.altitude else { return nil }
        var gain = 0.0
        for p in good.dropFirst() {
            let delta = p.altitude - base
            if delta >= 2 { gain += delta; base = p.altitude } else if delta <= -2 { base = p.altitude }
        }
        return gain
    }

    // MARK: Small helpers

    private func shortName(_ identifier: String) -> String {
        identifier.replacingOccurrences(of: "HKQuantityTypeIdentifier", with: "")
    }

    private func round2(_ v: Double) -> Double { (v * 100).rounded() / 100 }

    /// Metadata values as JSON-friendly text or numbers.
    private static func plain(_ v: Any) -> Any {
        switch v {
        case let q as HKQuantity: return q.description
        case let d as Date: return HealthReader.isoString(d)
        case let b as Bool: return b
        case let num as NSNumber: return num
        case let s as String: return s
        default: return String(describing: v)
        }
    }
}

/// Google's encoded polyline format (precision 5), which map tools read directly.
enum Polyline {
    static func encode(_ coords: [CLLocationCoordinate2D]) -> String {
        var out = ""
        var lastLat = 0, lastLng = 0
        for c in coords {
            let lat = Int((c.latitude * 1e5).rounded())
            let lng = Int((c.longitude * 1e5).rounded())
            out += encodeValue(lat - lastLat)
            out += encodeValue(lng - lastLng)
            lastLat = lat
            lastLng = lng
        }
        return out
    }

    private static func encodeValue(_ value: Int) -> String {
        var v = value < 0 ? ~(value << 1) : (value << 1)
        var out = ""
        while v >= 0x20 {
            out.append(Character(UnicodeScalar(UInt8((0x20 | (v & 0x1f)) + 63))))
            v >>= 5
        }
        out.append(Character(UnicodeScalar(UInt8(v + 63))))
        return out
    }
}
