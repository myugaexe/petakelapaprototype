// Auth screens — Login + Register with group/institution support.
// Persists user to localStorage.

const { useState, useEffect } = React;

const DEFAULT_ROLE = "user";
const ADMIN_ROLE = "admin";

// Preset institution groups — layers owned by an institution are visible to all its members
// Each has a `verified` flag — preset orgs are verified; user-created orgs start unverified.
const INSTITUTIONS = [
  { id: "kementan",   name: "Kementerian Pertanian RI",        type: "pemerintah", verified: true },
  { id: "bps",        name: "BPS — Badan Pusat Statistik",     type: "pemerintah", verified: true },
  { id: "brin",       name: "BRIN / LAPAN (Penginderaan Jauh)", type: "pemerintah", verified: true },
  { id: "ipb",        name: "IPB University",                   type: "akademik",   verified: true },
  { id: "ugm",        name: "Universitas Gadjah Mada",          type: "akademik",   verified: true },
  { id: "its",        name: "Institut Teknologi Sepuluh Nopember", type: "akademik", verified: true },
  { id: "nusantara",  name: "PT Nusantara Coco Ventures",       type: "swasta",    verified: true },
  { id: "idh",        name: "IDH Sustainable Trade Initiative", type: "ngo",       verified: true },
];
window.INSTITUTIONS = INSTITUTIONS;

// ---- Org approval queue (persisted) ----
function getOrgQueue() {
  try { const r = localStorage.getItem("pkd_org_queue"); return r ? JSON.parse(r) : seedOrgQueue(); } catch (e) { return seedOrgQueue(); }
}
function seedOrgQueue() {
  // Demo pending org applications
  const seed = [
    { id: "org-pending-1", name: "Koperasi Petani Kelapa Sulut", type: "swasta",    applicantName: "Sdr. B. Maruf",     applicantEmail: "bmaruf@kpks.id",     applicantPhone: "+62 812-3344-5566", docUrl: "akta_pendirian_kpks.pdf", submittedAt: "2026-05-15 09:14", status: "pending" },
    { id: "org-pending-2", name: "Yayasan Pesisir Lestari",      type: "ngo",       applicantName: "Sdri. D. Anggraini", applicantEmail: "diani@pesisir.org",   applicantPhone: "+62 813-7788-1122", docUrl: "sk_yayasan.pdf",         submittedAt: "2026-05-16 14:48", status: "pending" },
    { id: "org-pending-3", name: "PT Nusa Coco Trade",           type: "swasta",    applicantName: "Bp. C. Hartanto",    applicantEmail: "c.harto@nusacoco.co.id", applicantPhone: "+62 811-2233-9988", docUrl: "akta_pt_nusacoco.pdf",  submittedAt: "2026-05-17 08:32", status: "pending" },
  ];
  localStorage.setItem("pkd_org_queue", JSON.stringify(seed));
  return seed;
}
function saveOrgQueue(q) { localStorage.setItem("pkd_org_queue", JSON.stringify(q)); }

const DEMO_ACCOUNTS = [
  {
    email: "admin@petakelapa.id", password: "admin123",
    name: "Admin Platform", instansi: "PetaKelapa.id (Platform)",
    instansiId: "platform", role: ADMIN_ROLE,
  },
  {
    email: "demo@petakelapa.id", password: "password123",
    name: "Sdri. N. Anggraini", instansi: "PT Nusantara Coco Ventures",
    instansiId: "nusantara", role: DEFAULT_ROLE,
  },
  {
    email: "peneliti@ipb.ac.id", password: "ipb12345",
    name: "Dr. R. Wijaya", instansi: "IPB University",
    instansiId: "ipb", role: DEFAULT_ROLE,
  },
  {
    email: "staf@kementan.go.id", password: "kementan123",
    name: "Bp. A. Pratama", instansi: "Kementerian Pertanian RI",
    instansiId: "kementan", role: DEFAULT_ROLE,
  },
];

function getAccounts() {
  try {
    const raw = localStorage.getItem("pkd_accounts");
    if (raw) {
      const accs = JSON.parse(raw);
      DEMO_ACCOUNTS.forEach(demo => {
        if (!accs.some(a => a.email.toLowerCase() === demo.email.toLowerCase())) accs.push(demo);
      });
      localStorage.setItem("pkd_accounts", JSON.stringify(accs));
      return accs;
    }
  } catch (e) {}
  localStorage.setItem("pkd_accounts", JSON.stringify(DEMO_ACCOUNTS));
  return [...DEMO_ACCOUNTS];
}
function saveAccounts(accs) { localStorage.setItem("pkd_accounts", JSON.stringify(accs)); }

window.AuthAPI = {
  SESSION_TTL_DAYS: 7,
  getCurrent() {
    try {
      const raw = localStorage.getItem("pkd_session");
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (data.expiresAt && Date.now() > data.expiresAt) {
        localStorage.removeItem("pkd_session");
        sessionStorage.setItem("pkd_session_expired", "1");
        return null;
      }
      return data;
    } catch (e) { return null; }
  },
  consumeExpiredFlag() {
    const v = sessionStorage.getItem("pkd_session_expired");
    if (v) sessionStorage.removeItem("pkd_session_expired");
    return !!v;
  },
  login(email, password) {
    const accounts = getAccounts();
    const u = accounts.find(a => a.email.toLowerCase() === email.toLowerCase() && a.password === password);
    if (!u) return { ok: false, error: "Email atau password salah." };
    const expiresAt = Date.now() + this.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
    const session = {
      name: u.name, email: u.email, instansi: u.instansi,
      instansiId: u.instansiId || "other", role: u.role || DEFAULT_ROLE,
      pendingOrg: u.pendingOrg || null,
      expiresAt,
    };
    localStorage.setItem("pkd_session", JSON.stringify(session));
    return { ok: true, user: session };
  },
  register(payload) {
    const accounts = getAccounts();
    if (accounts.find(a => a.email.toLowerCase() === payload.email.toLowerCase()))
      return { ok: false, error: "Email sudah terdaftar." };
    const newAcc = { ...payload, role: DEFAULT_ROLE };
    accounts.push(newAcc);
    saveAccounts(accounts);
    return { ok: true, user: newAcc };
  },
  finalizeRegistration(payload) {
    const expiresAt = Date.now() + this.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
    const session = {
      name: payload.name, email: payload.email,
      instansi: payload.instansi, instansiId: payload.instansiId || "other",
      role: DEFAULT_ROLE, pendingOrg: payload.pendingOrg || null, expiresAt,
    };
    localStorage.setItem("pkd_session", JSON.stringify(session));
    return { ok: true, user: session };
  },
  logout() { localStorage.removeItem("pkd_session"); },
  // Return all layers (user-created) that belong to same institution as current user
  getSharedLayersForUser(currentUser) {
    if (!currentUser) return [];
    try {
      const raw = localStorage.getItem("pkd_user_layers");
      const layers = raw ? JSON.parse(raw) : [];
      // "organisasi" or legacy `shared:true` => visible to same-institution members
      return layers.filter(l =>
        (l.access === "organisasi" || l.shared === true) &&
        l.instansi === currentUser.instansi &&
        l.createdBy !== currentUser.email
      );
    } catch (e) { return []; }
  },
  getPublicLayers(currentUser) {
    try {
      const raw = localStorage.getItem("pkd_user_layers");
      const layers = raw ? JSON.parse(raw) : [];
      return layers.filter(l => l.access === "publik" && l.createdBy !== currentUser?.email);
    } catch (e) { return []; }
  },

  // ---- Org approval workflow ----
  getOrgQueue,
  submitOrgApplication(app) {
    const queue = getOrgQueue();
    const newApp = { ...app, id: "org-pending-" + Date.now(), submittedAt: new Date().toISOString().slice(0, 16).replace("T", " "), status: "pending" };
    queue.unshift(newApp);
    saveOrgQueue(queue);
    return newApp;
  },
  approveOrg(id, adminNote) {
    const queue = getOrgQueue();
    const item = queue.find(q => q.id === id); if (!item) return;
    item.status = "approved"; item.adminNote = adminNote || ""; item.decidedAt = new Date().toISOString().slice(0, 16).replace("T", " ");
    saveOrgQueue(queue);

    // Activate the org — add to institutions list (persisted)
    const customs = JSON.parse(localStorage.getItem("pkd_custom_institutions") || "[]");
    if (!customs.find(c => c.name === item.name)) {
      customs.push({ id: "org-" + Date.now(), name: item.name, type: item.type, verified: true });
      localStorage.setItem("pkd_custom_institutions", JSON.stringify(customs));
    }
    // Upgrade applicant from pending to active org member
    const accounts = getAccounts();
    const acc = accounts.find(a => a.email.toLowerCase() === item.applicantEmail.toLowerCase());
    if (acc) {
      acc.instansi = item.name;
      acc.instansiId = "org-" + Date.now();
      acc.pendingOrg = null;
      saveAccounts(accounts);
    }
  },
  rejectOrg(id, reason) {
    const queue = getOrgQueue();
    const item = queue.find(q => q.id === id); if (!item) return;
    item.status = "rejected"; item.adminNote = reason || ""; item.decidedAt = new Date().toISOString().slice(0, 16).replace("T", " ");
    saveOrgQueue(queue);
    // Applicant stays registered as individual — just clear pendingOrg
    const accounts = getAccounts();
    const acc = accounts.find(a => a.email.toLowerCase() === item.applicantEmail.toLowerCase());
    if (acc) { acc.pendingOrg = null; acc.instansi = "Akun Individual"; acc.instansiId = "individual"; saveAccounts(accounts); }
  },
  getAllAccounts() { return getAccounts(); },
  setAccountStatus(email, status) {
    const accs = getAccounts();
    const acc = accs.find(a => a.email.toLowerCase() === email.toLowerCase());
    if (acc) { acc.status = status; saveAccounts(accs); }
  },
  setAccountRole(email, role) {
    const accs = getAccounts();
    const acc = accs.find(a => a.email.toLowerCase() === email.toLowerCase());
    if (acc) { acc.role = role; saveAccounts(accs); }
  },
  getAllUserLayers() {
    try { return JSON.parse(localStorage.getItem("pkd_user_layers") || "[]"); } catch (e) { return []; }
  },
  setLayerAccess(layerId, newAccess) {
    const layers = this.getAllUserLayers();
    const l = layers.find(x => x.id === layerId);
    if (l) { l.access = newAccess; localStorage.setItem("pkd_user_layers", JSON.stringify(layers)); }
  },
  removeLayer(layerId) {
    const layers = this.getAllUserLayers().filter(l => l.id !== layerId);
    localStorage.setItem("pkd_user_layers", JSON.stringify(layers));
  },
};

function BrandHeader() {
  return (
    <div className="auth-brand">
      <svg width="32" height="32" viewBox="0 0 32 32">
        <defs>
          <linearGradient id="leaf-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2D6A4F" />
            <stop offset="100%" stopColor="#52A77D" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="14" fill="#F8F9FA" stroke="#2D6A4F" strokeWidth="1.5" />
        <path d="M 16 8 C 13 11, 11 14, 11 17 C 11 20, 13 22, 16 22 C 19 22, 21 20, 21 17 C 21 14, 19 11, 16 8 Z" fill="url(#leaf-grad)" />
        <path d="M 16 9 L 16 21" stroke="white" strokeWidth="0.8" />
      </svg>
      <span className="auth-brand-name">PetaKelapa<span style={{ color: "var(--primary)" }}>.id</span></span>
    </div>
  );
}

window.LoginScreen = function LoginScreen({ onAuthed, onSwitch }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() => AuthAPI.consumeExpiredFlag() ? "Sesi Anda telah berakhir, silakan masuk kembali." : "");
  const [loading, setLoading] = useState(false);

  function submit(e) {
    e.preventDefault(); setError(""); setLoading(true);
    setTimeout(() => {
      const r = AuthAPI.login(email, password);
      if (r.ok) { onAuthed(r.user); } else { setError(r.error); setLoading(false); }
    }, 500);
  }

  return (
    <div className="auth-stage">
      <div className="auth-card">
        <BrandHeader />
        <h1 className="auth-h1">Masuk ke akun Anda</h1>
        <p className="auth-sub">Platform geospasial industri kelapa Indonesia</p>
        {error && <div className="auth-error">⚠ {error}</div>}
        <form onSubmit={submit}>
          <div className="auth-field">
            <label>Email</label>
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nama@instansi.id" />
          </div>
          <div className="auth-field">
            <label>Password</label>
            <input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Masuk…" : "Masuk"}
          </button>
        </form>

        <div className="demo-hint">
          <b>Demo accounts:</b>
          {DEMO_ACCOUNTS.map(d => (
            <div key={d.email} className="demo-row" style={{ marginTop: 5 }}>
              <button className="use-demo" onClick={() => { setEmail(d.email); setPassword(d.password); }}
                style={{ fontFamily: "var(--mono)", fontSize: 11, background: "none", border: "none", color: "var(--primary)", cursor: "pointer", textAlign: "left" }}>
                {d.email}
              </button>
              {d.role === "admin" && (
                <span style={{ fontSize: 9, background: "var(--danger-bg)", color: "var(--danger-ink)", padding: "1px 5px", borderRadius: 3, marginLeft: 6, fontWeight: 700, letterSpacing: "0.04em" }}>ADMIN</span>
              )}
              <span style={{ fontSize: 10, color: "var(--ink-3)", marginLeft: 6 }}>· {d.instansi}</span>
            </div>
          ))}
        </div>

        <div className="auth-foot">
          Belum punya akun? <button onClick={onSwitch}>Daftar</button>
        </div>
      </div>
    </div>
  );
};

window.RegisterScreen = function RegisterScreen({ onAuthed, onSwitch }) {
  const [form, setForm] = useState({
    name: "", email: "", password: "", confirm: "",
    accountType: "individual",   // "individual" | "join-org" | "new-org"
    instansiId: "",
    // For "new-org" flow:
    newOrgName: "", newOrgType: "swasta", contactPhone: "", docFileName: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifyStep, setVerifyStep] = useState(false);
  const [submittedOrg, setSubmittedOrg] = useState(null); // org application result

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  const selectedInst = INSTITUTIONS.find(i => i.id === form.instansiId);
  // Derived institution name based on account type
  let instansiName = "Akun Individual";
  if (form.accountType === "join-org") instansiName = selectedInst?.name || "";
  else if (form.accountType === "new-org") instansiName = form.newOrgName;

  function submit(e) {
    e.preventDefault(); setError("");
    if (form.password.length < 6) { setError("Password minimal 6 karakter."); return; }
    if (form.password !== form.confirm) { setError("Konfirmasi password tidak cocok."); return; }
    if (form.accountType === "join-org" && !form.instansiId) { setError("Pilih organisasi yang ingin Anda gabung."); return; }
    if (form.accountType === "new-org"  && !form.newOrgName)  { setError("Isi nama organisasi baru Anda."); return; }
    setLoading(true);
    setTimeout(() => {
      // Submit the org application (if new-org)
      let pendingOrg = null;
      if (form.accountType === "new-org") {
        const app = AuthAPI.submitOrgApplication({
          name: form.newOrgName, type: form.newOrgType,
          applicantName: form.name, applicantEmail: form.email, applicantPhone: form.contactPhone,
          docUrl: form.docFileName || null,
        });
        pendingOrg = app.id;
        setSubmittedOrg(app);
      }

      const r = AuthAPI.register({
        name: form.name,
        instansi: instansiName,
        instansiId: form.accountType === "join-org" ? form.instansiId : (form.accountType === "new-org" ? "pending" : "individual"),
        email: form.email, password: form.password,
        pendingOrg,
      });
      if (r.ok) { setLoading(false); setVerifyStep(true); }
      else { setError(r.error); setLoading(false); }
    }, 500);
  }

  function finishVerification() {
    const r = AuthAPI.finalizeRegistration({
      name: form.name, instansi: instansiName,
      instansiId: form.accountType === "join-org" ? form.instansiId : (form.accountType === "new-org" ? "pending" : "individual"),
      email: form.email,
      pendingOrg: submittedOrg?.id || null,
    });
    if (r.ok) onAuthed(r.user);
  }

  if (verifyStep) {
    const isPendingOrg = form.accountType === "new-org";
    return (
      <div className="auth-stage">
        <div className="auth-card">
          <BrandHeader />
          <div style={{ width: 52, height: 52, borderRadius: "50%",
            background: isPendingOrg ? "var(--warn-bg)" : "var(--ok-bg)",
            color: isPendingOrg ? "var(--warn-ink)" : "var(--ok-ink)",
            display: "grid", placeItems: "center", margin: "0 auto 16px", fontSize: 26 }}>{isPendingOrg ? "⌛" : "✉"}</div>
          <h1 className="auth-h1" style={{ textAlign: "center" }}>
            {isPendingOrg ? "Permohonan organisasi terkirim" : "Konfirmasi email Anda"}
          </h1>
          <p className="auth-sub" style={{ textAlign: "center" }}>
            {isPendingOrg
              ? <>Permohonan pembuatan organisasi <b style={{ color: "var(--ink)" }}>{instansiName}</b> sedang menunggu persetujuan Admin Platform.</>
              : <>Link konfirmasi dikirim ke <b style={{ color: "var(--ink)" }}>{form.email}</b>.</>
            }
          </p>
          <div style={{ background: "var(--surface)", padding: "12px 14px", borderRadius: 8, marginBottom: 16, fontSize: 12.5 }}>
            <b style={{ color: "var(--ink)", display: "block", marginBottom: 5 }}>Ringkasan akun:</b>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 12 }}><span style={{ color: "var(--ink-2)" }}>Nama</span><b>{form.name}</b></div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 12 }}><span style={{ color: "var(--ink-2)" }}>Tipe Akun</span><b>{form.accountType === "individual" ? "Individual" : form.accountType === "join-org" ? "Anggota Organisasi" : "Pengaju Organisasi Baru"}</b></div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 12 }}><span style={{ color: "var(--ink-2)" }}>Organisasi</span><b>{instansiName} {isPendingOrg && <span style={{ color: "var(--warn-ink)", fontSize: 10 }}>(pending)</span>}</b></div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 12 }}><span style={{ color: "var(--ink-2)" }}>Email</span><b>{form.email}</b></div>
          </div>
          {isPendingOrg && (
            <div style={{ background: "var(--warn-bg)", color: "var(--warn-ink)", padding: "10px 12px", borderRadius: 8, fontSize: 11.5, marginBottom: 14, lineHeight: 1.6 }}>
              <b>Apa yang terjadi selanjutnya?</b><br />
              Admin akan meninjau permohonan Anda (biasanya 1×24 jam). Jika disetujui, Anda akan otomatis menjadi <b>Org Admin</b>. Jika ditolak, Anda akan masuk sebagai akun individual. Sambil menunggu, Anda tetap bisa menggunakan platform sebagai individual.
            </div>
          )}
          <button className="auth-submit" onClick={finishVerification}>✓ {isPendingOrg ? "Lanjut Sebagai Individual" : "Saya sudah verifikasi — Masuk"}</button>
          <p style={{ fontSize: 10.5, color: "var(--ink-3)", marginTop: 10, textAlign: "center", fontStyle: "italic" }}>
            Demo: tombol di atas langsung masuk tanpa email sungguhan.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-stage">
      <div className="auth-card wide">
        <BrandHeader />
        <h1 className="auth-h1">Buat akun baru</h1>
        <p className="auth-sub">Daftar sebagai individu, gabung ke organisasi yang sudah ada, atau ajukan organisasi baru untuk persetujuan admin.</p>
        {error && <div className="auth-error">⚠ {error}</div>}
        <form onSubmit={submit}>
          <div className="auth-field">
            <label>Nama Lengkap</label>
            <input required value={form.name} onChange={e => set("name", e.target.value)} placeholder="Nama Anda" />
          </div>

          {/* Account type segmented */}
          <div className="auth-field">
            <label>Tipe Akun</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
              {[
                ["individual", "👤 Individual",  "Tanpa organisasi"],
                ["join-org",   "🏢 Gabung Org",   "Pilih dari daftar"],
                ["new-org",    "✨ Buat Org Baru", "Perlu approval admin"],
              ].map(([id, label, hint]) => (
                <button type="button" key={id} onClick={() => set("accountType", id)}
                  style={{
                    padding: "10px 8px", textAlign: "left",
                    background: form.accountType === id ? "var(--primary-soft)" : "var(--surface)",
                    border: `1px solid ${form.accountType === id ? "var(--primary)" : "var(--border)"}`,
                    borderRadius: 8, cursor: "pointer",
                  }}>
                  <div style={{ fontWeight: 600, fontSize: 12, color: form.accountType === id ? "var(--primary-ink)" : "var(--ink)" }}>{label}</div>
                  <div style={{ fontSize: 10, color: "var(--ink-2)", marginTop: 2 }}>{hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Join existing org */}
          {form.accountType === "join-org" && (
            <div className="auth-field">
              <label>Pilih Organisasi</label>
              <select required value={form.instansiId} onChange={e => set("instansiId", e.target.value)}
                style={{ width: "100%", height: 44, padding: "0 12px", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", fontSize: 14 }}>
                <option value="">— Pilih organisasi —</option>
                {["pemerintah", "akademik", "swasta", "ngo"].map(type => (
                  <optgroup key={type} label={type.charAt(0).toUpperCase() + type.slice(1)}>
                    {INSTITUTIONS.filter(i => i.type === type).map(i => (
                      <option key={i.id} value={i.id}>{i.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {selectedInst && (
                <div style={{ background: "var(--primary-soft)", borderRadius: 6, padding: "8px 12px", marginTop: 8, fontSize: 11.5, color: "var(--primary-ink)" }}>
                  Layer berlabel <b>Organisasi</b> di <b>{selectedInst.name}</b> akan otomatis terlihat di akun Anda.
                </div>
              )}
            </div>
          )}

          {/* New org */}
          {form.accountType === "new-org" && (
            <div style={{ background: "var(--warn-bg)", border: "1px solid #FCD9A6", borderRadius: 8, padding: "12px 14px", marginBottom: 12 }}>
              <div style={{ fontSize: 11.5, color: "var(--warn-ink)", marginBottom: 10, lineHeight: 1.5 }}>
                <b>⌛ Persetujuan Admin Diperlukan.</b> Permohonan akan masuk antrian admin. Jika disetujui, Anda menjadi <b>Org Admin</b>; jika ditolak, akun Anda menjadi <b>Individual</b>.
              </div>
              <div className="auth-field" style={{ marginBottom: 10 }}>
                <label>Nama Organisasi Baru *</label>
                <input value={form.newOrgName} onChange={e => set("newOrgName", e.target.value)} placeholder="cth: Koperasi Petani Kelapa Sulut" />
              </div>
              <div className="auth-field-row" style={{ marginBottom: 10 }}>
                <div className="auth-field">
                  <label>Jenis Lembaga *</label>
                  <select value={form.newOrgType} onChange={e => set("newOrgType", e.target.value)}>
                    <option value="pemerintah">Pemerintah / BUMN</option>
                    <option value="akademik">Akademik / Riset</option>
                    <option value="swasta">Swasta / Industri</option>
                    <option value="ngo">NGO / Yayasan / Koperasi</option>
                  </select>
                </div>
                <div className="auth-field">
                  <label>No. Telp. Penanggung Jawab</label>
                  <input value={form.contactPhone} onChange={e => set("contactPhone", e.target.value)} placeholder="+62 812-…" />
                </div>
              </div>
              <div className="auth-field" style={{ marginBottom: 0 }}>
                <label>Dokumen Pendukung <span style={{ color: "var(--ink-3)" }}>(opsional — akta/SK/NPWP)</span></label>
                <input type="file" accept=".pdf,.jpg,.png"
                  onChange={e => set("docFileName", e.target.files?.[0]?.name || "")}
                  style={{ width: "100%", height: 38, padding: "6px 8px", fontSize: 11.5 }} />
                {form.docFileName && <div style={{ fontSize: 11, color: "var(--primary-ink)", marginTop: 4, fontFamily: "var(--mono)" }}>📎 {form.docFileName}</div>}
              </div>
            </div>
          )}

          <div className="auth-field">
            <label>Email</label>
            <input type="email" required value={form.email} onChange={e => set("email", e.target.value)} placeholder="nama@instansi.id" />
          </div>
          <div className="auth-field-row">
            <div className="auth-field">
              <label>Password</label>
              <input type="password" required value={form.password} onChange={e => set("password", e.target.value)} placeholder="Min. 6 karakter" />
            </div>
            <div className="auth-field">
              <label>Konfirmasi Password</label>
              <input type="password" required value={form.confirm} onChange={e => set("confirm", e.target.value)} placeholder="Ulangi password" />
            </div>
          </div>
          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Memproses…" : (form.accountType === "new-org" ? "Ajukan Permohonan & Buat Akun" : "Buat Akun")}
          </button>
        </form>
        <div className="auth-foot">Sudah punya akun? <button onClick={onSwitch}>Masuk</button></div>
      </div>
    </div>
  );
};
