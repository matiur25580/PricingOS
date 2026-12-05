const pillars = [
  { number: "01", title: "Price architecture", detail: "A governed foundation for products, price books and commercial terms.", status: "PLANNED" },
  { number: "02", title: "Quote governance", detail: "Versioned proposals, controlled discounts and accountable approvals.", status: "PLANNED" },
  { number: "03", title: "Margin intelligence", detail: "Clear visibility into contribution, exceptions and pricing outcomes.", status: "PLANNED" }
];
export function App() {
  return <main className="shell">
    <nav><div className="brand"><span className="brand-mark">P</span> PricingOS</div><span className="environment">FOUNDATION PREVIEW</span></nav>
    <section className="hero">
      <p className="eyebrow">ENTERPRISE PRICING & QUOTATION</p>
      <h1>Make every price<br /><em>a deliberate decision.</em></h1>
      <p className="intro">A governed commercial workspace for sales and finance teams to shape offers, control discounting and understand the economics behind every quote.</p>
      <div className="hero-meta"><span className="pulse" /> Platform foundation initialized <span className="dot">·</span> Pricing workflows are planned, not yet enabled</div>
    </section>
    <section className="panel">
      <div className="section-head"><div><p className="eyebrow">PRODUCT ROADMAP</p><h2>Commercial control, end to end</h2></div><span className="count">03 CAPABILITIES</span></div>
      <div className="modules">{pillars.map((item) => <article className="module" key={item.number}><span className="number">{item.number}</span><div><h3>{item.title}</h3><p>{item.detail}</p><small>{item.status}</small></div><span className="arrow">↗</span></article>)}</div>
    </section>
    <footer><span>PRICINGOS / ENTERPRISE FOUNDATION</span><span>Built for transparent commercial decisions</span></footer>
  </main>;
}
