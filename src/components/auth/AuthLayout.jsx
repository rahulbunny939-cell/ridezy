import { Brand, ThemeToggle } from "../Identity";
export function AuthLayout({ title, subtitle, footer, children }) {
  return <main className="rz-auth">
    <section>
      <Brand/>
      <div><img src="/commute.png" alt=""/><h2>Ride together. <em>Save together.</em></h2>
      <p>Share a car or bike with people going your way.</p></div>
    </section>
    <div className="rz-auth-form">
      <ThemeToggle/><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}{children}{footer}</div>
    </div>
  </main>
}
