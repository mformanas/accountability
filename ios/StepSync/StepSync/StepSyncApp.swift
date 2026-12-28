import SwiftUI

/// Step Sync: reads daily step totals from Apple Health and sends them to the accountability app.
@main
struct StepSyncApp: App {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var sync = StepSyncService.shared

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
