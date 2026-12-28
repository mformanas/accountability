import BackgroundTasks
import Foundation

/// Asks iOS for a background refresh about once an hour. iOS decides the real timing: often a few
/// times a day, less when the battery is low or the app is rarely opened, never after a force quit.
enum BackgroundSync {
    /// Must match BGTaskSchedulerPermittedIdentifiers in Info.plist.
    static let taskID = "com.mformanas.StepSync.refresh"  // kept from Step Sync, so the installed app carries on

    /// Runs when iOS wakes the app for a background refresh: books the next one, then syncs.
    @MainActor
    static func run() async {
        scheduleNext()
        await HealthSyncService.shared.sync(reason: .background)
    }

    static func scheduleNext() {
        let request = BGAppRefreshTaskRequest(identifier: taskID)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 60 * 60)
        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            // Simulator, Background App Refresh off, or already scheduled: syncing on open still works.
        }
    }
}
