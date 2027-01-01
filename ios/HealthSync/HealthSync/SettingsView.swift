import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var sync: HealthSyncService
    @Environment(\.dismiss) private var dismiss
    @State private var pasted = ""
    @State private var pasteFailed = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Paste your sync link", text: $pasted, axis: .vertical)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                    Button("Use this link") {
                        pasteFailed = !sync.applySyncLink(pasted)
                        if !pasteFailed { pasted = "" }
                    }
                    .disabled(pasted.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                } header: {
                    Text("Quick setup")
                } footer: {
                    Text(verbatim: pasteFailed
                         ? "That doesn't look like a sync link. It starts with https://script.google.com and has user= in it."
                         : "On the accountability app, open Apple Health, tap Copy my sync link, then paste it here.")
                }

                Section {
                    TextField("https://script.google.com/macros/s/…/exec", text: $sync.scriptURL, axis: .vertical)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                    TextField("Your user id", text: $sync.userID)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                } header: {
                    Text("Script link and user id")
                } footer: {
                    Text(verbatim: sync.hasSyncCode
                         ? "This link is private to you. Only paste it into your own phone."
                         : "This is an older link. Copy your sync link again from the accountability app when it asks you to.")
                }

                Section {
                    ForEach(HealthCategory.allCases) { category in
                        Toggle(isOn: binding(for: category)) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(category.title)
                                Text(category.detail)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                } header: {
                    Text("What to send")
                } footer: {
                    Text("Steps are always sent, for your 7k steps item. Apple Health asks once for each new kind of data.")
                }

                Section {
                    Group {
                        Button("Send the last 30 days") { sync.startHistory(days: 30) }
                        Button("Send the last 90 days") { sync.startHistory(days: 90) }
                        Button("Send the last year") { sync.startHistory(days: 365) }
                    }
                    .disabled(busy)
                    if let resume = sync.allHistoryResume {
                        Button("Carry on sending all my history") { sync.startAllHistory() }
                            .disabled(busy)
                        Text(verbatim: "Sent up to \(resume.formatted(.dateTime.month(.abbreviated).day().year())).")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        Button("Start all my history again") { sync.startAllHistory(fromScratch: true) }
                            .disabled(busy)
                    } else {
                        Button("Send all my history") { sync.startAllHistory() }
                            .disabled(busy)
                    }
                    if sync.isSendingHistory {
                        Button("Stop", role: .destructive) { sync.stopHistory() }
                    }
                    if let progress = sync.progress {
                        Text(progress).font(.footnote).foregroundStyle(.secondary)
                    } else if let message = sync.message {
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(sync.isError ? Color.red : Color.secondary)
                    }
                } header: {
                    Text("History")
                } footer: {
                    Text("Every sync sends the last 7 days. Use these once to fill in older days. Send all my history starts at your oldest Apple Health data and sends 30 days at a time, so it can take a long while: keep the app open and the iPhone plugged in. You can stop and carry on later, and days sent twice are replaced, never doubled.")
                }

                Section {
                    Text("The app syncs each time you open it. In the background, iOS decides when it runs, usually a few times a day, and only while Background App Refresh is on and the app hasn't been swiped away. Health can't be read while the iPhone is locked.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                } header: {
                    Text("When it syncs")
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }

    private var busy: Bool { sync.isSyncing || sync.isSendingHistory || !sync.isConfigured }

    private func binding(for category: HealthCategory) -> Binding<Bool> {
        Binding(
            get: { sync.categories.contains(category) },
            set: { on in
                if on { sync.categories.insert(category) } else { sync.categories.remove(category) }
            }
        )
    }
}
