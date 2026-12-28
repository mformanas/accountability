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
                    Button("Send the last 30 days") { Task { await sync.sendHistory(days: 30) } }
                    Button("Send the last 90 days") { Task { await sync.sendHistory(days: 90) } }
                    Button("Send the last year") { Task { await sync.sendHistory(days: 365) } }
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
                    Text("Every sync sends the last 7 days. Use these once to fill in older days. A year can take a few minutes; keep the app open until it's done.")
                }
                .disabled(sync.isSyncing || !sync.isConfigured)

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

    private func binding(for category: HealthCategory) -> Binding<Bool> {
        Binding(
            get: { sync.categories.contains(category) },
            set: { on in
                if on { sync.categories.insert(category) } else { sync.categories.remove(category) }
            }
        )
    }
}
