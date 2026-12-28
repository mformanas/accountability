import SwiftUI

struct ContentView: View {
    @EnvironmentObject private var sync: HealthSyncService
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

                    if let progress = sync.progress {
                        Text(progress).font(.footnote).foregroundStyle(.secondary)
                    }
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

                if !sync.today.isEmpty {
                    Section("Today") {
                        ForEach(sync.today) { figure in
                            LabeledContent(figure.label, value: figure.value)
                        }
                    }
                }

                if !sync.recentWorkouts.isEmpty {
                    Section("Workouts this week") {
                        ForEach(sync.recentWorkouts) { w in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(w.name).font(.body)
                                Text(Self.workoutLine(w))
                                    .font(.footnote)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Health Sync")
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

    /// "Sat, Dec 26 · 32 min · 3.10 mi · 310 kcal"
    static func workoutLine(_ w: WorkoutSummary) -> String {
        var parts = [w.start.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())]
        parts.append("\(Int(w.minutes.rounded())) min")
        if let m = w.meters, m > 0 { parts.append(String(format: "%.2f mi", m / 1609.344)) }
        if let k = w.kcal, k > 0 { parts.append("\(Int(k.rounded())) kcal") }
        return parts.joined(separator: " · ")
    }
}
