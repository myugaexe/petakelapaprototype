// admin.jsx — Admin Platform page (Persona 0 from user story v4)
// Three tabs: Akun Pengguna · Permohonan Organisasi · Layer Governance
// + Audit log + summary stats.

const ADMIN_TAB_ICONS = {
  overview: "🏠",
  accounts: "👥",
  orgs: "✨",
  layers: "📚",
  audit: "📜",
};

window.AdminPlatformPage = function AdminPlatformPage({ user, onAddNotification }) {
  const [tab, setTab] = React.useState("overview");
  const [, force] = React.useReducer(x => x + 1, 0);

  // ---- Reload helpers ----
  const accounts = AuthAPI.getAllAccounts();
  const orgQueue = AuthAPI.getOrgQueue();
  const allUserLayers = AuthAPI.getAllUserLayers();

  const pendingCount = orgQueue.filter(o => o.status === "pending").length;
  const activeCount = accounts.filter(a => a.status !== "suspended").length;
  const suspendedCount = accounts.filter(a => a.status === "suspended").length;
  const adminCount = accounts.filter(a => a.role === "admin").length;

  // Audit log (kept in localStorage; seed if missing)
  const [audit, setAudit] = React.useState(() => {
    try { const r = localStorage.getItem("pkd_admin_audit"); return r ? JSON.parse(r) : seedAudit(); } catch (e) { return seedAudit(); }
  });
  function seedAudit() {
    const seed = [
      { ts: "2026-05-16 09:32", admin: "Admin Platform", action: "APPROVE_ORG",   target: "PT Mitra Coco Tani",        detail: "Disetujui sebagai organisasi swasta" },
      { ts: "2026-05-15 14:18", admin: "Admin Platform", action: "SUSPEND_USER",  target: "spam@example.com",          detail: "Suspended: spam activity" },
      { ts: "2026-05-15 11:04", admin: "Admin Platform", action: "DISABLE_LAYER", target: "Layer Riset Curah Hujan",   detail: "Akses paksa diubah ke privat (data sensitif)" },
    ];
    localStorage.setItem("pkd_admin_audit", JSON.stringify(seed));
    return seed;
  }
  function logAudit(action, target, detail) {
    const entry = { ts: new Date().toISOString().slice(0, 16).replace("T", " "), admin: user.name, action, target, detail };
    const next = [entry, ...audit].slice(0, 200);
    setAudit(next);
    localStorage.setItem("pkd_admin_audit", JSON.stringify(next));
  }

  // ============ Actions ============
  function handleApproveOrg(item) {
    AuthAPI.approveOrg(item.id, "");
    logAudit("APPROVE_ORG", item.name, `Disetujui · pemohon ${item.applicantEmail}`);
    onAddNotification && onAddNotification({ type: "success", title: "Organisasi disetujui", body: item.name + " sekarang aktif. " + item.applicantName + " menjadi Org Admin." });
    force();
  }
  function handleRejectOrg(item) {
    const reason = window.prompt("Alasan penolakan (akan dikirim ke pemohon):", "Dokumen pendukung tidak valid.");
    if (reason === null) return;
    AuthAPI.rejectOrg(item.id, reason);
    logAudit("REJECT_ORG", item.name, "Ditolak · " + reason);
    onAddNotification && onAddNotification({ type: "warn", title: "Permohonan ditolak", body: item.name + " — pemohon dialihkan ke akun individual." });
    force();
  }
  function handleSetUserStatus(email, status) {
    AuthAPI.setAccountStatus(email, status);
    logAudit(status === "suspended" ? "SUSPEND_USER" : "ACTIVATE_USER", email, status);
    onAddNotification && onAddNotification({ type: status === "suspended" ? "warn" : "success", title: status === "suspended" ? "Akun di-suspend" : "Akun diaktifkan", body: email });
    force();
  }
  function handleSetUserRole(email, role) {
    AuthAPI.setAccountRole(email, role);
    logAudit("CHANGE_ROLE", email, "→ " + role);
    onAddNotification && onAddNotification({ type: "info", title: "Peran diubah", body: email + " → " + role });
    force();
  }
  function handleForceLayerAccess(layerId, access) {
    AuthAPI.setLayerAccess(layerId, access);
    logAudit("CHANGE_LAYER_ACCESS", layerId, "→ " + access);
    onAddNotification && onAddNotification({ type: "info", title: "Akses layer diubah", body: "Layer ID " + layerId + " → " + access });
    force();
  }
  function handleRemoveLayer(l) {
    if (!window.confirm("Hapus layer \"" + l.name + "\" secara permanen? Aksi ini tidak bisa di-undo.")) return;
    AuthAPI.removeLayer(l.id);
    logAudit("DELETE_LAYER", l.name, l.id);
    onAddNotification && onAddNotification({ type: "warn", title: "Layer dihapus", body: l.name });
    force();
  }

  // ============ Render ============
  return (
    <div className="analitik" style={{ padding: "24px 32px 48px" }}>
      <div className="analitik-head">
        <div>
          <div className="rp-eyebrow" style={{ color: "var(--danger-ink)" }}>ADMIN PLATFORM · PETAKELAPA.ID</div>
          <h1>Platform Governance Console</h1>
          <div className="ah-sub">
            Manajemen akun, persetujuan organisasi baru, dan pemantauan layer seluruh platform.
            {pendingCount > 0 && <span style={{ marginLeft: 10, background: "var(--warn-bg)", color: "var(--warn-ink)", padding: "2px 9px", borderRadius: 999, fontSize: 11, fontWeight: 600 }}>⌛ {pendingCount} permohonan baru menunggu</span>}
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="an-stats">
        <div className="an-stat">
          <div className="as-label">Total Akun</div>
          <div className="as-val">{accounts.length}</div>
          <div className="as-sub">{activeCount} aktif · {suspendedCount} suspended</div>
        </div>
        <div className="an-stat">
          <div className="as-label">Permohonan Org Baru</div>
          <div className="as-val" style={{ color: pendingCount > 0 ? "var(--warn-ink)" : "var(--primary)" }}>{pendingCount}</div>
          <div className="as-sub">menunggu review</div>
        </div>
        <div className="an-stat">
          <div className="as-label">Layer Pengguna</div>
          <div className="as-val">{allUserLayers.length}</div>
          <div className="as-sub">{allUserLayers.filter(l => l.access === "publik").length} publik · {allUserLayers.filter(l => l.access === "organisasi" || l.shared).length} organisasi</div>
        </div>
        <div className="an-stat">
          <div className="as-label">Admin Platform</div>
          <div className="as-val">{adminCount}</div>
          <div className="as-sub">role: admin</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="an-tabs" style={{ marginBottom: 18 }}>
        {[
          ["overview", "Ringkasan"],
          ["accounts", "Akun Pengguna"],
          ["orgs",     "Permohonan Organisasi" + (pendingCount > 0 ? ` (${pendingCount})` : "")],
          ["layers",   "Governance Layer"],
          ["audit",    "Audit Log"],
        ].map(([k, label]) => (
          <button key={k} className={"an-tab " + (tab === k ? "on" : "")} onClick={() => setTab(k)}>
            <span>{ADMIN_TAB_ICONS[k]}</span>{label}
          </button>
        ))}
      </div>

      {tab === "overview"  && <AdminOverview accounts={accounts} orgQueue={orgQueue} userLayers={allUserLayers} audit={audit} setTab={setTab} />}
      {tab === "accounts"  && <AdminAccountsTab accounts={accounts} onStatus={handleSetUserStatus} onRole={handleSetUserRole} />}
      {tab === "orgs"      && <AdminOrgsTab queue={orgQueue} onApprove={handleApproveOrg} onReject={handleRejectOrg} />}
      {tab === "layers"    && <AdminLayersTab layers={allUserLayers} onForceAccess={handleForceLayerAccess} onRemove={handleRemoveLayer} />}
      {tab === "audit"     && <AdminAuditTab audit={audit} />}
    </div>
  );
};

// ========================= OVERVIEW =========================
function AdminOverview({ accounts, orgQueue, userLayers, audit, setTab }) {
  const pending = orgQueue.filter(o => o.status === "pending").slice(0, 3);
  const recent = audit.slice(0, 6);
  return (
    <div className="an-grid">
      <div className="an-card">
        <div className="an-head-row">
          <div>
            <h3>Permohonan Organisasi Terbaru</h3>
            <div className="an-sub">Approve untuk mengaktifkan organisasi & menjadikan pemohon sebagai Org Admin.</div>
          </div>
          <button className="btn-outline-primary" onClick={() => setTab("orgs")}>Lihat Semua →</button>
        </div>
        {pending.length === 0 ? (
          <div style={{ padding: "30px 0", textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
            ✓ Tidak ada permohonan menunggu
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {pending.map(o => (
              <div key={o.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "center", padding: "10px 12px", background: "var(--surface)", border: "1px solid var(--border-soft)", borderRadius: 8 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{o.name}</div>
                  <div style={{ fontSize: 11, color: "var(--ink-2)", marginTop: 2 }}>
                    <span style={{ background: "var(--bg)", padding: "1px 6px", borderRadius: 4, marginRight: 6, fontSize: 10, fontWeight: 600 }}>{o.type}</span>
                    {o.applicantName} · {o.applicantEmail}
                  </div>
                </div>
                <button className="btn-ghost" onClick={() => setTab("orgs")} style={{ fontSize: 11.5 }}>Review →</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="an-card">
        <h3>Aktivitas Admin Terbaru</h3>
        <div className="an-sub">Setiap tindakan Admin tercatat dengan timestamp.</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 10 }}>
          {recent.map((a, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "70px 1fr", gap: 10, padding: "7px 10px", background: "var(--surface)", borderRadius: 6, fontSize: 11.5 }}>
              <span style={{ fontFamily: "var(--mono)", fontSize: 9, padding: "2px 6px", borderRadius: 3, background: actionColor(a.action), color: "white", fontWeight: 700, alignSelf: "center", textAlign: "center", letterSpacing: "0.04em" }}>{a.action}</span>
              <div>
                <div style={{ fontWeight: 500 }}>{a.target}</div>
                <div style={{ fontSize: 10, color: "var(--ink-3)", fontFamily: "var(--mono)" }}>{a.ts} · {a.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function actionColor(action) {
  if (action.startsWith("APPROVE")) return "#2D6A4F";
  if (action.startsWith("REJECT") || action.startsWith("DELETE")) return "#991B1B";
  if (action.startsWith("SUSPEND")) return "#92400E";
  if (action.startsWith("ACTIVATE")) return "#2D6A4F";
  if (action.startsWith("CHANGE")) return "#1E40AF";
  return "#6B7280";
}

// ========================= ACCOUNTS TAB =========================
function AdminAccountsTab({ accounts, onStatus, onRole }) {
  const [query, setQuery] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState("all");
  const [filterRole, setFilterRole] = React.useState("all");
  const [filterType, setFilterType] = React.useState("all"); // individual | org

  const filtered = accounts.filter(a => {
    if (query && !(a.name + " " + a.email + " " + a.instansi).toLowerCase().includes(query.toLowerCase())) return false;
    const status = a.status || "active";
    if (filterStatus !== "all" && status !== filterStatus) return false;
    if (filterRole !== "all" && (a.role || "user") !== filterRole) return false;
    if (filterType !== "all") {
      const isOrg = a.instansiId && a.instansiId !== "individual" && a.instansiId !== "pending";
      if (filterType === "org" && !isOrg) return false;
      if (filterType === "individual" && isOrg) return false;
    }
    return true;
  });

  return (
    <div className="an-card">
      <div className="an-head-row">
        <div>
          <h3>Manajemen Akun ({filtered.length}/{accounts.length})</h3>
          <div className="an-sub">Aktivasi, suspensi, perubahan peran. Setiap tindakan tercatat di audit log.</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari nama / email / org…"
            style={{ width: 240, height: 34, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12.5, background: "var(--bg)" }} />
          <select value={filterType} onChange={e => setFilterType(e.target.value)} style={{ height: 34, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, background: "var(--bg)" }}>
            <option value="all">Semua tipe</option><option value="individual">Individual</option><option value="org">Organisasi</option>
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ height: 34, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, background: "var(--bg)" }}>
            <option value="all">Semua status</option><option value="active">Aktif</option><option value="suspended">Suspended</option>
          </select>
          <select value={filterRole} onChange={e => setFilterRole(e.target.value)} style={{ height: 34, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, background: "var(--bg)" }}>
            <option value="all">Semua peran</option><option value="user">User</option><option value="admin">Admin</option>
          </select>
        </div>
      </div>

      <table className="ranking-table">
        <thead>
          <tr>
            <th>Nama</th>
            <th>Email</th>
            <th>Organisasi</th>
            <th>Peran</th>
            <th>Status</th>
            <th style={{ textAlign: "right" }}>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map(a => {
            const status = a.status || "active";
            const role = a.role || "user";
            return (
              <tr key={a.email}>
                <td style={{ fontWeight: 500 }}>{a.name}</td>
                <td style={{ fontFamily: "var(--mono)", fontSize: 11.5 }}>{a.email}</td>
                <td>
                  {a.instansi}
                  {a.pendingOrg && <span style={{ background: "var(--warn-bg)", color: "var(--warn-ink)", fontSize: 9.5, fontWeight: 700, padding: "1px 6px", borderRadius: 3, marginLeft: 6 }}>PENDING ORG</span>}
                </td>
                <td>
                  <select value={role} onChange={e => onRole(a.email, e.target.value)}
                    style={{ background: role === "admin" ? "var(--danger-bg)" : "var(--surface)", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 6px", fontSize: 11.5, fontWeight: 500 }}>
                    <option value="user">user</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td>
                  <span style={{ background: status === "active" ? "var(--ok-bg)" : "var(--warn-bg)", color: status === "active" ? "var(--ok-ink)" : "var(--warn-ink)", padding: "2px 8px", borderRadius: 999, fontSize: 10.5, fontWeight: 600 }}>
                    {status === "active" ? "● Aktif" : "⏸ Suspended"}
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  {status === "active"
                    ? <button className="btn-ghost" style={{ fontSize: 11, padding: "4px 10px" }} onClick={() => onStatus(a.email, "suspended")}>⏸ Suspend</button>
                    : <button className="btn-primary sm" onClick={() => onStatus(a.email, "active")}>▶ Aktifkan</button>
                  }
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ========================= ORG APPROVAL QUEUE =========================
function AdminOrgsTab({ queue, onApprove, onReject }) {
  const [filter, setFilter] = React.useState("pending");
  const filtered = queue.filter(o => filter === "all" || o.status === filter);

  return (
    <div className="an-card">
      <div className="an-head-row">
        <div>
          <h3>Permohonan Pembuatan Organisasi</h3>
          <div className="an-sub">Setujui untuk mengaktifkan organisasi & mengangkat pemohon sebagai Org Admin. Tolak untuk menjadikan pemohon sebagai akun individual.</div>
        </div>
        <div className="seg">
          {[["pending", `Menunggu (${queue.filter(o => o.status === "pending").length})`], ["approved", "Disetujui"], ["rejected", "Ditolak"], ["all", "Semua"]].map(([id, label]) => (
            <button key={id} className={filter === id ? "on" : ""} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div style={{ padding: "40px 0", textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
          Tidak ada permohonan {filter === "pending" ? "menunggu" : filter}.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.map(o => (
            <div key={o.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "16px 18px", background: o.status === "pending" ? "var(--bg)" : "var(--surface)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 14, alignItems: "flex-start" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{o.name}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, background: "var(--surface)", color: "var(--ink-2)", padding: "1px 7px", borderRadius: 999, letterSpacing: "0.05em", textTransform: "uppercase" }}>{o.type}</span>
                    <OrgStatusBadge status={o.status} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, marginTop: 8, fontSize: 12 }}>
                    <div><span style={{ color: "var(--ink-3)" }}>Pemohon:</span> <b>{o.applicantName}</b></div>
                    <div><span style={{ color: "var(--ink-3)" }}>Email:</span> <span style={{ fontFamily: "var(--mono)", fontSize: 11 }}>{o.applicantEmail}</span></div>
                    <div><span style={{ color: "var(--ink-3)" }}>Telepon:</span> <span style={{ fontFamily: "var(--mono)", fontSize: 11 }}>{o.applicantPhone || "—"}</span></div>
                    <div><span style={{ color: "var(--ink-3)" }}>Diajukan:</span> <span style={{ fontFamily: "var(--mono)", fontSize: 11 }}>{o.submittedAt}</span></div>
                  </div>
                  {o.docUrl && (
                    <div style={{ marginTop: 10, padding: "8px 12px", background: "var(--surface)", borderRadius: 6, fontSize: 11.5, display: "flex", alignItems: "center", gap: 8 }}>
                      📎 <span style={{ fontFamily: "var(--mono)" }}>{o.docUrl}</span>
                      <span style={{ marginLeft: "auto", fontSize: 10, color: "var(--ink-3)" }}>Dokumen pendukung</span>
                    </div>
                  )}
                  {o.adminNote && (
                    <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--ink-2)", fontStyle: "italic" }}>
                      <b>Catatan admin:</b> {o.adminNote}
                    </div>
                  )}
                </div>
                {o.status === "pending" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 140 }}>
                    <button className="btn-primary" onClick={() => onApprove(o)}>✓ Setujui</button>
                    <button className="btn-ghost" style={{ color: "var(--danger-ink)", borderColor: "#FECACA" }} onClick={() => onReject(o)}>✕ Tolak</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function OrgStatusBadge({ status }) {
  const p = {
    pending:  { bg: "var(--warn-bg)",  ink: "var(--warn-ink)",  label: "⌛ Menunggu" },
    approved: { bg: "var(--ok-bg)",    ink: "var(--ok-ink)",    label: "✓ Disetujui" },
    rejected: { bg: "var(--danger-bg)",ink: "var(--danger-ink)",label: "✕ Ditolak" },
  }[status] || { bg: "var(--surface)", ink: "var(--ink-2)", label: status };
  return <span style={{ background: p.bg, color: p.ink, padding: "2px 8px", borderRadius: 999, fontSize: 10.5, fontWeight: 600 }}>{p.label}</span>;
}

// ========================= LAYER GOVERNANCE =========================
function AdminLayersTab({ layers, onForceAccess, onRemove }) {
  const [query, setQuery] = React.useState("");
  const [filterAccess, setFilterAccess] = React.useState("all");
  const [filterGeom, setFilterGeom] = React.useState("all");

  // Combine system layers (read-only) + user layers
  const system = PKD.LAYERS.flatMap(g => g.items.map(i => ({ ...i, source: "system", instansi: "PetaKelapa Sistem", createdBy: "system", access: "publik", group: g.group, geomType: i.id.startsWith("der-") ? "polygon" : "polygon" })));
  const combined = [...layers.map(l => ({ ...l, source: "user" })), ...system];

  const filtered = combined.filter(l => {
    if (query && !(l.name + " " + (l.instansi || "") + " " + (l.createdBy || "")).toLowerCase().includes(query.toLowerCase())) return false;
    const access = l.access || (l.shared ? "organisasi" : "privat");
    if (filterAccess !== "all" && access !== filterAccess) return false;
    if (filterGeom !== "all" && l.geomType !== filterGeom) return false;
    return true;
  });

  return (
    <div className="an-card">
      <div className="an-head-row">
        <div>
          <h3>Governance Layer Platform</h3>
          <div className="an-sub">Pantau semua layer; ubah paksa akses (mis. publik → privat untuk data sensitif) atau hapus pelanggar kebijakan.</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari layer / pemilik…"
            style={{ width: 240, height: 34, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12.5, background: "var(--bg)" }} />
          <select value={filterAccess} onChange={e => setFilterAccess(e.target.value)} style={{ height: 34, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, background: "var(--bg)" }}>
            <option value="all">Semua akses</option><option value="privat">Privat</option><option value="organisasi">Organisasi</option><option value="publik">Publik</option>
          </select>
          <select value={filterGeom} onChange={e => setFilterGeom(e.target.value)} style={{ height: 34, padding: "0 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, background: "var(--bg)" }}>
            <option value="all">Semua geometri</option><option value="polygon">Polygon</option><option value="points">Points</option><option value="line">Line</option><option value="raster">Raster</option>
          </select>
        </div>
      </div>

      <table className="ranking-table">
        <thead>
          <tr>
            <th>Layer</th>
            <th>Pemilik</th>
            <th>Tipe</th>
            <th>Akses</th>
            <th>Dibuat</th>
            <th style={{ textAlign: "right" }}>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(0, 100).map(l => {
            const access = l.access || (l.shared ? "organisasi" : "privat");
            const isSystem = l.source === "system";
            return (
              <tr key={l.id}>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ fontSize: 14 }}>{l.icon || "•"}</span>
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 12.5 }}>{l.name}</div>
                      <div style={{ fontSize: 10, color: "var(--ink-3)", fontFamily: "var(--mono)" }}>{l.id} · {l.group || "—"}</div>
                    </div>
                  </div>
                </td>
                <td style={{ fontSize: 11.5 }}>
                  {isSystem ? <span style={{ fontSize: 10, fontWeight: 700, background: "var(--surface)", padding: "1px 6px", borderRadius: 3, color: "var(--ink-2)" }}>SISTEM</span> : <>
                    <div>{l.instansi || "—"}</div>
                    <div style={{ fontSize: 10, color: "var(--ink-3)", fontFamily: "var(--mono)" }}>{l.createdBy || "?"}</div>
                  </>}
                </td>
                <td><span style={{ fontFamily: "var(--mono)", fontSize: 10.5, background: "var(--surface)", padding: "2px 7px", borderRadius: 4 }}>{l.geomType || "polygon"}</span></td>
                <td>
                  {isSystem ? (
                    <span style={{ fontSize: 11, color: "var(--ink-2)" }}>🌐 Publik</span>
                  ) : (
                    <select value={access} onChange={e => onForceAccess(l.id, e.target.value)}
                      style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 6px", fontSize: 11 }}>
                      <option value="privat">🔒 Privat</option>
                      <option value="organisasi">🏢 Organisasi</option>
                      <option value="publik">🌐 Publik</option>
                    </select>
                  )}
                </td>
                <td style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--ink-2)" }}>{l.createdAt || "—"}</td>
                <td style={{ textAlign: "right" }}>
                  {!isSystem && (
                    <button className="btn-ghost" style={{ color: "var(--danger-ink)", borderColor: "#FECACA", fontSize: 11, padding: "4px 10px" }} onClick={() => onRemove(l)}>🗑 Hapus</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {filtered.length > 100 && (
        <div style={{ marginTop: 12, padding: 10, background: "var(--surface)", borderRadius: 6, fontSize: 11.5, color: "var(--ink-2)", textAlign: "center" }}>
          Menampilkan 100 dari {filtered.length} layer. Persempit pencarian untuk melihat lainnya.
        </div>
      )}
    </div>
  );
}

// ========================= AUDIT LOG =========================
function AdminAuditTab({ audit }) {
  return (
    <div className="an-card">
      <div className="an-head-row">
        <div>
          <h3>Audit Log Admin</h3>
          <div className="an-sub">Setiap tindakan Admin Platform tercatat dengan timestamp & identitas Admin.</div>
        </div>
        <span style={{ fontSize: 11.5, color: "var(--ink-2)", fontFamily: "var(--mono)" }}>{audit.length} entri</span>
      </div>
      <table className="ranking-table">
        <thead>
          <tr>
            <th style={{ width: 130 }}>Timestamp</th>
            <th style={{ width: 140 }}>Admin</th>
            <th style={{ width: 130 }}>Tindakan</th>
            <th>Target</th>
            <th>Detail</th>
          </tr>
        </thead>
        <tbody>
          {audit.map((a, i) => (
            <tr key={i}>
              <td style={{ fontFamily: "var(--mono)", fontSize: 11 }}>{a.ts}</td>
              <td style={{ fontSize: 11.5 }}>{a.admin}</td>
              <td><span style={{ fontFamily: "var(--mono)", fontSize: 9.5, padding: "2px 7px", borderRadius: 3, background: actionColor(a.action), color: "white", fontWeight: 700, letterSpacing: "0.04em" }}>{a.action}</span></td>
              <td style={{ fontSize: 12 }}>{a.target}</td>
              <td style={{ fontSize: 11.5, color: "var(--ink-2)" }}>{a.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
