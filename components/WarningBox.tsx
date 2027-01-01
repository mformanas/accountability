/**
 * Dec 31 (his call): "the warning doesn't looks like a warning, it's just a sentence. There should be like... a box or
 * something with warning." One shared warning box for both looks: a drawn warning sign (no emoji), a bold heading and
 * the message under it. Styles: `.warn-box` in app/globals.css (plain) and app/demo-styles.css (Poster, Woodblock).
 */
export function WarningBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="warn-box" role="alert">
      <svg className="warn-box-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path className="warn-box-sign" d="M12 2.6 L22.4 20.8 H1.6 Z" strokeWidth="1.8" strokeLinejoin="round" />
        <rect className="warn-box-mark" x="10.9" y="8.6" width="2.2" height="6.6" rx="1" />
        <circle className="warn-box-mark" cx="12" cy="17.6" r="1.35" />
      </svg>
      <p className="warn-box-title">{title}</p>
      <p className="warn-box-text">{children}</p>
    </div>
  );
}
