import Foundation
import HealthKit

/// The groups of Health data the app can send. Each can be switched off in Settings.
enum HealthCategory: String, CaseIterable, Identifiable {
    case activity, workouts, heart, sleep, body, nutrition, mindfulness

    var id: String { rawValue }

    var title: String {
        switch self {
        case .activity: return "Activity and Fitness rings"
        case .workouts: return "Workouts"
        case .heart: return "Heart and breathing"
        case .sleep: return "Sleep"
        case .body: return "Body measurements"
        case .nutrition: return "Nutrition and water"
        case .mindfulness: return "Mindful minutes"
        }
    }

    var detail: String {
        switch self {
        case .activity: return "Steps, distance, flights, active and resting calories, exercise minutes, stand minutes and stand hours"
        case .workouts: return "Every workout type, with time, distance, calories, heart rate and zones, pace and splits, elevation, power, cadence, stride, swim laps and strokes, route"
        case .heart: return "Heart rate, resting and walking heart rate, HRV, VO2 max, blood oxygen, breathing rate"
        case .sleep: return "Each night's time in bed, asleep, and core, deep and REM sleep"
        case .body: return "Weight, body fat, BMI, lean mass"
        case .nutrition: return "Calories eaten, protein, carbs, fat, fiber, sugar, water, caffeine"
        case .mindfulness: return "Minutes from mindfulness sessions"
        }
    }
}

/// How one day's value is worked out from Health's samples.
enum MetricKind {
    /// Added up over the day (steps, calories).
    case sum
    /// The day's average.
    case average
    /// The day's average, lowest and highest (heart rate).
    case averageMinMax
    /// The last reading of the day (weight).
    case latest
}

/// One daily number sent to the health_daily tab.
struct MetricDef {
    let key: String
    let type: HKQuantityTypeIdentifier
    let unit: HKUnit
    let unitLabel: String
    let kind: MetricKind
    let category: HealthCategory
    /// Multiplies the value (fractions to percent).
    var scale: Double = 1
}

enum HealthCatalog {
    static let perMinute = HKUnit.count().unitDivided(by: .minute())

    static let metrics: [MetricDef] = [
        // Activity and Fitness rings
        MetricDef(key: "steps", type: .stepCount, unit: .count(), unitLabel: "count", kind: .sum, category: .activity),
        MetricDef(key: "walk_run_distance", type: .distanceWalkingRunning, unit: .meter(), unitLabel: "m", kind: .sum, category: .activity),
        MetricDef(key: "cycling_distance", type: .distanceCycling, unit: .meter(), unitLabel: "m", kind: .sum, category: .activity),
        MetricDef(key: "swimming_distance", type: .distanceSwimming, unit: .meter(), unitLabel: "m", kind: .sum, category: .activity),
        MetricDef(key: "swimming_strokes", type: .swimmingStrokeCount, unit: .count(), unitLabel: "count", kind: .sum, category: .activity),
        MetricDef(key: "flights_climbed", type: .flightsClimbed, unit: .count(), unitLabel: "count", kind: .sum, category: .activity),
        MetricDef(key: "active_energy", type: .activeEnergyBurned, unit: .kilocalorie(), unitLabel: "kcal", kind: .sum, category: .activity),
        MetricDef(key: "resting_energy", type: .basalEnergyBurned, unit: .kilocalorie(), unitLabel: "kcal", kind: .sum, category: .activity),
        MetricDef(key: "exercise_minutes", type: .appleExerciseTime, unit: .minute(), unitLabel: "min", kind: .sum, category: .activity),
        MetricDef(key: "stand_minutes", type: .appleStandTime, unit: .minute(), unitLabel: "min", kind: .sum, category: .activity),
        MetricDef(key: "walking_speed", type: .walkingSpeed, unit: HKUnit.meter().unitDivided(by: .second()), unitLabel: "m/s", kind: .average, category: .activity),
        MetricDef(key: "walking_step_length", type: .walkingStepLength, unit: .meter(), unitLabel: "m", kind: .average, category: .activity),

        // Heart and breathing
        MetricDef(key: "heart_rate", type: .heartRate, unit: perMinute, unitLabel: "bpm", kind: .averageMinMax, category: .heart),
        MetricDef(key: "resting_heart_rate", type: .restingHeartRate, unit: perMinute, unitLabel: "bpm", kind: .average, category: .heart),
        MetricDef(key: "walking_heart_rate", type: .walkingHeartRateAverage, unit: perMinute, unitLabel: "bpm", kind: .average, category: .heart),
        MetricDef(key: "hrv", type: .heartRateVariabilitySDNN, unit: .secondUnit(with: .milli), unitLabel: "ms", kind: .average, category: .heart),
        MetricDef(key: "vo2_max", type: .vo2Max, unit: HKUnit(from: "ml/kg*min"), unitLabel: "ml/kg/min", kind: .latest, category: .heart),
        MetricDef(key: "blood_oxygen", type: .oxygenSaturation, unit: .percent(), unitLabel: "%", kind: .average, category: .heart, scale: 100),
        MetricDef(key: "respiratory_rate", type: .respiratoryRate, unit: perMinute, unitLabel: "per min", kind: .average, category: .heart),

        // Body measurements
        MetricDef(key: "weight", type: .bodyMass, unit: .gramUnit(with: .kilo), unitLabel: "kg", kind: .latest, category: .body),
        MetricDef(key: "body_fat", type: .bodyFatPercentage, unit: .percent(), unitLabel: "%", kind: .latest, category: .body, scale: 100),
        MetricDef(key: "bmi", type: .bodyMassIndex, unit: .count(), unitLabel: "", kind: .latest, category: .body),
        MetricDef(key: "lean_mass", type: .leanBodyMass, unit: .gramUnit(with: .kilo), unitLabel: "kg", kind: .latest, category: .body),

        // Nutrition and water
        MetricDef(key: "dietary_energy", type: .dietaryEnergyConsumed, unit: .kilocalorie(), unitLabel: "kcal", kind: .sum, category: .nutrition),
        MetricDef(key: "protein", type: .dietaryProtein, unit: .gram(), unitLabel: "g", kind: .sum, category: .nutrition),
        MetricDef(key: "carbs", type: .dietaryCarbohydrates, unit: .gram(), unitLabel: "g", kind: .sum, category: .nutrition),
        MetricDef(key: "fat", type: .dietaryFatTotal, unit: .gram(), unitLabel: "g", kind: .sum, category: .nutrition),
        MetricDef(key: "fiber", type: .dietaryFiber, unit: .gram(), unitLabel: "g", kind: .sum, category: .nutrition),
        MetricDef(key: "sugar", type: .dietarySugar, unit: .gram(), unitLabel: "g", kind: .sum, category: .nutrition),
        MetricDef(key: "water", type: .dietaryWater, unit: .literUnit(with: .milli), unitLabel: "ml", kind: .sum, category: .nutrition),
        MetricDef(key: "caffeine", type: .dietaryCaffeine, unit: .gramUnit(with: .milli), unitLabel: "mg", kind: .sum, category: .nutrition),
    ]

    /// Units for a workout's own statistics (Health keeps one per measured type).
    static let workoutStatUnits: [String: (HKUnit, String)] = [
        HKQuantityTypeIdentifier.heartRate.rawValue: (perMinute, "bpm"),
        HKQuantityTypeIdentifier.activeEnergyBurned.rawValue: (.kilocalorie(), "kcal"),
        HKQuantityTypeIdentifier.basalEnergyBurned.rawValue: (.kilocalorie(), "kcal"),
        HKQuantityTypeIdentifier.distanceWalkingRunning.rawValue: (.meter(), "m"),
        HKQuantityTypeIdentifier.distanceCycling.rawValue: (.meter(), "m"),
        HKQuantityTypeIdentifier.distanceSwimming.rawValue: (.meter(), "m"),
        HKQuantityTypeIdentifier.distanceWheelchair.rawValue: (.meter(), "m"),
        HKQuantityTypeIdentifier.distanceDownhillSnowSports.rawValue: (.meter(), "m"),
        HKQuantityTypeIdentifier.stepCount.rawValue: (.count(), "count"),
        HKQuantityTypeIdentifier.swimmingStrokeCount.rawValue: (.count(), "count"),
        HKQuantityTypeIdentifier.flightsClimbed.rawValue: (.count(), "count"),
        HKQuantityTypeIdentifier.runningPower.rawValue: (.watt(), "W"),
        HKQuantityTypeIdentifier.cyclingPower.rawValue: (.watt(), "W"),
        HKQuantityTypeIdentifier.cyclingCadence.rawValue: (perMinute, "rpm"),
        HKQuantityTypeIdentifier.cyclingSpeed.rawValue: (HKUnit.meter().unitDivided(by: .second()), "m/s"),
        HKQuantityTypeIdentifier.runningSpeed.rawValue: (HKUnit.meter().unitDivided(by: .second()), "m/s"),
        HKQuantityTypeIdentifier.runningStrideLength.rawValue: (.meter(), "m"),
        HKQuantityTypeIdentifier.runningVerticalOscillation.rawValue: (.meterUnit(with: .centi), "cm"),
        HKQuantityTypeIdentifier.runningGroundContactTime.rawValue: (.secondUnit(with: .milli), "ms"),
    ]

    /// Every type the enabled categories read.
    static func readTypes(for categories: Set<HealthCategory>) -> Set<HKObjectType> {
        var types = Set<HKObjectType>()
        for m in metrics where categories.contains(m.category) {
            types.insert(HKQuantityType(m.type))
        }
        // Steps feed the accountability app's 7k steps item, so they're always read.
        types.insert(HKQuantityType(.stepCount))
        if categories.contains(.workouts) {
            types.insert(HKObjectType.workoutType())
            types.insert(HKSeriesType.workoutRoute())
            for key in workoutStatUnits.keys {
                types.insert(HKQuantityType(HKQuantityTypeIdentifier(rawValue: key)))
            }
            // Age, for heart rate zones (220 minus age).
            types.insert(HKCharacteristicType(.dateOfBirth))
        }
        // Stand hours (the Stand ring): each hour the Apple Watch saw you stand.
        if categories.contains(.activity) { types.insert(HKCategoryType(.appleStandHour)) }
        if categories.contains(.sleep) { types.insert(HKCategoryType(.sleepAnalysis)) }
        if categories.contains(.mindfulness) { types.insert(HKCategoryType(.mindfulSession)) }
        return types
    }

    /// A readable name for a workout type, e.g. "running", "traditional_strength_training".
    static func workoutName(_ type: HKWorkoutActivityType) -> String {
        switch type {
        case .running: return "running"
        case .walking: return "walking"
        case .hiking: return "hiking"
        case .cycling: return "cycling"
        case .swimming: return "swimming"
        case .rowing: return "rowing"
        case .elliptical: return "elliptical"
        case .stairClimbing: return "stair_climbing"
        case .stairs: return "stairs"
        case .jumpRope: return "jump_rope"
        case .traditionalStrengthTraining: return "traditional_strength_training"
        case .functionalStrengthTraining: return "functional_strength_training"
        case .highIntensityIntervalTraining: return "hiit"
        case .coreTraining: return "core_training"
        case .crossTraining: return "cross_training"
        case .mixedCardio: return "mixed_cardio"
        case .yoga: return "yoga"
        case .pilates: return "pilates"
        case .flexibility: return "flexibility"
        case .mindAndBody: return "mind_and_body"
        case .cooldown: return "cooldown"
        case .preparationAndRecovery: return "preparation_and_recovery"
        case .cardioDance: return "cardio_dance"
        case .socialDance: return "social_dance"
        case .kickboxing: return "kickboxing"
        case .boxing: return "boxing"
        case .martialArts: return "martial_arts"
        case .climbing: return "climbing"
        case .tennis: return "tennis"
        case .badminton: return "badminton"
        case .tableTennis: return "table_tennis"
        case .pickleball: return "pickleball"
        case .basketball: return "basketball"
        case .soccer: return "soccer"
        case .cricket: return "cricket"
        case .golf: return "golf"
        case .snowboarding: return "snowboarding"
        case .downhillSkiing: return "downhill_skiing"
        case .crossCountrySkiing: return "cross_country_skiing"
        case .paddleSports: return "paddle_sports"
        case .surfingSports: return "surfing"
        case .waterFitness: return "water_fitness"
        case .swimBikeRun: return "multisport"
        case .other: return "other"
        default: return "workout_\(type.rawValue)"
        }
    }
}
