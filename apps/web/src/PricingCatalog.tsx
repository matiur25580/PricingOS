import { useEffect, useState, type FormEvent } from "react";
import { QuotesWorkspace } from "./QuotesWorkspace.js";
import { PricingIntelligence } from "./PricingIntelligence.js";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api/v1";
type Product = { id: string; sku: string; name: string; category: string; baseUnit: string; status: string };
type PriceBook = { id: string; code: string; name: string; currency: string; region?: string; status: string; effectiveFrom: string; effectiveTo: string | null };
type Entry = { id: string; productId: string; unitPrice: string; currency: string; minimumQuantity: number; effectiveFrom: string; effectiveTo: string | null };

export function PricingCatalog({ token, organizationId, organizationName, role, onBack }: { token: string; organizationId: string; organizationName: string; role: string; onBack: () => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [books, setBooks] = useState<PriceBook[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedBookId, setSelectedBookId] = useState("");
  const [tab, setTab] = useState<"products" | "books" | "intelligence">("products");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sku, setSku] = useState("");
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("software");
  const [baseUnit, setBaseUnit] = useState("unit");
  const [bookCode, setBookCode] = useState("");
  const [bookName, setBookName] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [region, setRegion] = useState("");
  const [bookStart, setBookStart] = useState(new Date().toISOString().slice(0, 10));
  const [bookEnd, setBookEnd] = useState("");
  const [entryProduct, setEntryProduct] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [minimumQuantity, setMinimumQuantity] = useState("1");
  const [entryStart, setEntryStart] = useState(new Date().toISOString().slice(0, 10));
  const [entryEnd, setEntryEnd] = useState("");
  const canWrite = ["owner", "admin", "pricing_manager"].includes(role);
  const selectedBook = books.find(book => book.id === selectedBookId) ?? null;

  async function call(path: string, options: RequestInit = {}) {
    const response = await fetch(API + path, { ...options, credentials: "include", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, ...options.headers } });
    const data = response.status === 204 ? null : await response.json();
    if (!response.ok) throw new Error(data?.error?.message ?? "Request failed");
    return data;
  }
  async function load() {
    try {
      const [productData, bookData] = await Promise.all([
        call("/organizations/" + organizationId + "/products?limit=100"),
        call("/organizations/" + organizationId + "/price-books?limit=100")
      ]);
      setProducts(productData.items);
      setBooks(bookData.items);
      setSelectedBookId(current => current && bookData.items.some((item: PriceBook) => item.id === current) ? current : (bookData.items[0]?.id ?? ""));
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load pricing catalog"); }
  }
  async function loadEntries(bookId: string) {
    if (!bookId) { setEntries([]); return; }
    try {
      const data = await call("/organizations/" + organizationId + "/price-books/" + bookId + "/entries");
      setEntries(data.items);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load price entries"); }
  }
  useEffect(() => { void load(); }, [organizationId, token]);
  useEffect(() => { void loadEntries(selectedBookId); }, [selectedBookId, organizationId, token]);

  async function submitProduct(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await call("/organizations/" + organizationId + "/products", { method: "POST", body: JSON.stringify({ sku, name: productName, category, baseUnit }) });
      setSku(""); setProductName(""); setNotice("Product added to this organization."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to create product"); }
    finally { setBusy(false); }
  }
  async function submitBook(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const data = await call("/organizations/" + organizationId + "/price-books", { method: "POST", body: JSON.stringify({ code: bookCode, name: bookName, currency, region: region || undefined, effectiveFrom: new Date(bookStart + "T00:00:00.000Z").toISOString(), effectiveTo: bookEnd ? new Date(bookEnd + "T23:59:59.999Z").toISOString() : null }) });
      setBookCode(""); setBookName(""); setNotice("Price book created."); await load(); setSelectedBookId(data.priceBook.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to create price book"); }
    finally { setBusy(false); }
  }
  async function submitEntry(event: FormEvent) {
    event.preventDefault(); if (!selectedBook) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await call("/organizations/" + organizationId + "/price-books/" + selectedBook.id + "/entries", { method: "POST", body: JSON.stringify({ productId: entryProduct, unitPrice, minimumQuantity: Number(minimumQuantity), effectiveFrom: new Date(entryStart + "T00:00:00.000Z").toISOString(), effectiveTo: entryEnd ? new Date(entryEnd + "T23:59:59.999Z").toISOString() : null }) });
      setUnitPrice(""); setNotice("Effective-dated price added to " + selectedBook.code + "."); await loadEntries(selectedBook.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to create price entry"); }
    finally { setBusy(false); }
  }
  async function changeBookStatus(book: PriceBook, status: string) {
    setBusy(true); setError(""); setNotice("");
    try { await call("/organizations/" + organizationId + "/price-books/" + book.id, { method: "PATCH", body: JSON.stringify({ status }) }); setNotice("Price book status updated."); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update price book"); }
    finally { setBusy(false); }
  }

  return <section className="catalog-workspace">
    <div className="section-head"><div><p className="eyebrow">MILESTONE 3 · PRICING CATALOG</p><h2>{organizationName} · Price architecture</h2><p className="muted">Organization-scoped products, multi-currency price books and effective-dated price entries.</p></div><button className="secondary" onClick={onBack}>← Workspaces</button></div>
    {error && <p className="message error" role="alert">{error}</p>}{notice && <p className="message" role="status">{notice}</p>}
    <div className="catalog-tabs" role="tablist" aria-label="Pricing workspace"><button type="button" role="tab" aria-selected={tab === "products"} className={tab === "products" ? "active" : ""} onClick={() => setTab("products")}>Products · {products.length}</button><button type="button" role="tab" aria-selected={tab === "books"} className={tab === "books" ? "active" : ""} onClick={() => setTab("books")}>Price books · {books.length}</button><button type="button" role="tab" aria-selected={tab === "intelligence"} className={tab === "intelligence" ? "active" : ""} onClick={() => setTab("intelligence")}>Pricing intelligence</button></div>
    {tab === "intelligence" && <PricingIntelligence token={token} organizationId={organizationId} role={role} />}
    {tab === "products" && <>
      {canWrite && <form className="catalog-form" onSubmit={submitProduct}><h3>Register product</h3><label>SKU<input required minLength={2} maxLength={48} value={sku} onChange={event => setSku(event.target.value.toUpperCase())} placeholder="PLATFORM-PRO" /></label><label>Product name<input required minLength={2} maxLength={180} value={productName} onChange={event => setProductName(event.target.value)} placeholder="Enterprise Platform" /></label><label>Category<input required minLength={2} maxLength={100} value={category} onChange={event => setCategory(event.target.value)} /></label><label>Base unit<input required maxLength={32} value={baseUnit} onChange={event => setBaseUnit(event.target.value)} placeholder="seat, license, unit" /></label><button disabled={busy}>Add product</button></form>}
      <div className="catalog-list">{products.map(product => <article key={product.id}><div><b>{product.name}</b><small>{product.sku} · {product.category} · per {product.baseUnit}</small></div><span className={"catalog-status " + product.status}>{product.status}</span></article>)}{!products.length && <p className="muted">No products registered in this organization yet.</p>}</div>
    </>}
    {tab === "books" && <>
      {canWrite && <form className="catalog-form" onSubmit={submitBook}><h3>Create price book</h3><label>Book code<input required minLength={2} maxLength={48} value={bookCode} onChange={event => setBookCode(event.target.value.toUpperCase())} placeholder="US-2026" /></label><label>Book name<input required minLength={2} maxLength={180} value={bookName} onChange={event => setBookName(event.target.value)} placeholder="United States 2026" /></label><label>Currency (ISO 4217)<input required minLength={3} maxLength={3} value={currency} onChange={event => setCurrency(event.target.value.toUpperCase())} placeholder="USD" /></label><label>Region (optional)<input maxLength={32} value={region} onChange={event => setRegion(event.target.value.toUpperCase())} placeholder="US" /></label><label>Effective from<input required type="date" value={bookStart} onChange={event => setBookStart(event.target.value)} /></label><label>Effective to (optional)<input type="date" min={bookStart} value={bookEnd} onChange={event => setBookEnd(event.target.value)} /></label><button disabled={busy}>Create price book</button></form>}
      <div className="catalog-list">{books.map(book => <article key={book.id} className={selectedBookId === book.id ? "selected" : ""}><div className="catalog-book-select"><button className="secondary" onClick={() => setSelectedBookId(book.id)}>{book.code} · {book.name}</button><small>{book.currency} · {new Date(book.effectiveFrom).toLocaleDateString()} – {book.effectiveTo ? new Date(book.effectiveTo).toLocaleDateString() : "open-ended"}</small></div>{canWrite && <select disabled={busy} value={book.status} onChange={event => void changeBookStatus(book, event.target.value)}><option value="draft">Draft</option><option value="active">Active</option><option value="archived">Archived</option></select>}</article>)}{!books.length && <p className="muted">No price books created for this organization yet.</p>}</div>
      {selectedBook && <section className="price-entry-panel"><h3>Price entries · {selectedBook.code} ({selectedBook.currency})</h3>{canWrite && selectedBook.status !== "archived" && <form className="catalog-form" onSubmit={submitEntry}><label>Product<select required value={entryProduct} onChange={event => setEntryProduct(event.target.value)}><option value="">Select product</option>{products.filter(product => product.status === "active").map(product => <option key={product.id} value={product.id}>{product.sku} · {product.name}</option>)}</select></label><label>Unit price ({selectedBook.currency})<input required type="number" min="0" step="0.0001" value={unitPrice} onChange={event => setUnitPrice(event.target.value)} placeholder="99.00" /></label><label>Minimum quantity<input required type="number" min="1" step="1" value={minimumQuantity} onChange={event => setMinimumQuantity(event.target.value)} /></label><label>Effective from<input required type="date" value={entryStart} onChange={event => setEntryStart(event.target.value)} /></label><label>Effective to (optional)<input type="date" min={entryStart} value={entryEnd} onChange={event => setEntryEnd(event.target.value)} /></label><button disabled={busy || !products.some(product => product.id === entryProduct)}>Add price entry</button></form>}
      <div className="catalog-list">{entries.map(entry => <article key={entry.id}><div><b>{products.find(product => product.id === entry.productId)?.name ?? entry.productId}</b><small>{entry.currency} {entry.unitPrice} · min qty {entry.minimumQuantity} · {new Date(entry.effectiveFrom).toLocaleDateString()} – {entry.effectiveTo ? new Date(entry.effectiveTo).toLocaleDateString() : "open-ended"}</small></div></article>)}{!entries.length && <p className="muted">No price entries in this book yet.</p>}</div></section>}
    </>}
    <p className="fine-print">Price book currency is fixed per book. Tax, foreign-exchange conversion and invoicing are outside this scope. Use synthetic pricing data only.</p>
    {tab !== "intelligence" && <QuotesWorkspace token={token} organizationId={organizationId} role={role} />}
  </section>;
}
