import SwiftUI

/// Health Sync: reads Apple Health (activity, workouts, heart, sleep, body, nutrition, mindfulness)
/// and sends it to the accountability app's Google Sheet.
@main
struct HealthSyncApp: App {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var sync = HealthSyncService.shared

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(sync)
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .active:
                Task { await sync.sync(reason: .opened) }
            case .background:
                BackgroundSync.scheduleNext()
            default:
                break
            }
        }
        // iOS wakes the app now and then (it decides when) to sync in the background.
        .backgroundTask(.appRefresh(BackgroundSync.taskID)) {
            await BackgroundSync.run()
        }
    }
}
