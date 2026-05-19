// Main app — auth flow + unified single-role dashboard with /peta and /analitik routes.

const { useState, useEffect, useMemo, useRef } = React;

function App() {
  const [user, setUser] = useState(null);
  const [authView, setAuthView] = useState("login");
  const [bootLoading, setBootLoading] = useState(true);

  useEffect(() => {
    // Auto-seed Cesium Ion tokens
    if (!localStorage.getItem("pkd_cesium_token")) {
      localStorage.setItem("pkd_cesium_token",
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJiYWYzYjJmMC0xNzYwLTQ2MGUtOTZjNC0zOTAzNWM2ZDM2MTAiLCJpZCI6Mzk0MjA3LCJpYXQiOjE3NzIwMjA0NjV9.OJTIGUAuVdyedsXSZl_MhFL3Zcx3MsYUmAr0B4LuHjI"
      );
    }
    if (!localStorage.getItem("pkd_cesium_upload_token")) {
      localStorage.setItem("pkd_cesium_upload_token",
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJiNGM4NjgyOS03OWQ0LTQ0ZGEtODJlOS1jYmJkMzJlM2JkZTEiLCJpZCI6Mzk0MjA3LCJpYXQiOjE3NzY5MTYxMzF9.BdlXfKXdTyxJOExQlnkMyNcpXJfglaWJmpoJAkJlnMA"
      );
    }
    setTimeout(() => {
      const sess = AuthAPI.getCurrent();
      if (sess) setUser(sess);
      setBootLoading(false);
    }, 250);
  }, []);

  function handleLogout() {
    AuthAPI.logout();
    setUser(null);
    setAuthView("login");
  }

  if (bootLoading) {
    return <div className="full-loading"><span className="spinner" /></div>;
  }

  if (!user) {
    if (authView === "register") {
      return <RegisterScreen onAuthed={setUser} onSwitch={() => setAuthView("login")} />;
    }
    return <LoginScreen onAuthed={setUser} onSwitch={() => setAuthView("register")} />;
  }

  return <Dashboard user={user} onLogout={handleLogout} />;
}

function readRoute() {
  const h = window.location.hash || "";
  if (h.includes("admin")) return "admin";
  if (h.includes("analitik")) return "analitik";
  return "peta";
}

function Dashboard({ user, onLogout }) {
  const isAdmin = user.role === "admin";
  // Admins land on /admin by default
  const [route, setRoute] = useState(() => {
    if (isAdmin && !window.location.hash) return "admin";
    return readRoute();
  });

  useEffect(() => {
    function onHash() { setRoute(readRoute()); }
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function nav(r) {
    window.location.hash = "/" + r;
    setRoute(r);
  }

  // Layer state
  const defaultActive = new Set();
  PKD.LAYERS.forEach(g => g.items.forEach(i => { if (i.default) defaultActive.add(i.id); }));
  const [activeLayers, setActiveLayers] = useState(defaultActive);
  const [opacities, setOpacities] = useState({});

  // Per-layer overridden thresholds (defaults loaded from PKD.THRESHOLDS)
  const [thresholds, setThresholds] = useState(() => {
    const t = {};
    Object.entries(PKD.THRESHOLDS).forEach(([k, v]) => { t[k] = { ...v }; });
    return t;
  });

  // Layer data overrides — when user uploads, mark the layer as "user-data"
  const [layerOverrides, setLayerOverrides] = useState({});

  // User-created layers (persisted)
  const [userLayers, setUserLayers] = useState(() => {
    try { const r = localStorage.getItem("pkd_user_layers"); return r ? JSON.parse(r) : []; } catch(e) { return []; }
  });

  // Layer group assignments: { layerId: "GroupName" } — overrides default group for any layer
  const [groupAssignments, setGroupAssignmentsState] = useState(() => {
    try { const r = localStorage.getItem("pkd_group_assignments"); return r ? JSON.parse(r) : {}; } catch(e) { return {}; }
  });

  function setGroupAssignment(layerId, groupName) {
    const updated = { ...groupAssignments, [layerId]: groupName };
    setGroupAssignmentsState(updated);
    localStorage.setItem("pkd_group_assignments", JSON.stringify(updated));
  }

  // Layer groups (persisted) — kept for backward compat but display handled via groupAssignments
  const [layerGroups, setLayerGroups] = useState(() => {
    try { const r = localStorage.getItem("pkd_layer_groups"); return r ? JSON.parse(r) : []; } catch(e) { return []; }
  });

  // Modal visibility
  const [showAddLayer, setShowAddLayer] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [createGroupPreselect, setCreateGroupPreselect] = useState([]);
  const [editingLayer, setEditingLayer] = useState(null);  // layer object being edited
  const [drawingMode, setDrawingMode] = useState(null);    // { geomType, pendingForm } | null
  const [saveIntersectOpen, setSaveIntersectOpen] = useState(false);

  function addUserLayer(layer, groupName) {
    const newLayers = [...userLayers, layer];
    setUserLayers(newLayers);
    localStorage.setItem("pkd_user_layers", JSON.stringify(newLayers));
    setActiveLayers(prev => new Set([...prev, layer.id]));
    if (groupName && groupName !== layer.group) setGroupAssignment(layer.id, groupName);
    pushNotification({
      type: "success",
      title: "Layer berhasil dibuat",
      body: `${layer.name} · Akses: ${layer.access === "publik" ? "🌐 Publik" : layer.access === "organisasi" ? "🏢 Organisasi (" + (layer.orgPermission === "edit" ? "Baca & Edit" : "Hanya Baca") + ")" : "🔒 Privat"}`,
    });
  }

  function updateUserLayer(updated) {
    const newLayers = userLayers.map(l => l.id === updated.id ? updated : l);
    setUserLayers(newLayers);
    localStorage.setItem("pkd_user_layers", JSON.stringify(newLayers));
    // Also update group assignment if group changed
    if (updated.group) setGroupAssignment(updated.id, updated.group);
  }

  function deleteUserLayer(id) {
    const newLayers = userLayers.filter(l => l.id !== id);
    setUserLayers(newLayers);
    localStorage.setItem("pkd_user_layers", JSON.stringify(newLayers));
    setActiveLayers(prev => { const n = new Set(prev); n.delete(id); return n; });
  }

  function saveLayerGroup(name, layerIds) {
    const existing = layerGroups.find(g => g.name === name);
    let updated;
    if (existing) {
      updated = layerGroups.map(g => g.name === name ? { ...g, layerIds: [...new Set([...g.layerIds, ...layerIds])] } : g);
    } else {
      updated = [...layerGroups, { name, layerIds }];
    }
    setLayerGroups(updated);
    localStorage.setItem("pkd_layer_groups", JSON.stringify(updated));
    // Apply group assignment to each layer
    layerIds.forEach(id => setGroupAssignment(id, name));
  }

  // All existing group names for dropdowns
  const existingGroupNames = [...new Set([
    ...PKD.LAYERS.map(g => g.group),
    ...Object.values(groupAssignments),
    ...userLayers.map(l => l.group).filter(Boolean),
  ])].filter(Boolean);

  // Selections
  const [selectedKab, setSelectedKab] = useState(null);
  const [selectedPort, setSelectedPort] = useState(null);
  const [selectedFactory, setSelectedFactory] = useState(null);

  // Map mode & investor derivatif
  const [mode, setMode] = useState("default");
  const [investDerivatif, setInvestDerivatif] = useState("VCO");
  const [derivatifFilter, setDerivatifFilter] = useState("semua");

  // Intersection state
  const [conditions, setConditions] = useState([]);
  const [intersectionHits, setIntersectionHits] = useState(null);
  const [intersectionRuntime, setIntersectionRuntime] = useState(0);
  const [computing, setComputing] = useState(false);
  const [intersOpen, setIntersOpen] = useState(false);
  // Per-condition status: array of { status: "waiting"|"processing"|"ready", duration, hitCount }
  const [conditionStatus, setConditionStatus] = useState([]);

  // Toast notifications (in-app)
  const [notifications, setNotifications] = useState([]);
  function pushNotification(n) {
    const id = "n-" + Date.now() + "-" + Math.random();
    setNotifications(prev => [...prev, { id, ts: new Date(), ...n }]);
    setTimeout(() => setNotifications(prev => prev.filter(x => x.id !== id)), n.duration || 6500);
  }

  // Point-click CIAS state (story #9 revision: click coordinate, not just kabupaten)
  const [pointClick, setPointClick] = useState(null); // { lon, lat, cias, contrib[], nearestKab }

  function computePointCIAS(lon, lat) {
    // Find nearest kab; use IDW-style interpolation among 3 closest as a proxy for spatial sampling
    const dists = PKD.KABUPATEN.map(k => {
      const dx = (k.centroid[0] - lon) * 111;
      const dy = (k.centroid[1] - lat) * 111;
      return { k, d: Math.sqrt(dx*dx + dy*dy) };
    }).sort((a, b) => a.d - b.d).slice(0, 3);

    // IDW weights
    const sumW = dists.reduce((s, x) => s + 1/(x.d + 1), 0);
    const weights = dists.map(x => (1/(x.d + 1)) / sumW);

    // CIAS contribution per active layer that has a threshold (story #9: dynamic per active layer)
    const activeIds = Array.from(activeLayers).filter(id => thresholds[id]);
    const contributions = activeIds.map(id => {
      const t = thresholds[id];
      const v = dists.reduce((s, x, i) => s + PKD.layerValue(x.k, id) * weights[i], 0);
      const pass = PKD.passesThreshold(v, t);
      const li = PKD.LAYERS.flatMap(g => g.items).find(it => it.id === id);
      return { id, name: t.label || li?.name || id, icon: li?.icon || "•", value: v, threshold: t, pass };
    });

    // Custom user-layer contributions (story #9 revision: custom layers join CIAS)
    const customContribs = (userLayers || []).filter(l => activeLayers.has(l.id)).map(l => {
      const v = l.validationPassRate || 0.7;
      return { id: l.id, name: l.name, icon: l.icon || "•", custom: true, score: v };
    });

    const baseScore = contributions.length
      ? contributions.filter(c => c.pass).length / contributions.length
      : null;
    const customScore = customContribs.length
      ? customContribs.reduce((s, c) => s + c.score, 0) / customContribs.length
      : null;
    let cias;
    if (baseScore != null && customScore != null) cias = baseScore * 0.6 + customScore * 0.4;
    else if (baseScore != null) cias = baseScore;
    else if (customScore != null) cias = customScore;
    else cias = dists[0].k.cias; // fallback

    return { lon, lat, cias, contributions, customContribs, nearestKab: dists[0].k, sampledFrom: dists };
  }

  // Scenario
  const [simParams, setSimParams] = useState({ konversi: 0, kapasitas: 0, road: "rendah" });
  const [scenarios, setScenarios] = useState(PKD.SCENARIOS);
  const [scenarioDelta, setScenarioDelta] = useState(0);

  // Comparison
  const [cmpItems, setCmpItems] = useState([]);

  // Bar3D
  const [bar3D, setBar3D] = useState({ enabled: false, variable: "curah-hujan" });

  // Threshold editor modal state
  const [thresholdEditor, setThresholdEditor] = useState(null); // layerId or null
  const [uploadEditor, setUploadEditor] = useState(null);       // layerId or null

  // User popover
  const [showUserPop, setShowUserPop] = useState(false);

  function runIntersection() {
    setComputing(true);
    setIntersectionHits(null);

    // Initialise per-condition status to "waiting"
    const initial = conditions.map((c, i) => ({ idx: i, status: "waiting", duration: 0, hitCount: 0, layer: c.layer }));
    setConditionStatus(initial);

    const start = performance.now();
    let cumulativeHits = new Set(PKD.KABUPATEN.map(k => k.id));

    // Process each condition sequentially, with a delay per condition so the UI
    // shows real-time progression (story #7 revision).
    function processStep(i, hitsSoFar) {
      if (i >= conditions.length) {
        // All done
        setIntersectionHits(hitsSoFar);
        const elapsed = (performance.now() - start) / 1000;
        setIntersectionRuntime(elapsed);
        setComputing(false);
        pushNotification({
          type: "success",
          title: "Interseksi selesai",
          body: `${hitsSoFar.size} wilayah memenuhi semua kondisi · ${elapsed.toFixed(2)}s`,
        });
        return;
      }
      // Mark current as processing
      setConditionStatus(s => s.map((x, j) => j === i ? { ...x, status: "processing" } : x));
      const stepStart = performance.now();
      setTimeout(() => {
        const c = conditions[i];
        const stepHits = new Set();
        PKD.KABUPATEN.forEach(k => {
          if (!hitsSoFar.has(k.id)) return; // already filtered out by previous step
          const v = PKD.layerValue(k, c.layer);
          let ok = false;
          if (c.op === ">") ok = v > c.val;
          else if (c.op === "<") ok = v < c.val;
          else if (c.op === "=") ok = Math.abs(v - c.val) < (Math.abs(c.val) * 0.05);
          else if (c.op === "between") ok = (v >= c.val && v <= c.val2);
          if (ok) stepHits.add(k.id);
        });
        const stepDur = (performance.now() - stepStart) / 1000;
        setConditionStatus(s => s.map((x, j) => j === i ? { ...x, status: "ready", duration: stepDur, hitCount: stepHits.size } : x));
        processStep(i + 1, stepHits);
      }, 650 + Math.random() * 400);
    }

    processStep(0, cumulativeHits);
  }

  function saveScenario(delta) {
    const ts = new Date().toISOString().slice(0, 16).replace("T", " ");
    setScenarios([...scenarios, { id: "sc-" + Date.now(), name: `Skenario ${scenarios.length + 1}`, delta, ts }]);
    setScenarioDelta(delta);
  }

  function addToCompare(kab) {
    if (!kab) return;
    if (cmpItems.find(k => k.id === kab.id)) return;
    if (cmpItems.length >= 4) return;
    setCmpItems([...cmpItems, kab]);
  }

  function clickKab(k) {
    setSelectedKab(k); setSelectedPort(null); setSelectedFactory(null);
  }

  // ============ ADMIN ROUTE ============
  if (route === "admin" || isAdmin) {
    return (
      <div className="app">
        <div className="stage an-route">
          <Rail current="admin" onNav={nav} user={user} onLogout={onLogout} showUserPop={showUserPop} setShowUserPop={setShowUserPop} isAdmin={isAdmin} />
          <AdminPlatformPage user={user} onAddNotification={pushNotification} />
        </div>
        <NotificationToasts items={notifications} onDismiss={(id) => setNotifications(n => n.filter(x => x.id !== id))} />
      </div>
    );
  }

  // ============ PETA ROUTE ============
  if (route === "peta") {
    return (
      <div className="app">
        <div className="stage">
          <Rail current="peta" onNav={nav} user={user} onLogout={onLogout} showUserPop={showUserPop} setShowUserPop={setShowUserPop} isAdmin={isAdmin} />

          <LayerSidebar
            active={activeLayers}
            setActive={setActiveLayers}
            opacities={opacities}
            setOpacities={setOpacities}
            onAdjustThreshold={(id) => setThresholdEditor(id)}
            onUpload={(id) => setUploadEditor(id)}
            thresholds={thresholds}
            layerOverrides={layerOverrides}
            userLayers={userLayers}
            groupAssignments={groupAssignments}
            setGroupAssignment={setGroupAssignment}
            onAddLayer={() => setShowAddLayer(true)}
            onEditLayer={(layer) => setEditingLayer(layer)}
            onCreateGroup={(presel) => { setCreateGroupPreselect(presel || []); setShowCreateGroup(true); }}
            user={user}
          />

          <main className="map-area">
            {window.Cesium && localStorage.getItem("pkd_cesium_token") ? (
              <CesiumPetaMap
                mode={mode}
                activeLayers={activeLayers}
                derivatifFilter={derivatifFilter}
                onSelectKab={clickKab}
                onSelectPort={p => { setSelectedPort(p); setSelectedKab(null); setSelectedFactory(null); }}
                onSelectFactory={f => { setSelectedFactory(f); setSelectedKab(null); setSelectedPort(null); }}
                selectedKab={selectedKab}
                selectedDerivatif={mode === "investasi" ? investDerivatif : null}
                intersectionHits={mode === "interseksi" ? intersectionHits : null}
                bar3D={bar3D}
                scenarioDelta={scenarioDelta}
                userLayers={userLayers}
                opacities={opacities}
              />
            ) : (
              <PetaMap
                mode={mode}
                activeLayers={activeLayers}
                derivatifFilter={derivatifFilter}
                onSelectKab={clickKab}
                onSelectPort={p => { setSelectedPort(p); setSelectedKab(null); setSelectedFactory(null); }}
                onSelectFactory={f => { setSelectedFactory(f); setSelectedKab(null); setSelectedPort(null); }}
                selectedKab={selectedKab}
                selectedDerivatif={mode === "investasi" ? investDerivatif : null}
                intersectionHits={mode === "interseksi" ? intersectionHits : null}
                bar3D={bar3D}
                scenarioDelta={scenarioDelta}
                userLayers={userLayers}
                opacities={opacities}
              />
            )}

            <MapToolbar />
            <Legend mode={mode} derivatifFilter={mode === "investasi" ? investDerivatif : derivatifFilter} />

            <ModePill
              modes={["default", "cias", "investasi", "interseksi", "titik"]}
              mode={mode}
              setMode={(m) => {
                setMode(m);
                if (m === "interseksi") {
                  // Build a starter condition list from active layers that have thresholds
                  if (conditions.length === 0) {
                    const seeds = [];
                    Array.from(activeLayers).slice(0, 3).forEach(id => {
                      const t = thresholds[id];
                      if (t) seeds.push({ layer: id, op: t.op === "between" ? ">" : t.op, val: t.val, val2: t.val2 });
                    });
                    if (seeds.length === 0) seeds.push({ layer: "ph", op: ">", val: 5.5 });
                    setConditions(seeds);
                  }
                  setIntersOpen(true);
                } else {
                  setIntersOpen(false);
                }
              }}
            />

            {/* Floating port/factory cards still use the absolute info-card */}
            {(selectedPort || selectedFactory) && (
              <InfoFloating
                port={selectedPort}
                factory={selectedFactory}
                onClose={() => { setSelectedPort(null); setSelectedFactory(null); }}
              />
            )}

            {intersOpen && (
              <InterseksiPanel
                computing={computing}
                onClose={() => { setIntersOpen(false); setMode("default"); }}
                onRun={runIntersection}
                conditions={conditions} setConditions={setConditions}
                conditionStatus={conditionStatus}
                hits={intersectionHits} runtime={intersectionRuntime}
                userLayers={userLayers}
                onSaveAsLayer={() => setSaveIntersectOpen(true)}
              />
            )}

            {/* Drawing mode overlay */}
            {drawingMode && (
              <DrawingOverlay
                geomType={drawingMode.geomType}
                onComplete={(pts, coords, gType) => {
                  const form = drawingMode.pendingForm;
                  const groupName = form.group === "__new" ? form.newGroup : form.group;
                  const layer = {
                    id: "user-" + Date.now(),
                    name: form.name,
                    geomType: gType || form.geomType,
                    description: form.description,
                    group: groupName || "User Layers",
                    color: form.color,
                    access: form.access,
                    orgPermission: form.access === "organisasi" ? form.orgPermission : null,
                    shared: form.access === "organisasi",
                    attributes: form.attributes,
                    drawnPoints: coords,
                    fileName: null,
                    createdBy: user?.email,
                    instansi: user?.instansi,
                    createdAt: new Date().toISOString().slice(0,16).replace("T"," "),
                    active: true, opacity: 0.75,
                    validationPassRate: 0.72 + Math.random() * 0.25,
                    icon: GEOM_TYPES.find(t => t.id === (gType || form.geomType))?.icon || "⬤",
                  };
                  addUserLayer(layer, layer.group);
                  setDrawingMode(null);
                }}
                onCancel={() => setDrawingMode(null)}
              />
            )}

            {/* Point-click CIAS overlay (story #9 revision) */}
            {mode === "titik" && (
              <PointCIASOverlay
                onPointClick={(lon, lat) => {
                  const result = computePointCIAS(lon, lat);
                  setPointClick(result);
                }}
                pointResult={pointClick}
                onClose={() => { setPointClick(null); setMode("default"); }}
                activeLayerCount={Array.from(activeLayers).filter(id => thresholds[id]).length}
              />
            )}
          </main>

          <RightDetailsPanel
            kab={selectedKab}
            activeLayers={activeLayers}
            thresholds={thresholds}
            layerOverrides={layerOverrides}
            scenarioDelta={scenarioDelta}
            onCompare={addToCompare}
            onSelectKab={clickKab}
            userLayers={userLayers}
          />
        </div>

        {thresholdEditor && (
          <ThresholdEditorModal
            layerId={thresholdEditor}
            threshold={thresholds[thresholdEditor]}
            onClose={() => setThresholdEditor(null)}
            onSave={(t) => {
              setThresholds(prev => ({ ...prev, [thresholdEditor]: t }));
              setThresholdEditor(null);
            }}
            onReset={() => {
              const def = PKD.THRESHOLDS[thresholdEditor];
              if (def) setThresholds(prev => ({ ...prev, [thresholdEditor]: { ...def } }));
            }}
          />
        )}
        {uploadEditor && (
          <UploadOverrideModal
            layerId={uploadEditor}
            existingOverride={layerOverrides[uploadEditor]}
            onClose={() => setUploadEditor(null)}
            onApply={(meta) => {
              setLayerOverrides(prev => ({ ...prev, [uploadEditor]: meta }));
              setUploadEditor(null);
            }}
            onRemove={() => {
              setLayerOverrides(prev => {
                const n = { ...prev }; delete n[uploadEditor]; return n;
              });
              setUploadEditor(null);
            }}
          />
        )}

        {showAddLayer && (          <AddLayerModal
            onClose={() => setShowAddLayer(false)}
            onSave={(layer, groupName) => { addUserLayer(layer, groupName); }}
            existingGroups={existingGroupNames}
            user={user}
            onStartDrawing={(form) => {
              setShowAddLayer(false);
              setDrawingMode({ geomType: form.geomType, pendingForm: form });
            }}
          />
        )}

        {showCreateGroup && (
          <CreateLayerGroupModal
            userLayers={userLayers}
            selectedIds={createGroupPreselect}
            onClose={() => { setShowCreateGroup(false); setCreateGroupPreselect([]); }}
            onSave={(name, ids) => {
              saveLayerGroup(name, ids);
              // apply group assignment to each selected layer
              ids.forEach(id => setGroupAssignment(id, name));
            }}
          />
        )}

        {editingLayer && (
          <EditLayerModal
            layer={editingLayer}
            onClose={() => setEditingLayer(null)}
            onSave={(updated) => updateUserLayer(updated)}
            onDelete={(id) => deleteUserLayer(id)}
            allGroupNames={existingGroupNames}
          />
        )}

        {saveIntersectOpen && (
          <SaveIntersectionAsLayer
            hits={intersectionHits}
            conditions={conditions}
            onSave={(layer, groupName) => addUserLayer(layer, groupName)}
            onClose={() => setSaveIntersectOpen(false)}
          />
        )}
        <NotificationToasts items={notifications} onDismiss={(id) => setNotifications(n => n.filter(x => x.id !== id))} />
      </div>
    );
  }

  // ============ ANALITIK ROUTE ============
  return (
    <div className="app">
      <div className="stage an-route">
        <Rail current="analitik" onNav={nav} user={user} onLogout={onLogout} showUserPop={showUserPop} setShowUserPop={setShowUserPop} isAdmin={isAdmin} />
        <AnalitikPage
          scenarios={scenarios}
          simParams={simParams}
          setSimParams={setSimParams}
          onSaveScenario={saveScenario}
          scenarioDelta={scenarioDelta}
          cmpItems={cmpItems}
          setCmpItems={setCmpItems}
          thresholds={thresholds}
          onSelectKab={(k) => { clickKab(k); nav("peta"); }}
        />
      </div>
      <NotificationToasts items={notifications} onDismiss={(id) => setNotifications(n => n.filter(x => x.id !== id))} />
    </div>
  );
}

function Rail({ current, onNav, user, onLogout, showUserPop, setShowUserPop, isAdmin }) {
  const initials = user.name.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <aside className="rail">
      <div className="rail-brand">
        <svg width="28" height="28" viewBox="0 0 32 32">
          <defs>
            <linearGradient id="rail-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2D6A4F" /><stop offset="100%" stopColor="#52A77D" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14" fill="#F8F9FA" stroke="#2D6A4F" strokeWidth="1.5" />
          <path d="M 16 8 C 13 11, 11 14, 11 17 C 11 20, 13 22, 16 22 C 19 22, 21 20, 21 17 C 21 14, 19 11, 16 8 Z" fill="url(#rail-grad)" />
        </svg>
      </div>
      {isAdmin ? (
        <button className={"rail-btn " + (current === "admin" ? "on" : "")} onClick={() => onNav("admin")}>
          🛠
          <span className="rail-label">Admin · Platform Governance</span>
        </button>
      ) : (
        <>
          <button className={"rail-btn " + (current === "peta" ? "on" : "")} onClick={() => onNav("peta")}>
            🗺
            <span className="rail-label">Peta · Layer & Land Details</span>
          </button>
          <button className={"rail-btn " + (current === "analitik" ? "on" : "")} onClick={() => onNav("analitik")}>
            📊
            <span className="rail-label">Analitik · Rank & Simulasi</span>
          </button>
        </>
      )}
      <div className="rail-spacer" />
      <div style={{ position: "relative" }}>
        <button className="rail-avatar" onClick={() => setShowUserPop(s => !s)}
          style={isAdmin ? { background: "#991B1B" } : undefined}>{initials}</button>
        {showUserPop && (
          <div className="rail-popover" onClick={e => e.stopPropagation()}>
            <div className="rp-name">
              {user.name}
              {isAdmin && <span style={{ marginLeft: 6, fontSize: 9, background: "var(--danger-bg)", color: "var(--danger-ink)", padding: "1px 5px", borderRadius: 3, fontWeight: 700, letterSpacing: "0.04em", verticalAlign: "middle" }}>ADMIN</span>}
            </div>
            <div className="rp-email">{user.email}</div>
            <div className="rp-instansi">{user.instansi}</div>
            <hr />
            <button onClick={() => { setShowUserPop(false); onLogout(); }}>↪  Keluar</button>
          </div>
        )}
      </div>
    </aside>
  );
}

// ============ Point CIAS overlay (story #9 — click any coordinate) ============
function PointCIASOverlay({ onPointClick, pointResult, onClose, activeLayerCount }) {
  const ref = React.useRef(null);
  const [hover, setHover] = React.useState(null);

  // Same projection as drawing overlay: pixel → WGS84 (Indonesia bbox)
  function pixelToLatLon(x, y) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    const lon = 95 + (x / rect.width) * 46;
    const lat = 6 - (y / rect.height) * 17;
    return [parseFloat(lon.toFixed(5)), parseFloat(lat.toFixed(5))];
  }
  function latLonToPixel(lon, lat) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [(lon - 95) / 46 * rect.width, (6 - lat) / 17 * rect.height];
  }

  function handleClick(e) {
    const rect = ref.current.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const [lon, lat] = pixelToLatLon(x, y);
    if (lon < 94 || lon > 142 || lat < -12 || lat > 7) return;
    onPointClick(lon, lat);
  }

  const screenPos = pointResult ? latLonToPixel(pointResult.lon, pointResult.lat) : null;
  const ciasColor = (c) => c >= 0.8 ? "#2D6A4F" : c >= 0.6 ? "#52A77D" : c >= 0.4 ? "#F4A261" : c >= 0.25 ? "#E76F51" : "#C53030";

  return (
    <div ref={ref} onClick={handleClick}
      onMouseMove={e => {
        const rect = ref.current.getBoundingClientRect();
        setHover({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onMouseLeave={() => setHover(null)}
      style={{ position: "absolute", inset: 0, zIndex: 18, cursor: "crosshair", background: "rgba(45,106,79,0.02)" }}>

      {/* Floating header */}
      <div style={{ position: "absolute", top: 14, left: "50%", transform: "translateX(-50%)",
        background: "rgba(27,67,50,0.95)", color: "white",
        padding: "10px 18px", borderRadius: 999, fontSize: 13, fontWeight: 500,
        display: "flex", alignItems: "center", gap: 12, boxShadow: "0 4px 16px rgba(0,0,0,0.25)" }}>
        <span>📍 Klik koordinat di peta untuk menghitung CIAS</span>
        {activeLayerCount > 0
          ? <span style={{ fontSize: 11, opacity: 0.85, fontFamily: "var(--mono)" }}>({activeLayerCount} layer aktif)</span>
          : <span style={{ fontSize: 11, opacity: 0.85, color: "#FCD9A6" }}>aktifkan layer di kiri agar CIAS dapat dihitung</span>
        }
        <button onClick={(e) => { e.stopPropagation(); onClose(); }}
          style={{ background: "rgba(255,255,255,0.15)", color: "white", border: 0, borderRadius: 6, padding: "5px 11px", fontSize: 12, cursor: "pointer" }}>
          ✕ Tutup
        </button>
      </div>

      {/* Hover crosshair coords */}
      {hover && !pointResult && (
        <>
          <div style={{ position: "absolute", left: hover.x - 0.5, top: 0, bottom: 0, width: 1, background: "rgba(45,106,79,0.4)", pointerEvents: "none" }} />
          <div style={{ position: "absolute", top: hover.y - 0.5, left: 0, right: 0, height: 1, background: "rgba(45,106,79,0.4)", pointerEvents: "none" }} />
          <div style={{ position: "absolute", left: hover.x + 8, top: hover.y - 26, background: "rgba(27,67,50,0.85)", color: "white", padding: "3px 9px", borderRadius: 4, fontSize: 10.5, fontFamily: "var(--mono)", pointerEvents: "none" }}>
            {pixelToLatLon(hover.x, hover.y).map(n => n.toFixed(4)).join(", ")}
          </div>
        </>
      )}

      {/* Click marker */}
      {pointResult && screenPos && (
        <>
          <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <circle cx={screenPos[0]} cy={screenPos[1]} r={26} fill={ciasColor(pointResult.cias)} opacity={0.22} />
            <circle cx={screenPos[0]} cy={screenPos[1]} r={11} fill={ciasColor(pointResult.cias)} opacity={0.45} />
            <circle cx={screenPos[0]} cy={screenPos[1]} r={5} fill={ciasColor(pointResult.cias)} stroke="white" strokeWidth={2.5} />
          </svg>

          {/* Popup near the click point */}
          <div onClick={e => e.stopPropagation()}
            style={{
              position: "absolute",
              left: Math.min(screenPos[0] + 22, (ref.current?.clientWidth || 1000) - 320),
              top: Math.min(screenPos[1] - 60, (ref.current?.clientHeight || 600) - 360),
              width: 300, background: "var(--bg)", border: "1px solid var(--border)",
              borderRadius: 12, padding: "16px 18px", boxShadow: "var(--shadow-lg)",
              cursor: "default", pointerEvents: "auto",
            }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--primary)" }}>TITIK CIAS</div>
                <div style={{ fontSize: 11, fontFamily: "var(--mono)", color: "var(--ink-2)", marginTop: 2 }}>
                  {pointResult.lat.toFixed(5)}°, {pointResult.lon.toFixed(5)}°
                </div>
              </div>
              <button onClick={() => onClose()}
                style={{ background: "transparent", border: 0, color: "var(--ink-3)", cursor: "pointer", fontSize: 14, padding: 0, lineHeight: 1 }}>✕</button>
            </div>

            <div style={{ textAlign: "center", padding: "10px 0 12px", borderBottom: "1px dashed var(--border)", marginBottom: 12 }}>
              <div style={{ fontSize: 38, fontWeight: 700, color: ciasColor(pointResult.cias), letterSpacing: "-0.03em", lineHeight: 1 }}>
                {pointResult.cias.toFixed(2)}
              </div>
              <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-2)", marginTop: 4 }}>
                CIAS · sampled at click
              </div>
              <div style={{ fontSize: 10.5, color: "var(--ink-3)", marginTop: 3 }}>
                IDW dari 3 wilayah terdekat
              </div>
            </div>

            <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--ink-2)", marginBottom: 6 }}>Kontribusi Layer Aktif</div>
            {pointResult.contributions.length === 0 && pointResult.customContribs.length === 0 && (
              <div style={{ padding: "8px 10px", background: "var(--surface)", borderRadius: 6, fontSize: 10.5, color: "var(--ink-2)", lineHeight: 1.5 }}>
                Aktifkan layer (yang memiliki threshold) di kiri untuk melihat kontribusi per-layer.
              </div>
            )}
            {pointResult.contributions.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 130, overflowY: "auto" }}>
                {pointResult.contributions.map(c => (
                  <div key={c.id} style={{ display: "grid", gridTemplateColumns: "16px 1fr auto", gap: 6, alignItems: "center", padding: "4px 8px", background: "var(--surface)", borderRadius: 4 }}>
                    <span style={{ fontSize: 10 }}>{c.icon}</span>
                    <span style={{ fontSize: 11 }}>{c.name}</span>
                    <span style={{ fontSize: 9.5, padding: "1px 6px", borderRadius: 999, fontWeight: 700, background: c.pass ? "var(--ok-bg)" : "var(--danger-bg)", color: c.pass ? "var(--ok-ink)" : "var(--danger-ink)" }}>{c.pass ? "OK" : "—"}</span>
                  </div>
                ))}
                {pointResult.customContribs.map(c => (
                  <div key={c.id} style={{ display: "grid", gridTemplateColumns: "16px 1fr auto", gap: 6, alignItems: "center", padding: "4px 8px", background: "var(--accent-soft)", borderRadius: 4 }}>
                    <span style={{ fontSize: 10 }}>{c.icon}</span>
                    <span style={{ fontSize: 11 }}>{c.name} <span style={{ fontSize: 8, opacity: 0.7 }}>(custom)</span></span>
                    <span style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "#7A3A10" }}>{c.score.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ marginTop: 12, padding: "8px 10px", background: "var(--surface)", borderRadius: 6, fontSize: 11 }}>
              <div style={{ fontSize: 9.5, color: "var(--ink-3)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 3 }}>Wilayah terdekat</div>
              <div style={{ fontWeight: 600 }}>{pointResult.nearestKab.name}</div>
              <div style={{ fontSize: 10.5, color: "var(--ink-2)" }}>{pointResult.nearestKab.province}</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ============ Toast / In-app notifications ============
function NotificationToasts({ items, onDismiss }) {
  if (!items || items.length === 0) return null;
  const palette = {
    success: { bg: "var(--ok-bg)",    ink: "var(--ok-ink)",    border: "#A7E0BD", icon: "✓" },
    info:    { bg: "var(--info-bg)",  ink: "var(--info-ink)",  border: "#BFDBFE", icon: "ℹ" },
    warn:    { bg: "var(--warn-bg)",  ink: "var(--warn-ink)",  border: "#FCD9A6", icon: "⚠" },
    error:   { bg: "var(--danger-bg)",ink: "var(--danger-ink)",border: "#FECACA", icon: "✕" },
  };
  return (
    <div style={{ position: "fixed", top: 16, right: 16, display: "flex", flexDirection: "column", gap: 8, zIndex: 1000, pointerEvents: "none" }}>
      {items.map(n => {
        const p = palette[n.type] || palette.info;
        return (
          <div key={n.id}
            style={{
              background: p.bg, color: p.ink, border: `1px solid ${p.border}`,
              borderRadius: 10, padding: "10px 14px", display: "flex", gap: 10, alignItems: "flex-start",
              minWidth: 280, maxWidth: 400, boxShadow: "var(--shadow-lg)",
              pointerEvents: "auto", animation: "slideUp 200ms cubic-bezier(0.16,1,0.3,1)"
            }}>
            <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1 }}>{p.icon}</span>
            <div style={{ flex: 1, fontSize: 12.5, lineHeight: 1.5 }}>
              <div style={{ fontWeight: 600, marginBottom: 2 }}>{n.title}</div>
              {n.body && <div style={{ opacity: 0.85 }}>{n.body}</div>}
            </div>
            <button onClick={() => onDismiss(n.id)}
              style={{ background: "transparent", border: 0, color: p.ink, opacity: 0.5, cursor: "pointer", fontSize: 14, padding: 0, lineHeight: 1 }}>✕</button>
          </div>
        );
      })}
    </div>
  );
}

function MapToolbar() {
  return (
    <div className="map-toolbar">
      <button className="mt-btn" title="Zoom in" onClick={() => window.__pkdMapZoom && window.__pkdMapZoom(1.3)}>＋</button>
      <button className="mt-btn" title="Zoom out" onClick={() => window.__pkdMapZoom && window.__pkdMapZoom(0.77)}>−</button>
      <div className="mt-sep" />
      <button className="mt-btn" title="Tilt up" onClick={() => window.__pkdMapTilt && window.__pkdMapTilt(5)}>↑</button>
      <button className="mt-btn" title="Tilt down" onClick={() => window.__pkdMapTilt && window.__pkdMapTilt(-5)}>↓</button>
      <div className="mt-sep" />
      <button className="mt-btn" title="Reset view" onClick={() => window.__pkdMapReset && window.__pkdMapReset()}>⌖</button>
    </div>
  );
}

function ModePill({ modes, mode, setMode }) {
  const labels = {
    "default":    { label: "Peta",       ic: "🗺" },
    "cias":       { label: "CIAS",       ic: "📊" },
    "investasi":  { label: "Kesesuaian", ic: "💼" },
    "interseksi": { label: "Interseksi", ic: "🔬" },
    "titik":      { label: "Titik CIAS", ic: "📍" },
  };
  return (
    <div className="mode-pill">
      {modes.map(m => (
        <button key={m} className={"mode-pill-tab " + (mode === m ? "on" : "")} onClick={() => setMode(m)}>
          <span>{labels[m].ic}</span>{labels[m].label}
        </button>
      ))}
    </div>
  );
}

// Floating card kept ONLY for ports & factories (kabupaten now lives in right panel)
function InfoFloating({ port, factory, onClose }) {
  if (factory) {
    return (
      <div className="info-card">
        <div className="ic-head">
          <div>
            <div className="ic-eyebrow">PABRIK · {factory.derivatif.toUpperCase()}</div>
            <h2 className="ic-title">{factory.name}</h2>
          </div>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
        <div className="metric-grid">
          <div className="metric"><div className="m-label">Kapasitas</div><div className="m-value">{factory.capacity.toLocaleString("id-ID")} <span className="m-unit">t/thn</span></div></div>
          <div className="metric"><div className="m-label">Status</div><div className={"m-value " + (factory.status === "Operasi" ? "good" : "")}>{factory.status}</div></div>
        </div>
      </div>
    );
  }
  if (port) {
    return (
      <div className="info-card">
        <div className="ic-head">
          <div>
            <div className="ic-eyebrow">PELABUHAN · {port.kelas}</div>
            <h2 className="ic-title">{port.name}</h2>
          </div>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
        <div className="metric-grid">
          <div className="metric"><div className="m-label">Kapasitas</div><div className="m-value">{port.kapasitas.toLocaleString("id-ID")} <span className="m-unit">TEU/bln</span></div></div>
          <div className="metric"><div className="m-label">Status</div><div className="m-value">{port.status}</div></div>
        </div>
      </div>
    );
  }
  return null;
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
