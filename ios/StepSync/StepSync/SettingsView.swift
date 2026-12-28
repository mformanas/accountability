import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var sync: StepSyncService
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
                } header: {
                    Text("Script link")
                }

                Section {
                    TextField("Your user id", text: $sync.userID)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                } header: {
                    Text("User id")
                } footer: {
                    Text("The id you sign in to the accountability app with.")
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
}
