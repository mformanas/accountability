import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var sync: StepSyncService
    @State private var showSettings = false

    var body: some View {
        NavigationStack {
            List {
                if !sync.isConfigured {
                    Section {
                        Button("Set up syncing") { showSettings = true }
                            .font(.headline)
                    } footer: {
                        Text("Paste the sync link from the accountability app's Apple Health page.")
                    }
                }

                Section {
                    Button {
                        Task { await sync.sync(reason: .manual) }
                    } label: {
                        HStack {
                            Text("Sync now")
                            Spacer()
                            if sync.isSyncing { ProgressView() }
                        }
                    }
                    .disabled(sync.isSyncing || !sync.isConfigured)

                    if let lastSync = sync.lastSync {
                        LabeledContent("Last synced") {
                            Text(lastSync, format: .relative(presentation: .named))
                        }
                    }
                    if let message = sync.message {
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(sync.isError ? Color.red : Color.secondary)
                    }
                }

                Section("Last \(StepSyncService.daysBack) days") {
                    if sync.days.isEmpty {
                        Text("No step totals read yet.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(sync.days.reversed()) { day in
                        let isSent = sync.sent[day.date] == day.steps
                        let sentLabel: String = isSent ? "Sent" : "Not sent yet"
                        HStack {
                            Text(Self.label(for: day.date))
                            Spacer()
                            Text(day.steps, format: .number)
                                .monospacedDigit()
                            Image(systemName: isSent ? "checkmark.circle.fill" : "circle")
                                .foregroundStyle(isSent ? Color.green : Color.secondary)
                                .accessibilityLabel(Text(sentLabel))
                        }
                    }
                }
            }
            .navigationTitle("Step Sync")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showSettings = true } label: {
                        Image(systemName: "gearshape")
                    }
                    .accessibilityLabel("Settings")
                }
            }
            .refreshable { await sync.sync(reason: .manual) }
            .sheet(isPresented: $showSettings) {
                SettingsView()
                    .environmentObject(sync)
            }
        }
    }

    /// "Today", "Yesterday" or "Sat, Dec 26" for a YYYY-MM-DD string.
    static func label(for date: String) -> String {
        let today = HealthSteps.dayString(Date())
        if date == today { return "Today" }
        if let y = Calendar.current.date(byAdding: .day, value: -1, to: Date()), date == HealthSteps.dayString(y) {
            return "Yesterday"
        }
        let parser = DateFormatter()
        parser.calendar = Calendar(identifier: .gregorian)
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.timeZone = TimeZone.current
        parser.dateFormat = "yyyy-MM-dd"
        guard let d = parser.date(from: date) else { return date }
        return d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
    }
}
