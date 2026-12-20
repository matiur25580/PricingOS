import { useEffect, useState } from "react";
import { PricingCatalog } from "./PricingCatalog.js";
const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api/v1";
type Mode = "register" | "login";
type Profile = { id: string; name: string; email: string };
type Org = { id: string; name: string; role: string };
export function App() {
  const [mode, setMode] = useState<Mode>("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [organizations, setOrganizations] = useState<Org[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<Org | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function request(path: string, options: RequestInit = {}, accessToken = token) {
    const response = await fetch(`${API}${path}`, {
      ...options, credentials: "include",
      headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...options.headers }
    });
    const data = response.status === 204 ? {} : await response.json();
    if (!response.ok) throw new Error(data.error?.message ?? "The request could not be completed.");
    return data;
  }
  async function hydrate(accessToken: string) {
    const data = await request("/auth/me", {}, accessToken);
    setProfile(data.user);
    setOrganizations(data.organizations);
  }
  useEffect(() => {
    let active = true;
    fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (response) => response.ok ? response.json() : null)
      .then(async (data) => { if (active && data?.accessToken) { setToken(data.accessToken); await hydrate(data.accessToken); } })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const path = mode === "register" ? "/auth/register" : "/auth/login";
      const body = mode === "register" ? { name, email, password, organizationName } : { email, password };
      const data = await request(path, { method: "POST", body: JSON.stringify(body) }, "");
      setToken(data.accessToken);
      await hydrate(data.accessToken);
      setMessage("Your organization workspace is ready.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to continue."); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await request("/auth/logout", { method: "POST" }, ""); }
    finally { setToken(""); setProfile(null); setOrganizations([]); setSelectedOrg(null); }
  }
  async function createOrganization() {
    const value = window.prompt("New organization name");
    if (!value?.trim()) return;
    try { await request("/auth/organizations", { method: "POST", body: JSON.stringify({ name: value }) }); await hydrate(token); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Unable to create organization."); }
  }
  return <><a className="skip-link" href="#main-content">Skip to main content</a><main id="main-content" className="shell">
    <nav aria-label="Primary"><div className="brand"><span className="brand-mark">P</span> PricingOS</div><span className="environment">{profile ? "SECURE WORKSPACE" : "IDENTITY & TENANCY"}</span></nav>
    <section className="hero">
      <p className="eyebrow">ENTERPRISE PRICING & QUOTATION</p>
      <h1>Make every price<br /><em>a deliberate decision.</em></h1>
      <p className="intro">A governed commercial workspace for sales and finance teams to shape offers, control discounting and understand the economics behind every quote.</p>
      <div className="hero-meta"><span className="pulse" /> Organization-aware pricing catalog <span className="dot">·</span> Products and effective-dated price books</div>
    </section>
    {profile ? <section className="panel workspace">
      <div className="section-head"><div><p className="eyebrow">YOUR ACCOUNT</p><h2>Welcome back, {profile.name}</h2><p className="muted">{profile.email}</p></div><button type="button" className="secondary" onClick={logout}>Sign out</button></div>
      {selectedOrg ? <PricingCatalog token={token} organizationId={selectedOrg.id} organizationName={selectedOrg.name} role={selectedOrg.role} onBack={() => setSelectedOrg(null)} /> : <>
        <div className="section-head org-head"><div><p className="eyebrow">ORGANIZATION ACCESS</p><h2>Your workspaces</h2></div><button type="button" onClick={createOrganization}>＋ New organization</button></div>
        <div className="org-grid">{organizations.map((org) => <article className="org-card" key={org.id}><span className="org-icon">⌂</span><div><h3>{org.name}</h3><p>{org.role.replace("_", " ")}</p></div><button type="button" className="secondary" onClick={() => setSelectedOrg(org)} aria-label={`Open ${org.name} catalog`}>Open catalog</button></article>)}</div>
        <p className="note">Membership and roles are resolved by the API. Selecting an organization never grants access by itself.</p>
      </>}
    </section> : <section className="panel auth-panel">
      <div className="auth-copy"><p className="eyebrow">IDENTITY & TENANCY</p><h2>{mode === "register" ? "Create your workspace" : "Welcome back"}</h2><p className="muted">One account for your commercial teams, with organization membership enforced server-side.</p><div className="security-points"><span>✓ Salted password hashing</span><span>✓ Rotating HttpOnly sessions</span><span>✓ Organization-scoped roles</span></div></div>
      <div className="auth-form-wrap"><div className="tabs" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Create account</button><button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Sign in</button></div>
        <form onSubmit={submit}>
          {mode === "register" && <label>Full name<input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></label>}
          <label>Work email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" /></label>
          <label>Password<input required type="password" minLength={12} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 12 characters" /></label>
          {mode === "register" && <label>Organization name<input required minLength={2} maxLength={120} value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} placeholder="Company or commercial team" /></label>}
          <button className="submit" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create secure workspace" : "Sign in securely"}</button>
        </form>
        {message && <p className="message" role="status">{message}</p>}
        <p className="fine-print">Use only authorized business information. MFA and account recovery are not yet available.</p>
      </div>
    </section>}
    <section className="roadmap"><div className="section-head"><div><p className="eyebrow">PRODUCT ROADMAP</p><h2>Commercial control, end to end</h2></div><span className="count">03 CAPABILITIES</span></div>
      <div className="modules">{[{title:"Price architecture",detail:"Products, price books and commercial terms"},{title:"Quote governance",detail:"Versioned proposals and discount approvals"},{title:"Margin intelligence",detail:"Contribution, exceptions and outcomes"}].map((item,index)=><article className="module" key={item.title}><span className="number">0{index+1}</span><div><h3>{item.title}</h3><p>{item.detail}</p><small>{index === 0 ? "MILESTONE 3 AVAILABLE" : "PLANNED"}</small></div><span className="arrow">↗</span></article>)}</div>
    </section>
    <footer><span>PRICINGOS / PRICING CATALOG & PRICE BOOKS</span><span>Built for transparent commercial decisions</span></footer>
  </main></>;
}
