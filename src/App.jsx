// ─────────────────────────────────────────────────────────────────────────────
// Constructora App — con roles, permisos y gestión de usuarios (admin)
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback, createContext, useContext, useRef } from "react";

const API_BASE = "https://cosnstructa-prod.up.railway.app/api";

// ── API client ────────────────────────────────────────────────────────────────
const getToken = () => localStorage.getItem("token");
async function apiFetch(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}), ...(opts.headers||{}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
const api = {
  get:    p    => apiFetch(p),
  post:   (p,b)=> apiFetch(p,{method:"POST",  body:b}),
  patch:  (p,b)=> apiFetch(p,{method:"PATCH", body:b}),
  delete: p    => apiFetch(p,{method:"DELETE"}),
};

// ── Permisos por rol ──────────────────────────────────────────────────────────
// Qué módulos puede ver cada rol
const ROL_MODULOS = {
  ADMIN:           ["dashboard","programa","tareas","reportes","documentos","planos","rfis","reuniones","directorio","usuarios","presupuesto","fotos"],
  SUPERINTENDENTE: ["dashboard","programa","tareas","reportes","documentos","planos","rfis","reuniones","directorio","presupuesto","fotos"],
  RESIDENTE:       ["dashboard","programa","tareas","reportes","documentos","planos","rfis","reuniones","fotos"],
  CONTRATISTA:     ["dashboard","tareas","reportes","rfis"],
  CLIENTE:         ["dashboard","avance","documentos","reuniones"],
};
// "avance" es una vista read-only del dashboard para CLIENTE
const canAccess = (rol, modulo) => (ROL_MODULOS[rol] || []).includes(modulo);

// Qué operaciones puede realizar cada rol (además de leer)
const PERMISOS = {
  ADMIN:           { crearProyecto:true, editarProyecto:true, crearUsuario:true, editarUsuario:true, eliminarUsuario:true, crearTarea:true, editarTarea:true, responderRFI:true, crearReporte:true, crearDocumento:true, crearPlano:true, crearRFI:true, crearReunion:true, editarPresupuesto:true, subirFoto:true },
  SUPERINTENDENTE: { crearProyecto:true, editarProyecto:true, crearUsuario:false, editarUsuario:false, eliminarUsuario:false, crearTarea:true, editarTarea:true, responderRFI:true, crearReporte:true, crearDocumento:true, crearPlano:true, crearRFI:true, crearReunion:true, editarPresupuesto:true, subirFoto:true },
  RESIDENTE:       { crearProyecto:false, editarProyecto:false, crearUsuario:false, editarUsuario:false, eliminarUsuario:false, crearTarea:true, editarTarea:true, responderRFI:true, crearReporte:true, crearDocumento:true, crearPlano:true, crearRFI:true, crearReunion:true, editarPresupuesto:false, subirFoto:true },
  CONTRATISTA:     { crearProyecto:false, editarProyecto:false, crearUsuario:false, editarUsuario:false, eliminarUsuario:false, crearTarea:false, editarTarea:false, responderRFI:false, crearReporte:true, crearDocumento:false, crearPlano:false, crearRFI:true, crearReunion:false },
  CLIENTE:         { crearProyecto:false, editarProyecto:false, crearUsuario:false, editarUsuario:false, eliminarUsuario:false, crearTarea:false, editarTarea:false, responderRFI:false, crearReporte:false, crearDocumento:false, crearPlano:false, crearRFI:false, crearReunion:false },
};
const puede = (rol, accion) => !!(PERMISOS[rol]||{})[accion];

// ── Auth Context ──────────────────────────────────────────────────────────────
const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (getToken()) {
      api.get("/auth/me").then(u => setUsuario(u)).catch(() => localStorage.removeItem("token")).finally(() => setLoading(false));
    } else { setLoading(false); }
  }, []);
  const login = async (correo, password) => {
    const { token, usuario: u } = await api.post("/auth/login", { correo, password });
    localStorage.setItem("token", token);
    setUsuario(u);
    return u;
  };
  const logout = () => { localStorage.removeItem("token"); setUsuario(null); };
  return <AuthCtx.Provider value={{ usuario, login, logout, loading }}>{children}</AuthCtx.Provider>;
}

// ── Generic data hook ─────────────────────────────────────────────────────────
function useApi(fetchFn, deps=[]) {
  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState(null);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await fetchFn()); } catch(e) { setError(e.message); } finally { setLoading(false); }
  }, deps); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = d => d ? new Date(d).toLocaleDateString("es-MX",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const TIPO_LABEL = { INFORME_BASICO:"Informe Básico", AVANCE_OBRA:"Avance de Obra", PROBLEMA:"Problema", RETRASO:"Retraso", FUERZA_TRABAJO:"Fuerza de Trabajo" };
const ESTADO_LABEL = { PENDIENTE:"Pendiente", EN_PROGRESO:"En progreso", COMPLETADA:"Completada", CANCELADA:"Cancelada", EN_CURSO:"En curso", TERMINADO:"Terminado", PAUSADO:"Pausado", CANCELADO:"Cancelado", ABIERTO:"Abierto", EN_REVISION:"En revisión", RESPONDIDO:"Respondido", CERRADO:"Cerrado", PROGRAMADA:"Programada", REALIZADA:"Realizada" };
const ESTADO_COLOR = { PENDIENTE:"#f59e0b", EN_PROGRESO:"#3b82f6", COMPLETADA:"#10b981", CANCELADA:"#94a3b8", EN_CURSO:"#3b82f6", TERMINADO:"#10b981", PAUSADO:"#f59e0b", CANCELADO:"#ef4444", ABIERTO:"#ef4444", EN_REVISION:"#f59e0b", RESPONDIDO:"#10b981", CERRADO:"#94a3b8", PROGRAMADA:"#3b82f6", REALIZADA:"#10b981" };
const TIPO_DOC_COLOR = { PDF:"#ef4444", DOCX:"#3b82f6", XLSX:"#10b981", DWG:"#f59e0b" };
const ROL_COLOR = { ADMIN:"#8b5cf6", SUPERINTENDENTE:"#f97316", RESIDENTE:"#3b82f6", CONTRATISTA:"#10b981", CLIENTE:"#64748b" };

// ── Micro UI ──────────────────────────────────────────────────────────────────
const Badge = ({ text, color="#64748b" }) => (
  <span style={{ background:color+"22", color, border:`1px solid ${color}44`, borderRadius:6, padding:"2px 8px", fontSize:11, fontWeight:600, whiteSpace:"nowrap" }}>{text}</span>
);
const Avance = ({ valor, height=6 }) => (
  <div style={{ background:"#e5e7eb", borderRadius:99, height, overflow:"hidden", minWidth:80 }}>
    <div style={{ width:`${valor??0}%`, height:"100%", background:(valor??0)>=90?"#10b981":(valor??0)>=50?"#3b82f6":"#f59e0b", borderRadius:99, transition:"width .4s" }} />
  </div>
);
const Spinner = ({ size=20 }) => <div style={{ width:size, height:size, border:"2px solid #e2e8f0", borderTopColor:"#f97316", borderRadius:"50%", animation:"spin 0.7s linear infinite", flexShrink:0 }} />;
const Empty = ({ mensaje }) => (
  <div style={{ textAlign:"center", padding:"40px 20px", color:"#94a3b8" }}>
    <div style={{ fontSize:36, marginBottom:10 }}>📭</div>
    <div style={{ fontSize:14 }}>{mensaje}</div>
  </div>
);
const ErrBox = ({ msg, onRetry }) => (
  <div style={{ background:"#fef2f2", border:"1px solid #fecaca", borderRadius:10, padding:"14px 18px", color:"#ef4444", display:"flex", alignItems:"center", gap:12 }}>
    ⚠️ {msg}
    {onRetry && <button onClick={onRetry} style={{ marginLeft:"auto", fontSize:12, padding:"4px 10px", border:"1px solid #fca5a5", borderRadius:6, background:"#fff", color:"#ef4444", cursor:"pointer" }}>Reintentar</button>}
  </div>
);
const LoadingBox = () => (
  <div style={{ display:"flex", alignItems:"center", justifyContent:"center", padding:60, gap:12, color:"#94a3b8" }}><Spinner size={24}/> Cargando...</div>
);

// ── Tooltip de acceso restringido ─────────────────────────────────────────────
const AccessDenied = ({ rol }) => (
  <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:80, gap:16 }}>
    <div style={{ fontSize:52 }}>🔒</div>
    <div style={{ fontSize:18, fontWeight:700, color:"#334155" }}>Acceso restringido</div>
    <div style={{ fontSize:13, color:"#94a3b8", maxWidth:320, textAlign:"center" }}>
      Tu rol <Badge text={rol} color={ROL_COLOR[rol]}/> no tiene acceso a este módulo.
      Contacta a un Administrador para solicitar permisos.
    </div>
  </div>
);

// ── Login ─────────────────────────────────────────────────────────────────────
function LoginScreen() {
  const { login } = useAuth();
  const [form, setForm]     = useState({ correo:"admin@constructora.mx", password:"Admin123!" });
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState("");

  const handleLogin = async e => {
    e.preventDefault(); setLoading(true); setError("");
    try { await login(form.correo, form.password); }
    catch(e) { setError(e.message); }
    finally  { setLoading(false); }
  };

  return (
    <div style={{ minHeight:"100vh", background:"#0f172a", display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ background:"#fff", borderRadius:16, padding:40, width:400, boxShadow:"0 20px 60px #0008" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:32 }}>
          <div style={{ width:40, height:40, background:"#f97316", borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:22, fontWeight:900 }}>C</div>
          <div><div style={{ fontSize:20, fontWeight:800 }}>Constructa</div><div style={{ fontSize:11, color:"#94a3b8" }}>Gestión de Proyectos</div></div>
        </div>
        <form onSubmit={handleLogin} style={{ display:"flex", flexDirection:"column", gap:14 }}>
          <div>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>Correo electrónico</label>
            <input type="email" value={form.correo} onChange={e=>setForm(p=>({...p,correo:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"9px 12px", fontSize:14, boxSizing:"border-box" }}/>
          </div>
          <div>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>Contraseña</label>
            <input type="password" value={form.password} onChange={e=>setForm(p=>({...p,password:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"9px 12px", fontSize:14, boxSizing:"border-box" }}/>
          </div>
          {error && <div style={{ color:"#ef4444", fontSize:13, background:"#fef2f2", border:"1px solid #fecaca", borderRadius:8, padding:"8px 12px" }}>{error}</div>}
          <button type="submit" disabled={loading} style={{ background:"#f97316", color:"#fff", border:"none", borderRadius:10, padding:"11px 0", fontSize:15, fontWeight:700, cursor:loading?"not-allowed":"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8, opacity:loading?.7:1 }}>
            {loading ? <><Spinner size={16}/> Ingresando...</> : "Iniciar sesión"}
          </button>
        </form>

      </div>
    </div>
  );
}

// ── App Shell ─────────────────────────────────────────────────────────────────
function AppShell() {
  const { usuario, logout } = useAuth();
  const rol = usuario?.rol || "CLIENTE";
  const [proyectoActivo, setProyectoActivo] = useState(null);
  const [modulo, setModulo] = useState("dashboard");
  const [showModal, setShowModal] = useState(false);
  const [showModalProyecto, setShowModalProyecto] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const { data: proyectos, loading: loadProys } = useApi(() => api.get("/proyectos"), [refreshKey]);
  useEffect(() => { if (proyectos?.length && !proyectoActivo) setProyectoActivo(proyectos[0].id); }, [proyectos]);

  // Navegación filtrada según rol
  const ALL_NAV = [
    { id:"dashboard",  icon:"⊞", label:"Dashboard",       section:"proyecto" },
    { id:"programa",   icon:"📅", label:"Programa de Obra", section:"proyecto" },
    { id:"tareas",     icon:"✓",  label:"Tareas",           section:"proyecto" },
    { id:"reportes",   icon:"📋", label:"Reportes",         section:"proyecto" },
    { id:"documentos", icon:"📁", label:"Documentos",       section:"proyecto" },
    { id:"planos",     icon:"📐", label:"Planos",           section:"proyecto" },
    { id:"rfis",       icon:"❓", label:"RFIs",             section:"proyecto" },
    { id:"reuniones",  icon:"👥", label:"Reuniones",        section:"proyecto" },
    { id:"directorio", icon:"📇", label:"Directorio",       section:"admin" },
    { id:"usuarios",   icon:"🛡", label:"Usuarios",         section:"admin" },
    { id:"presupuesto",icon:"💰", label:"Presupuesto",       section:"admin" },
    { id:"fotos",      icon:"📷", label:"Fotos de Obra",     section:"proyecto" },
  ];

  const navVisible = ALL_NAV.filter(n => canAccess(rol, n.id));
  const navProyecto = navVisible.filter(n => n.section === "proyecto");
  const navAdmin    = navVisible.filter(n => n.section === "admin");

  const proj = proyectos?.find(p => p.id === proyectoActivo);

  // módulos donde el botón "Nuevo" tiene sentido según permisos
  const NUEVO_PERM = { programa:"crearTarea", tareas:"crearTarea", reportes:"crearReporte", rfis:"crearRFI", reuniones:"crearReunion" };
  const showNuevoBtn = NUEVO_PERM[modulo] && puede(rol, NUEVO_PERM[modulo]);

  return (
    <div style={{ display:"flex", height:"100vh", width:"100vw", fontFamily:"'Segoe UI',system-ui,sans-serif", background:"#f8fafc", color:"#1e293b", overflow:"hidden", position:"fixed", top:0, left:0 }}>
      <style>{`*{box-sizing:border-box} body,html,#root{width:100%;height:100%;margin:0;padding:0;overflow:hidden} @keyframes spin{to{transform:rotate(360deg)}} @keyframes fadein{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}`}</style>

      {/* ── Sidebar ── */}
      <aside style={{ width:224, background:"#0f172a", display:"flex", flexDirection:"column", flexShrink:0 }}>
        {/* Logo */}
        <div style={{ padding:"18px 16px 12px", borderBottom:"1px solid #1e293b" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <div style={{ width:32, height:32, background:"#f97316", borderRadius:8, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, fontWeight:900, color:"#fff" }}>C</div>
            <div><div style={{ color:"#f1f5f9", fontSize:15, fontWeight:700 }}>Constructa</div><div style={{ color:"#64748b", fontSize:10 }}>Pro Edition</div></div>
          </div>
        </div>

        {/* Rol badge */}
        <div style={{ padding:"8px 14px", borderBottom:"1px solid #1e293b", display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:"50%", background:ROL_COLOR[rol]||"#94a3b8" }}/>
          <span style={{ fontSize:11, color:ROL_COLOR[rol]||"#94a3b8", fontWeight:700, textTransform:"uppercase", letterSpacing:.5 }}>{rol}</span>
        </div>

        {/* Selector proyecto */}
        <div style={{ padding:"10px 12px", borderBottom:"1px solid #1e293b" }}>
          <div style={{ color:"#64748b", fontSize:10, textTransform:"uppercase", letterSpacing:1, marginBottom:4 }}>Proyecto</div>
          {loadProys ? <Spinner size={16}/> : (
            <div style={{ display:"flex", gap:6, alignItems:"center" }}>
              <select value={proyectoActivo||""} onChange={e=>{setProyectoActivo(e.target.value);setModulo("dashboard");}}
                style={{ flex:1, background:"#1e293b", color:"#f1f5f9", border:"1px solid #334155", borderRadius:6, padding:"5px 8px", fontSize:12, cursor:"pointer", minWidth:0 }}>
                {proyectos?.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              {puede(rol,"crearProyecto") && (
                <button onClick={()=>setShowModalProyecto(true)} title="Nuevo proyecto"
                  style={{ width:26, height:26, background:"#f97316", border:"none", borderRadius:6, color:"#fff", fontSize:18, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, lineHeight:1, fontWeight:700 }}>
                  +
                </button>
              )}
            </div>
          )}
        </div>

        {/* Nav */}
        <nav style={{ flex:1, padding:"8px", overflowY:"auto" }}>
          {navProyecto.length > 0 && (
            <>
              <div style={{ color:"#475569", fontSize:10, textTransform:"uppercase", letterSpacing:1, padding:"8px 10px 4px", fontWeight:700 }}>Proyecto</div>
              {navProyecto.map(n=>(
                <NavBtn key={n.id} n={n} active={modulo===n.id} onClick={()=>setModulo(n.id)}/>
              ))}
            </>
          )}
          {navAdmin.length > 0 && (
            <>
              <div style={{ color:"#475569", fontSize:10, textTransform:"uppercase", letterSpacing:1, padding:"12px 10px 4px", fontWeight:700 }}>Administración</div>
              {navAdmin.map(n=>(
                <NavBtn key={n.id} n={n} active={modulo===n.id} onClick={()=>setModulo(n.id)}/>
              ))}
            </>
          )}
          {/* Módulos bloqueados (visibles pero con candado) */}
          {ALL_NAV.filter(n=>!canAccess(rol,n.id)).length > 0 && (
            <>
              <div style={{ color:"#334155", fontSize:10, textTransform:"uppercase", letterSpacing:1, padding:"12px 10px 4px", fontWeight:700 }}>Sin acceso</div>
              {ALL_NAV.filter(n=>!canAccess(rol,n.id)).map(n=>(
                <div key={n.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 10px", borderRadius:8, color:"#334155", fontSize:13, marginBottom:2, opacity:.5, cursor:"not-allowed" }}>
                  <span style={{ fontSize:14 }}>{n.icon}</span>{n.label}<span style={{ marginLeft:"auto", fontSize:12 }}>🔒</span>
                </div>
              ))}
            </>
          )}
        </nav>

        {/* User footer */}
        <div style={{ padding:"12px 14px", borderTop:"1px solid #1e293b", display:"flex", alignItems:"center", gap:10 }}>
          <div style={{ width:32, height:32, background:ROL_COLOR[rol]||"#f97316", borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:12, fontWeight:700 }}>
            {usuario?.nombre?.[0]}{usuario?.apellido?.[0]}
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ color:"#f1f5f9", fontSize:12, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{usuario?.nombre} {usuario?.apellido}</div>
            <div style={{ color:"#64748b", fontSize:10 }}>{usuario?.correo}</div>
          </div>
          <button onClick={logout} title="Cerrar sesión" style={{ background:"none", border:"none", color:"#64748b", cursor:"pointer", fontSize:16, padding:4 }}>⏏</button>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
        {/* Header */}
        <header style={{ background:"#fff", borderBottom:"1px solid #e2e8f0", padding:"0 24px", height:56, display:"flex", alignItems:"center", justifyContent:"space-between", flexShrink:0 }}>
          <div>
            <div style={{ fontSize:16, fontWeight:700 }}>{ALL_NAV.find(n=>n.id===modulo)?.label}</div>
            <div style={{ fontSize:11, color:"#64748b" }}>{["usuarios","directorio"].includes(modulo) ? "Administración" : proj?.nombre ?? "—"}</div>
          </div>
          {showNuevoBtn && (
            <button onClick={()=>setShowModal(true)} style={{ background:"#f97316", color:"#fff", border:"none", borderRadius:8, padding:"7px 16px", fontSize:13, fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", gap:6 }}>
              <span style={{ fontSize:16 }}>+</span> Nuevo
            </button>
          )}
          {modulo === "usuarios" && puede(rol,"crearUsuario") && (
            <button onClick={()=>setShowModal(true)} style={{ background:"#8b5cf6", color:"#fff", border:"none", borderRadius:8, padding:"7px 16px", fontSize:13, fontWeight:600, cursor:"pointer", display:"flex", alignItems:"center", gap:6 }}>
              <span style={{ fontSize:16 }}>+</span> Nuevo usuario
            </button>
          )}
        </header>

        {/* Content */}
        <div style={{ flex:1, overflow:"auto", padding:24, animation:"fadein .2s ease" }} key={modulo+proyectoActivo}>
          {/* Guard: si el usuario no puede acceder, muestra pantalla de acceso denegado */}
          {!canAccess(rol, modulo)
            ? <AccessDenied rol={rol}/>
            : proyectoActivo
              ? <>
                  {modulo==="dashboard"  && <Dashboard  proyectoId={proyectoActivo} onNavegar={m=>canAccess(rol,m)&&setModulo(m)} rol={rol}/>}
                  {modulo==="programa"   && <Programa   proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)}/>}
                  {modulo==="tareas"     && <Tareas     proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)} rol={rol}/>}
                  {modulo==="reportes"   && <Reportes   proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)}/>}
                  {modulo==="documentos" && <Documentos proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)}/>}
                  {modulo==="planos"     && <Planos     proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)}/>}
                  {modulo==="rfis"       && <RFIs       proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)} rol={rol}/>}
                  {modulo==="reuniones"  && <Reuniones  proyectoId={proyectoActivo} showModal={showModal} onCloseModal={()=>setShowModal(false)}/>}
                  {modulo==="directorio" && <Directorio/>}
                  {modulo==="usuarios"   && <GestionUsuarios showModal={showModal} onCloseModal={()=>setShowModal(false)} rol={rol}/>}
                  {modulo==="presupuesto" && <Presupuesto proyectoId={proyectoActivo} rol={rol}/>}
                  {modulo==="fotos"       && <FotosObra   proyectoId={proyectoActivo} rol={rol}/>}
                </>
              : <LoadingBox/>
          }
        </div>
      </main>

      {/* Modal nuevo proyecto */}
      {showModalProyecto && (
        <FormModal titulo="Nuevo Proyecto" campos={CAMPOS_PROYECTO} onClose={()=>setShowModalProyecto(false)}
          onSave={async d => {
            await api.post("/proyectos", d);
            setRefreshKey(k=>k+1);
            setShowModalProyecto(false);
          }}
        />
      )}
    </div>
  );
}

const NavBtn = ({ n, active, onClick }) => (
  <button onClick={onClick} style={{ width:"100%", display:"flex", alignItems:"center", gap:10, padding:"9px 10px", borderRadius:8, background:active?"#1e40af":"transparent", color:active?"#fff":"#94a3b8", border:"none", cursor:"pointer", fontSize:13, textAlign:"left", marginBottom:2, transition:"all .15s" }}>
    <span style={{ fontSize:14 }}>{n.icon}</span>{n.label}
  </button>
);

// ════════════════════════════════════════════════════════════════════
// MÓDULO: Gestión de Usuarios (solo ADMIN)
// ════════════════════════════════════════════════════════════════════
function GestionUsuarios({ showModal, onCloseModal, rol }) {
  const { data: usuarios, loading, error, reload } = useApi(() => api.get("/usuarios"), []);
  const [filtroRol, setFiltroRol]   = useState("TODOS");
  const [busqueda, setBusqueda]     = useState("");
  const [editando, setEditando]     = useState(null);   // usuario a editar
  const [confirmDel, setConfirmDel] = useState(null);   // usuario a desactivar
  const [saving, setSaving]         = useState(false);
  const [errMsg, setErrMsg]         = useState("");

  const visible = (usuarios ?? []).filter(u => {
    const matchRol = filtroRol === "TODOS" || u.rol === filtroRol;
    const matchQ   = `${u.nombre} ${u.apellido} ${u.correo} ${u.empresa}`.toLowerCase().includes(busqueda.toLowerCase());
    return matchRol && matchQ;
  });

  const handleSaveNew = async d => {
    setSaving(true); setErrMsg("");
    try {
      await api.post("/auth/register", d);
      reload(); onCloseModal();
    } catch(e) { setErrMsg(e.message); } finally { setSaving(false); }
  };

  const handleEdit = async d => {
    setSaving(true); setErrMsg("");
    try {
      await api.patch(`/usuarios/${editando.id}`, d);
      reload(); setEditando(null);
    } catch(e) { setErrMsg(e.message); } finally { setSaving(false); }
  };

  const handleDesactivar = async id => {
    await api.delete(`/usuarios/${id}`);
    reload(); setConfirmDel(null);
  };

  const handleActivar = async id => {
    await api.patch(`/usuarios/${id}`, { activo: true });
    reload();
  };

  const ROLES = ["ADMIN","SUPERINTENDENTE","RESIDENTE","CONTRATISTA","CLIENTE"];
  const stats = {
    total:  (usuarios??[]).length,
    activos:(usuarios??[]).filter(u=>u.activo).length,
    admins: (usuarios??[]).filter(u=>u.rol==="ADMIN").length,
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <>
      {/* Stats strip */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:20 }}>
        {[
          { label:"Total usuarios", val:stats.total,  color:"#3b82f6" },
          { label:"Activos",        val:stats.activos, color:"#10b981" },
          { label:"Administradores",val:stats.admins,  color:"#8b5cf6" },
        ].map(k=>(
          <div key={k.label} style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:"14px 18px" }}>
            <div style={{ color:"#64748b", fontSize:12, marginBottom:4 }}>{k.label}</div>
            <div style={{ fontSize:26, fontWeight:800, color:k.color }}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:10, marginBottom:16, flexWrap:"wrap", alignItems:"center" }}>
        <input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar por nombre, correo o empresa..."
          style={{ flex:1, minWidth:200, padding:"8px 14px", border:"1px solid #e2e8f0", borderRadius:8, fontSize:13, background:"#fff" }}/>
        <div style={{ display:"flex", gap:6 }}>
          {["TODOS",...ROLES].map(r=>(
            <button key={r} onClick={()=>setFiltroRol(r)}
              style={{ padding:"6px 12px", borderRadius:99, border:`1px solid ${filtroRol===r?(ROL_COLOR[r]||"#f97316"):"#e2e8f0"}`, background:filtroRol===r?(ROL_COLOR[r]||"#f97316")+"22":"#fff", color:filtroRol===r?(ROL_COLOR[r]||"#f97316"):"#64748b", fontSize:11, fontWeight:filtroRol===r?700:400, cursor:"pointer" }}>
              {r==="TODOS"?"Todos":r}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", overflow:"hidden" }}>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
          <thead>
            <tr style={{ background:"#f8fafc", borderBottom:"1px solid #e2e8f0" }}>
              {["Usuario","Rol","Empresa","Correo","Estado","Acciones"].map(h=>(
                <th key={h} style={{ padding:"10px 14px", textAlign:"left", color:"#64748b", fontWeight:700, fontSize:11, textTransform:"uppercase", letterSpacing:.5 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((u,i)=>(
              <tr key={u.id} style={{ borderBottom:"1px solid #f1f5f9", background:i%2===0?"#fff":"#fafafa" }}>
                <td style={{ padding:"12px 14px" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                    <div style={{ width:34, height:34, borderRadius:"50%", background:(ROL_COLOR[u.rol]||"#64748b")+"22", border:`1px solid ${ROL_COLOR[u.rol]||"#64748b"}44`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:700, color:ROL_COLOR[u.rol]||"#64748b", flexShrink:0 }}>
                      {u.nombre?.[0]}{u.apellido?.[0]}
                    </div>
                    <div>
                      <div style={{ fontWeight:600 }}>{u.nombre} {u.apellido}</div>
                      <div style={{ color:"#94a3b8", fontSize:11 }}>Creado {fmt(u.createdAt)}</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding:"12px 14px" }}><Badge text={u.rol} color={ROL_COLOR[u.rol]||"#64748b"}/></td>
                <td style={{ padding:"12px 14px", color:"#64748b" }}>{u.empresa||"—"}</td>
                <td style={{ padding:"12px 14px", color:"#3b82f6" }}>{u.correo}</td>
                <td style={{ padding:"12px 14px" }}>
                  <Badge text={u.activo?"Activo":"Inactivo"} color={u.activo?"#10b981":"#94a3b8"}/>
                </td>
                <td style={{ padding:"12px 14px" }}>
                  <div style={{ display:"flex", gap:6 }}>
                    {puede(rol,"editarUsuario") && (
                      <button onClick={()=>setEditando(u)} style={{ padding:"4px 10px", border:"1px solid #3b82f6", borderRadius:6, background:"#eff6ff", color:"#3b82f6", fontSize:11, cursor:"pointer", fontWeight:600 }}>✏️ Editar</button>
                    )}
                    {puede(rol,"eliminarUsuario") && u.activo && (
                      <button onClick={()=>setConfirmDel(u)} style={{ padding:"4px 10px", border:"1px solid #fca5a5", borderRadius:6, background:"#fef2f2", color:"#ef4444", fontSize:11, cursor:"pointer", fontWeight:600 }}>🚫 Desactivar</button>
                    )}
                    {puede(rol,"eliminarUsuario") && !u.activo && (
                      <button onClick={()=>handleActivar(u.id)} style={{ padding:"4px 10px", border:"1px solid #bbf7d0", borderRadius:6, background:"#f0fdf4", color:"#10b981", fontSize:11, cursor:"pointer", fontWeight:600 }}>✅ Activar</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <Empty mensaje="No se encontraron usuarios con ese filtro."/>}
      </div>

      {/* Modal nuevo usuario */}
      {showModal && (
        <FormModal titulo="Nuevo Usuario" campos={CAMPOS_USUARIO} onSave={handleSaveNew} onClose={onCloseModal} extraError={errMsg}/>
      )}

      {/* Modal editar usuario */}
      {editando && (
        <EditUsuarioModal usuario={editando} onSave={handleEdit} onClose={()=>{setEditando(null);setErrMsg("");}} extraError={errMsg}/>
      )}

      {/* Confirm desactivar */}
      {confirmDel && (
        <div style={{ position:"fixed", inset:0, background:"#0008", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
          <div style={{ background:"#fff", borderRadius:14, padding:28, width:360, boxShadow:"0 20px 60px #0004" }}>
            <div style={{ fontSize:16, fontWeight:700, marginBottom:10 }}>¿Desactivar usuario?</div>
            <div style={{ fontSize:13, color:"#64748b", marginBottom:20 }}>
              <b>{confirmDel.nombre} {confirmDel.apellido}</b> perderá acceso al sistema. Podrás reactivarlo después.
            </div>
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={()=>handleDesactivar(confirmDel.id)} style={{ flex:1, padding:"9px 0", background:"#ef4444", color:"#fff", border:"none", borderRadius:10, fontSize:14, fontWeight:700, cursor:"pointer" }}>Desactivar</button>
              <button onClick={()=>setConfirmDel(null)} style={{ flex:1, padding:"9px 0", background:"#fff", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:10, fontSize:14, cursor:"pointer" }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Modal de edición de usuario (precarga los datos)
function EditUsuarioModal({ usuario, onSave, onClose, extraError }) {
  const ROLES = ["ADMIN","SUPERINTENDENTE","RESIDENTE","CONTRATISTA","CLIENTE"];
  const [form, setForm] = useState({ nombre:usuario.nombre, apellido:usuario.apellido, empresa:usuario.empresa||"", telefono:usuario.telefono||"", rol:usuario.rol, activo:usuario.activo });
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState("");

  const handleSave = async () => {
    setSaving(true); setErr("");
    try { await onSave(form); } catch(e) { setErr(e.message); setSaving(false); }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"#0008", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
      <div style={{ background:"#fff", borderRadius:16, padding:28, width:460, maxHeight:"90vh", overflow:"auto", boxShadow:"0 20px 60px #0004" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <div>
            <div style={{ fontSize:16, fontWeight:700 }}>Editar usuario</div>
            <div style={{ fontSize:12, color:"#94a3b8" }}>{usuario.correo}</div>
          </div>
          <button onClick={onClose} style={{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#94a3b8" }}>×</button>
        </div>

        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          {[["nombre","Nombre","text"],["apellido","Apellido","text"],["empresa","Empresa","text"],["telefono","Teléfono","text"]].map(([k,l,t])=>(
            <div key={k}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>{l}</label>
              <input type={t} value={form[k]} onChange={e=>setForm(p=>({...p,[k]:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, boxSizing:"border-box" }}/>
            </div>
          ))}

          <div>
            <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>Rol <span style={{ color:"#ef4444" }}>*</span></label>
            <select value={form.rol} onChange={e=>setForm(p=>({...p,rol:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, background:"#fff" }}>
              {ROLES.map(r=><option key={r} value={r}>{r}</option>)}
            </select>
            <div style={{ marginTop:8, display:"flex", gap:6, flexWrap:"wrap" }}>
              {ROLES.map(r=>(
                <div key={r} style={{ fontSize:11, padding:"3px 10px", borderRadius:6, background:(ROL_COLOR[r]||"#64748b")+"15", color:ROL_COLOR[r]||"#64748b", border:`1px solid ${ROL_COLOR[r]||"#64748b"}33` }}>
                  {r}: {(ROL_MODULOS[r]||[]).length} módulos
                </div>
              ))}
            </div>
          </div>

          <div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", background:"#f8fafc", borderRadius:8 }}>
            <input type="checkbox" id="activo" checked={form.activo} onChange={e=>setForm(p=>({...p,activo:e.target.checked}))} style={{ width:16, height:16, cursor:"pointer" }}/>
            <label htmlFor="activo" style={{ fontSize:13, fontWeight:600, cursor:"pointer" }}>Usuario activo</label>
            <span style={{ fontSize:11, color:"#94a3b8" }}>(Desmarcar bloquea el acceso)</span>
          </div>
          {(err||extraError) && <div style={{ color:"#ef4444", fontSize:12, background:"#fef2f2", border:"1px solid #fecaca", borderRadius:8, padding:"8px 12px" }}>{err||extraError}</div>}
        </div>
        <div style={{ display:"flex", gap:10, marginTop:22 }}>
          <button onClick={handleSave} disabled={saving} style={{ flex:1, padding:"9px 0", background:"#3b82f6", color:"#fff", border:"none", borderRadius:10, fontSize:14, fontWeight:700, cursor:saving?"not-allowed":"pointer", opacity:saving?.7:1, display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            {saving?<><Spinner size={14}/> Guardando...</>:"Guardar cambios"}
          </button>
          <button onClick={onClose} style={{ flex:1, padding:"9px 0", background:"#fff", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:10, fontSize:14, cursor:"pointer" }}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════
// MÓDULOS DE PROYECTO
// ════════════════════════════════════════════════════════════════════

function Dashboard({ proyectoId, onNavegar, rol }) {
  const { data, loading, error, reload } = useApi(()=>api.get(`/proyectos/${proyectoId}/dashboard`),[proyectoId]);
  const { data: actividades } = useApi(()=>api.get(`/actividades?proyectoId=${proyectoId}`),[proyectoId]);
  const { data: reportes }    = useApi(()=>api.get(`/reportes?proyectoId=${proyectoId}`),[proyectoId]);
  const { data: tareas }      = useApi(()=>api.get(`/tareas?proyectoId=${proyectoId}`),[proyectoId]);

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  const avance    = data?.avance ?? 0;
  const restante  = 100 - avance;
  const completadas = (data?.tareas?.completada ?? 0);
  const pendientes  = (data?.tareas?.pendiente ?? 0) + (data?.tareas?.en_progreso ?? 0);
  const rfisAbiertos = data?.rfisAbiertos ?? 0;
  const totalActs    = data?.totalActividades ?? 0;

  // Mini donut SVG helper
  const Donut = ({ pct, color, size=64 }) => {
    const r = 24, cx = 32, cy = 32;
    const circ = 2 * Math.PI * r;
    const dash = (pct / 100) * circ;
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" style={{flexShrink:0}}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e5e7eb" strokeWidth="7"/>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth="7"
          strokeDasharray={`${dash} ${circ}`} strokeDashoffset={circ/4}
          strokeLinecap="round" style={{transition:"stroke-dasharray .6s ease"}}/>
        <text x={cx} y={cy+1} textAnchor="middle" dominantBaseline="middle"
          fontSize="12" fontWeight="700" fill={color}>{pct}%</text>
      </svg>
    );
  };

  // KPI clickable card
  const KpiCard = ({ label, val, sub, color, modulo, icon }) => {
    const clickable = modulo && canAccess(rol, modulo);
    return (
      <div onClick={()=>clickable && onNavegar(modulo)}
        style={{ background:"#fff", borderRadius:12, border:`1px solid ${clickable?"#e2e8f0":"#e2e8f0"}`, padding:"16px 20px",
          cursor:clickable?"pointer":"default", transition:"all .15s",
          outline: clickable ? undefined : "none" }}
        onMouseEnter={e=>{ if(clickable){ e.currentTarget.style.border=`1px solid ${color}`; e.currentTarget.style.boxShadow=`0 4px 12px ${color}22`; }}}
        onMouseLeave={e=>{ if(clickable){ e.currentTarget.style.border="1px solid #e2e8f0"; e.currentTarget.style.boxShadow="none"; }}}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6 }}>
          <div style={{ color:"#64748b", fontSize:12 }}>{label}</div>
          {clickable && <span style={{ fontSize:10, color:color, background:color+"15", border:`1px solid ${color}33`, borderRadius:99, padding:"1px 7px" }}>Ver →</span>}
        </div>
        <div style={{ fontSize:28, fontWeight:800, color }}>{val}</div>
        {sub && <div style={{ color:"#94a3b8", fontSize:11, marginTop:4 }}>{sub}</div>}
      </div>
    );
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      {/* KPIs row — first card is special with donut chart */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14 }}>
        {/* Avance General — con gráfica donut */}
        <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:"16px 20px", gridColumn:"span 1" }}>
          <div style={{ color:"#64748b", fontSize:12, marginBottom:10 }}>Avance General</div>
          <div style={{ display:"flex", alignItems:"center", gap:14 }}>
            <Donut pct={avance} color="#3b82f6"/>
            <div style={{ flex:1 }}>
              <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:4 }}>
                <div style={{ width:8, height:8, borderRadius:2, background:"#3b82f6" }}/>
                <span style={{ fontSize:11, color:"#64748b" }}>Completado</span>
                <span style={{ fontSize:11, fontWeight:700, marginLeft:"auto" }}>{avance}%</span>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                <div style={{ width:8, height:8, borderRadius:2, background:"#e5e7eb" }}/>
                <span style={{ fontSize:11, color:"#64748b" }}>Restante</span>
                <span style={{ fontSize:11, fontWeight:700, marginLeft:"auto" }}>{restante}%</span>
              </div>
            </div>
          </div>
        </div>

        <KpiCard label="Actividades" val={totalActs}
          sub={`Prom. ${data?.avanceActividades??0}% avance`}
          color="#10b981" modulo="programa"/>
        <KpiCard label="Tareas Pendientes" val={pendientes}
          sub={completadas > 0 ? `${completadas} completadas` : "Sin completar aún"}
          color="#f97316" modulo="tareas"/>
        <KpiCard label="RFIs Abiertos" val={rfisAbiertos}
          sub="Sin respuesta"
          color="#ef4444" modulo="rfis"/>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:16 }}>
        <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
          <div style={{ fontWeight:700, fontSize:14, marginBottom:14 }}>Actividades recientes</div>
          {(actividades??[]).slice(0,5).map(a=>(
            <div key={a.id} style={{ display:"flex", alignItems:"center", gap:12, marginBottom:10 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:500 }}>{a.nombre}</div>
                <div style={{ color:"#94a3b8", fontSize:11 }}>{a.responsable?.nombre} {a.responsable?.apellido} · Fin: {fmt(a.fin)}</div>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:8, width:130 }}>
                <Avance valor={a.avance}/><span style={{ fontSize:11, fontWeight:600, minWidth:30 }}>{a.avance}%</span>
              </div>
            </div>
          ))}
          {!actividades?.length && <Empty mensaje="Sin actividades"/>}
        </div>
        <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
          <div style={{ fontWeight:700, fontSize:14, marginBottom:14 }}>Tareas urgentes</div>
          {(tareas??[]).filter(t=>t.prioridad==="ALTA"&&t.estado!=="COMPLETADA").map(t=>(
            <div key={t.id} style={{ background:"#fef2f2", border:"1px solid #fee2e2", borderRadius:8, padding:"8px 12px", marginBottom:8 }}>
              <div style={{ fontSize:12, fontWeight:600 }}>{t.titulo}</div>
              <div style={{ color:"#94a3b8", fontSize:10, marginTop:2 }}>{t.asignado?.nombre} · {fmt(t.vence)}</div>
            </div>
          ))}
          {!(tareas??[]).filter(t=>t.prioridad==="ALTA"&&t.estado!=="COMPLETADA").length && <div style={{ color:"#10b981", fontSize:13 }}>✓ Sin tareas urgentes</div>}
        </div>
      </div>
      <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
        <div style={{ fontWeight:700, fontSize:14, marginBottom:14 }}>Últimos reportes</div>
        <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
          <thead><tr>{["Tipo","Fecha","Por","Descripción","Personal"].map(h=>(
            <th key={h} style={{ padding:"6px 10px", textAlign:"left", color:"#64748b", fontWeight:600, fontSize:11, borderBottom:"1px solid #e2e8f0" }}>{h}</th>
          ))}</tr></thead>
          <tbody>{(reportes??[]).slice(0,4).map(r=>(
            <tr key={r.id} style={{ borderBottom:"1px solid #f1f5f9" }}>
              <td style={{ padding:"8px 10px" }}><Badge text={TIPO_LABEL[r.tipo]??r.tipo} color={r.tipo==="PROBLEMA"?"#ef4444":r.tipo==="RETRASO"?"#f59e0b":"#3b82f6"}/></td>
              <td style={{ padding:"8px 10px", color:"#64748b" }}>{fmt(r.fecha)}</td>
              <td style={{ padding:"8px 10px" }}>{r.creadoPor?.nombre}</td>
              <td style={{ padding:"8px 10px", maxWidth:240, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{r.descripcion}</td>
              <td style={{ padding:"8px 10px" }}><Badge text={`${r.trabajadores} 👷`} color="#10b981"/></td>
            </tr>
          ))}</tbody>
        </table>
        {!reportes?.length && <Empty mensaje="Sin reportes"/>}
      </div>
    </div>
  );
}

function Programa({ proyectoId, showModal, onCloseModal }) {
  const { data: acts, loading, error, reload } = useApi(()=>api.get(`/actividades?proyectoId=${proyectoId}`),[proyectoId]);
  const [editando, setEditando]   = useState(null);
  const [notasAct, setNotasAct]   = useState(null);
  const [notasData, setNotasData] = useState({});   // { actividadId: [notas de la API] }
  const [loadingNotas, setLoadingNotas] = useState({});
  const [nuevoNota, setNuevoNota] = useState("");
  const [saving, setSaving]       = useState(false);

  const handleSave = async d => {
    await api.post("/actividades",{...d,proyectoId,inicio:d.inicio,fin:d.fin,avance:parseInt(d.avance)||0});
    reload(); onCloseModal();
  };

  const handleEdit = async d => {
    setSaving(true);
    try {
      await api.patch(`/actividades/${editando.id}`, {
        inicio: d.inicio, fin: d.fin, avance: parseInt(d.avance)||0,
      });
      reload(); setEditando(null);
    } finally { setSaving(false); }
  };

  // Cargar notas de la API cuando se abre el panel
  const abrirNotas = async (actId) => {
    if (notasAct === actId) { setNotasAct(null); return; }
    setNotasAct(actId);
    setNuevoNota("");
    if (notasData[actId]) return; // ya cargadas
    setLoadingNotas(prev => ({...prev, [actId]: true}));
    try {
      const data = await api.get(`/actividad-notas?actividadId=${actId}`);
      setNotasData(prev => ({...prev, [actId]: data}));
    } catch(e) {
      setNotasData(prev => ({...prev, [actId]: []}));
    } finally {
      setLoadingNotas(prev => ({...prev, [actId]: false}));
    }
  };

  const agregarNota = async (actId) => {
    if (!nuevoNota.trim()) return;
    try {
      const nota = await api.post("/actividad-notas", { actividadId: actId, texto: nuevoNota.trim() });
      setNotasData(prev => ({...prev, [actId]: [...(prev[actId]||[]), nota]}));
      setNuevoNota("");
    } catch(e) {
      console.error("Error al guardar nota:", e);
    }
  };

  const eliminarNota = async (actId, notaId) => {
    await api.delete(`/actividad-notas/${notaId}`);
    setNotasData(prev => ({...prev, [actId]: (prev[actId]||[]).filter(n=>n.id!==notaId)}));
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;
  if (!acts?.length) return (
    <>
      <Empty mensaje="No hay actividades. Crea la primera."/>
      {showModal&&<FormModal titulo="Nueva Actividad" campos={CAMPOS_ACTIVIDAD} onSave={handleSave} onClose={onCloseModal}/>}
    </>
  );

  const fechaMin = new Date(Math.min(...acts.map(a=>new Date(a.inicio).getTime())));
  const fechaMax = new Date(Math.max(...acts.map(a=>new Date(a.fin).getTime())));
  const totalMs  = fechaMax.getTime()-fechaMin.getTime()||1;
  const startMs  = fechaMin.getTime();
  const meses = [];
  let cur = new Date(fechaMin.getFullYear(),fechaMin.getMonth(),1);
  while (cur<=fechaMax){meses.push(new Date(cur));cur=new Date(cur.getFullYear(),cur.getMonth()+1,1);}

  return (
    <>
      {/* ── Gantt ── */}
      <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", overflow:"auto", marginBottom:20 }}>
        <div style={{ display:"grid", gridTemplateColumns:"320px 1fr", minWidth:700 }}>
          {/* Header */}
          <div style={{ padding:"10px 16px", borderRight:"1px solid #e2e8f0", borderBottom:"1px solid #e2e8f0", background:"#f8fafc", fontSize:11, fontWeight:700, color:"#64748b", textTransform:"uppercase" }}>Actividad</div>
          <div style={{ display:"flex", borderBottom:"1px solid #e2e8f0", background:"#f8fafc" }}>
            {meses.map((m,i)=><div key={i} style={{ flex:1, padding:"10px 6px", fontSize:10, color:"#64748b", fontWeight:600, borderLeft:i>0?"1px solid #e2e8f0":"none", textTransform:"uppercase" }}>{m.toLocaleDateString("es-MX",{month:"short",year:"2-digit"})}</div>)}
          </div>
          {/* Rows */}
          {acts.map(act=>{
            const left  = ((new Date(act.inicio).getTime()-startMs)/totalMs)*100;
            const width = Math.max(((new Date(act.fin).getTime()-new Date(act.inicio).getTime())/totalMs)*100,1);
            const color = act.avance===100?"#10b981":act.avance>50?"#3b82f6":"#f59e0b";
            const notasCount = (notasData[act.id]||[]).length;
            return [
              <div key={act.id+"l"} style={{ padding:"8px 16px", borderRight:"1px solid #e2e8f0", borderBottom:"1px solid #f1f5f9", display:"flex", flexDirection:"column", gap:3 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <div style={{ fontSize:13, fontWeight:500, flex:1 }}>{act.nombre}</div>
                  <div style={{ display:"flex", gap:4 }}>
                    <button onClick={()=>setEditando(act)} title="Editar"
                      style={{ background:"#f1f5f9", border:"none", borderRadius:5, padding:"2px 7px", fontSize:11, cursor:"pointer", color:"#64748b" }}>✏️</button>
                    <button onClick={()=>abrirNotas(act.id)} title="Notas"
                      style={{ background:notasAct===act.id?"#fff7ed":"#f1f5f9", border:`1px solid ${notasAct===act.id?"#f97316":"transparent"}`, borderRadius:5, padding:"2px 7px", fontSize:11, cursor:"pointer", color:notasAct===act.id?"#f97316":"#64748b", display:"flex", alignItems:"center", gap:3 }}>
                      📝{notasCount>0&&<span style={{ background:"#f97316", color:"#fff", borderRadius:99, fontSize:9, padding:"0 4px", fontWeight:700 }}>{notasCount}</span>}
                    </button>
                  </div>
                </div>
                <div style={{ fontSize:10, color:"#94a3b8" }}>{fmt(act.inicio)} → {fmt(act.fin)}</div>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <Avance valor={act.avance} height={4}/>
                  <span style={{ fontSize:10, color:"#64748b", fontWeight:600 }}>{act.avance}%</span>
                </div>
                {/* Panel de notas inline */}
                {notasAct===act.id && (
                  <div style={{ marginTop:8, background:"#fffbf5", border:"1px solid #fed7aa", borderRadius:8, padding:10 }}>
                    <div style={{ fontSize:11, fontWeight:700, color:"#f97316", marginBottom:6 }}>📝 Notas / Cambios</div>
                    <div style={{ display:"flex", flexDirection:"column", gap:6, maxHeight:140, overflowY:"auto", marginBottom:8 }}>
                      {loadingNotas[act.id] && <div style={{ fontSize:11, color:"#94a3b8", display:"flex", gap:6, alignItems:"center" }}><Spinner size={12}/> Cargando...</div>}
                      {!loadingNotas[act.id] && (notasData[act.id]||[]).length===0 && <div style={{ fontSize:11, color:"#94a3b8" }}>Sin notas aún</div>}
                      {(notasData[act.id]||[]).map((n)=>(
                        <div key={n.id} style={{ background:"#fff", borderRadius:6, padding:"6px 10px", border:"1px solid #fed7aa", display:"flex", alignItems:"flex-start", gap:8 }}>
                          <div style={{ flex:1 }}>
                            <div style={{ fontSize:12, color:"#334155" }}>{n.texto}</div>
                            <div style={{ fontSize:10, color:"#94a3b8", marginTop:2 }}>
                              {n.creadoPor ? `${n.creadoPor.nombre} ${n.creadoPor.apellido} · ` : ""}{fmt(n.createdAt)}
                            </div>
                          </div>
                          <button onClick={()=>eliminarNota(act.id, n.id)}
                            style={{ background:"none", border:"none", color:"#fca5a5", cursor:"pointer", fontSize:12, padding:"0 2px", flexShrink:0 }}>✕</button>
                        </div>
                      ))}
                    </div>
                    <div style={{ display:"flex", gap:6 }}>
                      <input value={nuevoNota} onChange={e=>setNuevoNota(e.target.value)}
                        placeholder="Escribe un cambio o nota..."
                        onKeyDown={e=>e.key==="Enter"&&agregarNota(act.id)}
                        style={{ flex:1, border:"1px solid #fed7aa", borderRadius:6, padding:"5px 8px", fontSize:11, background:"#fff" }}/>
                      <button onClick={()=>agregarNota(act.id)}
                        style={{ padding:"5px 10px", background:"#f97316", color:"#fff", border:"none", borderRadius:6, fontSize:11, cursor:"pointer", fontWeight:600 }}>+</button>
                    </div>
                  </div>
                )}
              </div>,
              <div key={act.id+"g"} style={{ padding:"10px 0", borderBottom:"1px solid #f1f5f9", position:"relative", minHeight: notasAct===act.id ? 180 : 48 }}>
                <div style={{ position:"absolute", left:`${left}%`, width:`${width}%`, top:8, height:18, background:color+"33", border:`1px solid ${color}`, borderRadius:4, overflow:"hidden" }}>
                  <div style={{ width:`${act.avance}%`, height:"100%", background:color+"88" }}/>
                </div>
              </div>
            ];
          })}
        </div>
      </div>

      {/* Modal nueva actividad */}
      {showModal&&<FormModal titulo="Nueva Actividad" campos={CAMPOS_ACTIVIDAD} onSave={handleSave} onClose={onCloseModal}/>}

      {/* Modal editar actividad */}
      {editando && (
        <div style={{ position:"fixed", inset:0, background:"#0008", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
          <div style={{ background:"#fff", borderRadius:16, padding:28, width:420, boxShadow:"0 20px 60px #0004" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
              <div>
                <div style={{ fontSize:16, fontWeight:700 }}>Editar actividad</div>
                <div style={{ fontSize:12, color:"#94a3b8" }}>{editando.nombre}</div>
              </div>
              <button onClick={()=>setEditando(null)} style={{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#94a3b8" }}>×</button>
            </div>
            <EditActividadForm act={editando} onSave={handleEdit} onClose={()=>setEditando(null)} saving={saving}/>
          </div>
        </div>
      )}
    </>
  );
}

function EditActividadForm({ act, onSave, onClose, saving }) {
  const [form, setForm] = useState({
    inicio: act.inicio ? act.inicio.split("T")[0] : "",
    fin:    act.fin    ? act.fin.split("T")[0]    : "",
    avance: act.avance ?? 0,
  });

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
      <div>
        <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>Fecha inicio</label>
        <input type="date" value={form.inicio} onChange={e=>setForm(p=>({...p,inicio:e.target.value}))}
          style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, boxSizing:"border-box" }}/>
      </div>
      <div>
        <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>Fecha fin</label>
        <input type="date" value={form.fin} onChange={e=>setForm(p=>({...p,fin:e.target.value}))}
          style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, boxSizing:"border-box" }}/>
      </div>
      <div>
        <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:6 }}>
          Avance: <span style={{ color:"#f97316", fontWeight:800 }}>{form.avance}%</span>
        </label>
        <input type="range" min="0" max="100" value={form.avance}
          onChange={e=>setForm(p=>({...p,avance:parseInt(e.target.value)}))}
          style={{ width:"100%", accentColor:"#f97316" }}/>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:10, color:"#94a3b8", marginTop:2 }}>
          <span>0%</span><span>50%</span><span>100%</span>
        </div>
        {/* Preview barra */}
        <div style={{ marginTop:8 }}><Avance valor={form.avance} height={8}/></div>
      </div>
      <div style={{ display:"flex", gap:10, marginTop:6 }}>
        <button onClick={()=>onSave(form)} disabled={saving}
          style={{ flex:1, padding:"9px 0", background:"#f97316", color:"#fff", border:"none", borderRadius:10, fontSize:14, fontWeight:700, cursor:saving?"not-allowed":"pointer", opacity:saving?.7:1, display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
          {saving?<><Spinner size={14}/> Guardando...</>:"Guardar cambios"}
        </button>
        <button onClick={onClose}
          style={{ flex:1, padding:"9px 0", background:"#fff", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:10, fontSize:14, cursor:"pointer" }}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function Tareas({ proyectoId, showModal, onCloseModal, rol }) {
  const { data: tareas, loading, error, reload } = useApi(()=>api.get(`/tareas?proyectoId=${proyectoId}`),[proyectoId]);

  const cambiarEstado = async (id,estado) => { await api.patch(`/tareas/${id}`,{estado}); reload(); };
  const handleSave = async d => {
    await api.post("/tareas",{...d,proyectoId,prioridad:d.prioridad?.toUpperCase()??"MEDIA",estado:d.estado?.toUpperCase()??"PENDIENTE"});
    reload(); onCloseModal();
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  const cols = ["PENDIENTE","EN_PROGRESO","COMPLETADA"];
  const colColor = { PENDIENTE:"#f59e0b", EN_PROGRESO:"#3b82f6", COMPLETADA:"#10b981" };

  return (
    <>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:14 }}>
        {cols.map(col=>(
          <div key={col} style={{ background:"#f8fafc", borderRadius:12, border:"1px solid #e2e8f0", overflow:"hidden" }}>
            <div style={{ padding:"12px 16px", borderBottom:"1px solid #e2e8f0", display:"flex", alignItems:"center", gap:8 }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:colColor[col] }}/>
              <span style={{ fontWeight:700, fontSize:13 }}>{ESTADO_LABEL[col]}</span>
              <span style={{ background:"#e2e8f0", borderRadius:99, padding:"1px 7px", fontSize:11, fontWeight:700, color:"#64748b", marginLeft:"auto" }}>{(tareas??[]).filter(t=>t.estado===col).length}</span>
            </div>
            <div style={{ padding:10, display:"flex", flexDirection:"column", gap:8, minHeight:100 }}>
              {(tareas??[]).filter(t=>t.estado===col).map(t=>(
                <div key={t.id} style={{ background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"12px 14px" }}>
                  <div style={{ fontSize:13, fontWeight:600, marginBottom:6 }}>{t.titulo}</div>
                  <div style={{ marginBottom:6 }}><Badge text={t.prioridad} color={t.prioridad==="ALTA"?"#ef4444":t.prioridad==="MEDIA"?"#f59e0b":"#10b981"}/></div>
                  <div style={{ color:"#64748b", fontSize:11, marginBottom:8 }}>👤 {t.asignado?`${t.asignado.nombre} ${t.asignado.apellido}`:"Sin asignar"} · 📅 {fmt(t.vence)}</div>
                  {puede(rol,"editarTarea") && (
                    <select value={t.estado} onChange={e=>cambiarEstado(t.id,e.target.value)} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:6, padding:"4px 6px", fontSize:11, background:"#fff", cursor:"pointer" }}>
                      {cols.map(c=><option key={c} value={c}>{ESTADO_LABEL[c]}</option>)}
                    </select>
                  )}
                </div>
              ))}
              {!(tareas??[]).filter(t=>t.estado===col).length && <div style={{ textAlign:"center", color:"#cbd5e1", fontSize:12, paddingTop:20 }}>Sin tareas</div>}
            </div>
          </div>
        ))}
      </div>
      {showModal&&<FormModal titulo="Nueva Tarea" campos={CAMPOS_TAREA} onSave={handleSave} onClose={onCloseModal}/>}
    </>
  );
}

function Reportes({ proyectoId, showModal, onCloseModal }) {
  const [filtro, setFiltro] = useState("TODOS");
  const { data: reportes, loading, error, reload } = useApi(
    ()=>api.get(`/reportes?proyectoId=${proyectoId}${filtro!=="TODOS"?`&tipo=${filtro}`:""}`),[proyectoId,filtro]
  );
  const handleSave = async d => {
    await api.post("/reportes",{...d,proyectoId,trabajadores:parseInt(d.trabajadores)||0,maquinaria:parseInt(d.maquinaria)||0});
    reload(); onCloseModal();
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:16 }}>
        {[{val:"TODOS",label:"Todos"},...Object.entries(TIPO_LABEL).map(([val,label])=>({val,label}))].map(t=>(
          <button key={t.val} onClick={()=>setFiltro(t.val)} style={{ padding:"5px 14px", borderRadius:99, border:`1px solid ${filtro===t.val?"#f97316":"#e2e8f0"}`, background:filtro===t.val?"#fff7ed":"#fff", color:filtro===t.val?"#f97316":"#64748b", fontSize:12, fontWeight:filtro===t.val?700:400, cursor:"pointer" }}>{t.label}</button>
        ))}
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {(reportes??[]).map(r=>(
          <div key={r.id} style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:12 }}>
              <div style={{ flex:1 }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6 }}>
                  <Badge text={TIPO_LABEL[r.tipo]??r.tipo} color={r.tipo==="PROBLEMA"?"#ef4444":r.tipo==="RETRASO"?"#f59e0b":r.tipo==="FUERZA_TRABAJO"?"#8b5cf6":"#3b82f6"}/>
                  <span style={{ color:"#64748b", fontSize:12 }}>{fmt(r.fecha)}</span>
                </div>
                <div style={{ fontSize:13, color:"#334155" }}>{r.descripcion}</div>
              </div>
              <div style={{ display:"flex", gap:14, fontSize:12, color:"#64748b", flexShrink:0 }}>
                <div>👷 <b>{r.trabajadores}</b></div><div>🚧 <b>{r.maquinaria}</b></div>
              </div>
            </div>
            <div style={{ color:"#94a3b8", fontSize:11, marginTop:8 }}>Reportó: {r.creadoPor?.nombre} {r.creadoPor?.apellido}</div>
          </div>
        ))}
        {!reportes?.length && <Empty mensaje="No hay reportes con ese filtro."/>}
      </div>
      {showModal&&<FormModal titulo="Nuevo Reporte" campos={CAMPOS_REPORTE} onSave={handleSave} onClose={onCloseModal}/>}
    </>
  );
}

function Documentos({ proyectoId, showModal, onCloseModal }) {
  const [carpeta, setCarpeta]           = useState("todas");
  const [carpetasExtra, setCarpetasExtra] = useState([]);   // carpetas creadas manualmente
  const [showNuevaCarpeta, setShowNuevaCarpeta] = useState(false);
  const [nombreCarpeta, setNombreCarpeta] = useState("");
  const [uploading, setUploading]       = useState(false);
  const [uploadErr, setUploadErr]       = useState("");
  const fileRef                         = useRef(null);
  const { data: docs, loading, error, reload } = useApi(()=>api.get(`/documentos?proyectoId=${proyectoId}`),[proyectoId]);

  const carpetasDB  = [...new Set((docs??[]).map(d=>d.carpeta))];
  const todasCarpetas = [...new Set([...carpetasDB, ...carpetasExtra])];
  const visible = carpeta==="todas"
    ? (docs??[]).filter(d=>d.tipo!=="CARPETA")
    : (docs??[]).filter(d=>d.carpeta===carpeta && d.tipo!=="CARPETA");

  const TIPO_COLOR_EXT = {
    ...TIPO_DOC_COLOR,
    RVT:"#7c3aed", SKP:"#0891b2", DXF:"#f59e0b",
    IMG:"#10b981", ZIP:"#64748b", VIDEO:"#ef4444", TXT:"#94a3b8", CSV:"#10b981",
  };

  // Subir archivo real
  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true); setUploadErr("");
    try {
      const formData = new FormData();
      formData.append("archivo", file);
      formData.append("proyectoId", proyectoId);
      formData.append("carpeta", carpeta==="todas" ? "General" : carpeta);

      const res = await fetch(`${API_BASE}/documentos/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al subir");
      reload();
    } catch(err) {
      setUploadErr(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // Eliminar documento
  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar este documento?")) return;
    await api.delete(`/documentos/${id}`);
    reload();
  };

  // Nueva carpeta
  const crearCarpeta = () => {
    const nombre = nombreCarpeta.trim();
    if (!nombre) return;
    if (!todasCarpetas.includes(nombre)) setCarpetasExtra(prev=>[...prev, nombre]);
    setCarpeta(nombre);
    setNombreCarpeta("");
    setShowNuevaCarpeta(false);
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <>
      <div style={{ display:"grid", gridTemplateColumns:"200px 1fr", gap:18 }}>

        {/* ── Panel izquierdo: carpetas ── */}
        <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:"10px 0", height:"fit-content" }}>
          <div style={{ padding:"4px 16px 8px", fontWeight:700, fontSize:11, color:"#64748b", textTransform:"uppercase", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            Carpetas
            <button onClick={()=>setShowNuevaCarpeta(v=>!v)} title="Nueva carpeta"
              style={{ background:"none", border:"none", color:"#f97316", fontSize:16, cursor:"pointer", lineHeight:1, padding:0 }}>+</button>
          </div>

          {/* Input nueva carpeta */}
          {showNuevaCarpeta && (
            <div style={{ padding:"6px 12px 8px", borderBottom:"1px solid #f1f5f9" }}>
              <input value={nombreCarpeta} onChange={e=>setNombreCarpeta(e.target.value)}
                placeholder="Nombre de carpeta" onKeyDown={e=>e.key==="Enter"&&crearCarpeta()}
                autoFocus
                style={{ width:"100%", border:"1px solid #fed7aa", borderRadius:6, padding:"5px 8px", fontSize:12, boxSizing:"border-box" }}/>
              <div style={{ display:"flex", gap:6, marginTop:5 }}>
                <button onClick={crearCarpeta}
                  style={{ flex:1, padding:"4px 0", background:"#f97316", color:"#fff", border:"none", borderRadius:6, fontSize:11, cursor:"pointer", fontWeight:600 }}>Crear</button>
                <button onClick={()=>{setShowNuevaCarpeta(false);setNombreCarpeta("");}}
                  style={{ flex:1, padding:"4px 0", background:"#f8fafc", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:6, fontSize:11, cursor:"pointer" }}>Cancelar</button>
              </div>
            </div>
          )}

          {["todas",...todasCarpetas].map(c=>(
            <button key={c} onClick={()=>setCarpeta(c)}
              style={{ width:"100%", padding:"7px 16px", border:"none", background:carpeta===c?"#fff7ed":"transparent", color:carpeta===c?"#f97316":"#334155", cursor:"pointer", textAlign:"left", fontSize:13, fontWeight:carpeta===c?600:400, display:"flex", alignItems:"center", gap:6 }}>
              <span>📁</span> {c==="todas"?"Todos los archivos":c}
              <span style={{ marginLeft:"auto", fontSize:11, color:"#94a3b8" }}>
                {c==="todas" ? (docs??[]).filter(d=>d.tipo!=="CARPETA").length : (docs??[]).filter(d=>d.carpeta===c&&d.tipo!=="CARPETA").length}
              </span>
            </button>
          ))}
        </div>

        {/* ── Panel derecho: documentos ── */}
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>

          {/* Barra de acciones */}
          <div style={{ display:"flex", alignItems:"center", gap:10, background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"10px 16px" }}>
            <div style={{ flex:1, fontSize:13, color:"#64748b" }}>
              {carpeta==="todas" ? "Todos los archivos" : `📁 ${carpeta}`}
              <span style={{ marginLeft:8, color:"#94a3b8" }}>({visible.length} archivos)</span>
            </div>
            <input ref={fileRef} type="file" style={{ display:"none" }} onChange={handleUpload}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.dwg,.dxf,.rvt,.skp,.jpg,.jpeg,.png,.zip,.rar,.mp4,.txt,.csv"/>
            <button onClick={()=>fileRef.current?.click()} disabled={uploading}
              style={{ padding:"7px 16px", background:"#f97316", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:uploading?"not-allowed":"pointer", opacity:uploading?0.7:1, display:"flex", alignItems:"center", gap:6 }}>
              {uploading ? <><Spinner size={14}/> Subiendo...</> : <><span>⬆</span> Subir archivo</>}
            </button>
          </div>

          {uploadErr && <ErrBox msg={uploadErr}/>}

          {/* Lista de documentos */}
          {visible.map(d=>(
            <div key={d.id} style={{ background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"12px 18px", display:"flex", alignItems:"center", gap:14 }}>
              <div style={{ width:42, height:42, borderRadius:8, background:(TIPO_COLOR_EXT[d.tipo]??"#64748b")+"22", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, color:TIPO_COLOR_EXT[d.tipo]??"#64748b", flexShrink:0, lineHeight:1.2, textAlign:"center" }}>
                {d.tipo}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{d.nombre}</div>
                <div style={{ color:"#94a3b8", fontSize:11 }}>{d.carpeta} · {d.tamanio??"—"} · {fmt(d.createdAt)}</div>
              </div>
              <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                {d.url && (
                  <a href={d.url} download target="_blank" rel="noreferrer"
                    style={{ padding:"5px 12px", border:"1px solid #3b82f6", borderRadius:6, background:"#eff6ff", color:"#3b82f6", fontSize:12, textDecoration:"none", display:"flex", alignItems:"center", gap:4 }}>
                    ⬇ Descargar
                  </a>
                )}
                <button onClick={()=>handleDelete(d.id)}
                  style={{ padding:"5px 10px", border:"1px solid #fca5a5", borderRadius:6, background:"#fef2f2", color:"#ef4444", fontSize:12, cursor:"pointer" }}>
                  🗑
                </button>
              </div>
            </div>
          ))}
          {!visible.length && <Empty mensaje="No hay archivos en esta carpeta. Sube el primero."/>}
        </div>
      </div>
    </>
  );
}

function Planos({ proyectoId, showModal, onCloseModal }) {
  const [seccion, setSeccion]   = useState("planos");   // "planos" | "bim"
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [disciplina, setDisciplina] = useState("Arquitectura");
  const [revision, setRevision]   = useState("Rev A");
  const fileRef = useRef(null);

  const { data: planos, loading, error, reload } = useApi(
    ()=>api.get(`/planos?proyectoId=${proyectoId}`),[proyectoId]
  );

  const discColor = { Arquitectura:"#3b82f6", Estructural:"#f97316", Hidrosanitaria:"#10b981", Eléctrica:"#8b5cf6", BIM:"#7c3aed", "Obra Civil":"#10b981" };
  const DISCIPLINAS = ["Arquitectura","Estructural","Hidrosanitaria","Eléctrica","Obra Civil"];
  const BIM_TIPOS   = ["RVT","SKP","IFC","NWD","NWC"];

  const planosFiltrados = (planos??[]).filter(p => seccion==="bim" ? p.disciplina==="BIM" : p.disciplina!=="BIM");

  const getTipo = (nombre) => {
    const ext = nombre?.split(".").pop()?.toUpperCase() || "";
    return ext;
  };

  const esBIM = (p) => BIM_TIPOS.includes(getTipo(p.nombre)) || p.disciplina==="BIM";

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true); setUploadErr("");
    try {
      const formData = new FormData();
      formData.append("archivo", file);
      formData.append("proyectoId", proyectoId);
      formData.append("disciplina", seccion==="bim" ? "BIM" : disciplina);
      formData.append("revision", revision);

      const res = await fetch(`${API_BASE}/planos/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al subir");
      reload();
    } catch(err) {
      setUploadErr(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar este plano?")) return;
    await api.delete(`/planos/${id}`);
    reload();
  };

  const abrirVisorBIM = (url) => {
    const viewer = `https://3dviewer.net/#model=${encodeURIComponent(url)}`;
    window.open(viewer, "_blank");
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <>
      {/* Tabs */}
      <div style={{ display:"flex", gap:8, marginBottom:16 }}>
        {[{id:"planos",label:"📐 Planos",color:"#3b82f6"},{id:"bim",label:"🧊 BIM",color:"#7c3aed"}].map(t=>(
          <button key={t.id} onClick={()=>setSeccion(t.id)}
            style={{ padding:"7px 20px", borderRadius:99, border:`1px solid ${seccion===t.id?t.color:"#e2e8f0"}`, background:seccion===t.id?t.color+"15":"#fff", color:seccion===t.id?t.color:"#64748b", fontSize:13, fontWeight:seccion===t.id?700:400, cursor:"pointer" }}>
            {t.label}
            <span style={{ marginLeft:6, background:seccion===t.id?t.color:"#e2e8f0", color:seccion===t.id?"#fff":"#64748b", borderRadius:99, padding:"1px 7px", fontSize:11, fontWeight:700 }}>
              {(planos??[]).filter(p=>t.id==="bim"?p.disciplina==="BIM":p.disciplina!=="BIM").length}
            </span>
          </button>
        ))}
      </div>

      {/* Barra de subida */}
      <div style={{ background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"12px 16px", marginBottom:14, display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        {seccion==="planos" && (
          <>
            <select value={disciplina} onChange={e=>setDisciplina(e.target.value)}
              style={{ border:"1px solid #e2e8f0", borderRadius:7, padding:"6px 10px", fontSize:13, background:"#fff", cursor:"pointer" }}>
              {DISCIPLINAS.map(d=><option key={d} value={d}>{d}</option>)}
            </select>
            <input value={revision} onChange={e=>setRevision(e.target.value)} placeholder="Rev A"
              style={{ border:"1px solid #e2e8f0", borderRadius:7, padding:"6px 10px", fontSize:13, width:80 }}/>
          </>
        )}
        {seccion==="bim" && (
          <div style={{ fontSize:12, color:"#7c3aed", background:"#f5f3ff", border:"1px solid #ddd6fe", borderRadius:7, padding:"6px 12px" }}>
            🧊 Sube archivos <b>.rvt</b>, <b>.skp</b>, <b>.ifc</b> para visualizarlos en 3D Viewer
          </div>
        )}
        <div style={{ flex:1 }}/>
        <input ref={fileRef} type="file" style={{ display:"none" }} onChange={handleUpload}
          accept={seccion==="bim" ? ".rvt,.skp,.ifc,.nwd,.nwc,.zip" : ".pdf,.dwg,.dxf,.jpg,.jpeg,.png,.zip"}/>
        <button onClick={()=>fileRef.current?.click()} disabled={uploading}
          style={{ padding:"7px 16px", background:seccion==="bim"?"#7c3aed":"#f97316", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:uploading?"not-allowed":"pointer", opacity:uploading?0.7:1, display:"flex", alignItems:"center", gap:6 }}>
          {uploading ? <><Spinner size={14}/> Subiendo...</> : <><span>⬆</span> Subir {seccion==="bim"?"modelo BIM":"plano"}</>}
        </button>
      </div>

      {uploadErr && <ErrBox msg={uploadErr}/>}

      {/* Lista */}
      <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
        {planosFiltrados.map(p=>{
          const tipo = getTipo(p.nombre);
          const isBIM = esBIM(p);
          const color = discColor[p.disciplina]??"#64748b";
          return (
            <div key={p.id} style={{ background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"14px 18px", display:"flex", alignItems:"center", gap:14 }}>
              {/* Icono */}
              <div style={{ width:44, height:44, borderRadius:8, background:color+"15", border:`1px solid ${color}33`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:isBIM?24:18, flexShrink:0 }}>
                {isBIM?"🧊":"📐"}
              </div>
              {/* Info */}
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{p.nombre}</div>
                <div style={{ display:"flex", gap:8, marginTop:4, alignItems:"center", flexWrap:"wrap" }}>
                  <Badge text={p.disciplina} color={color}/>
                  {tipo && <Badge text={tipo} color={isBIM?"#7c3aed":"#64748b"}/>}
                  <span style={{ fontSize:11, color:"#94a3b8" }}>{p.revision} · {fmt(p.createdAt)}</span>
                </div>
              </div>
              {/* Acciones */}
              <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                {isBIM && p.url && (
                  <button onClick={()=>abrirVisorBIM(p.url)}
                    style={{ padding:"5px 12px", border:"1px solid #7c3aed", borderRadius:6, background:"#f5f3ff", color:"#7c3aed", fontSize:12, cursor:"pointer", fontWeight:600 }}>
                    🧊 Ver BIM
                  </button>
                )}
                {!isBIM && p.url && (
                  <a href={p.url} target="_blank" rel="noreferrer"
                    style={{ padding:"5px 12px", border:"1px solid #3b82f6", borderRadius:6, background:"#eff6ff", color:"#3b82f6", fontSize:12, textDecoration:"none" }}>
                    👁 Ver
                  </a>
                )}
                {p.url && (
                  <a href={p.url} download target="_blank" rel="noreferrer"
                    style={{ padding:"5px 12px", border:"1px solid #e2e8f0", borderRadius:6, background:"#f8fafc", color:"#64748b", fontSize:12, textDecoration:"none" }}>
                    ⬇
                  </a>
                )}
                <button onClick={()=>handleDelete(p.id)}
                  style={{ padding:"5px 10px", border:"1px solid #fca5a5", borderRadius:6, background:"#fef2f2", color:"#ef4444", fontSize:12, cursor:"pointer" }}>
                  🗑
                </button>
              </div>
            </div>
          );
        })}
        {!planosFiltrados.length && (
          <Empty mensaje={seccion==="bim" ? "No hay modelos BIM. Sube un .rvt, .skp o .ifc." : "No hay planos. Sube el primero."}/>
        )}
      </div>
    </>
  );
}

function RFIs({ proyectoId, showModal, onCloseModal, rol }) {
  const { data: rfis, loading, error, reload } = useApi(()=>api.get(`/rfis?proyectoId=${proyectoId}`),[proyectoId]);
  const [selRfi, setSelRfi] = useState(null);
  const [resp, setResp]     = useState("");
  const [saving, setSaving] = useState(false);

  const responder = async id => {
    setSaving(true);
    try { await api.patch(`/rfis/${id}/responder`,{respuesta:resp}); reload(); setSelRfi(null); setResp(""); }
    finally { setSaving(false); }
  };

  const handleSave = async d => { await api.post("/rfis",{...d,proyectoId}); reload(); onCloseModal(); };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <>
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {(rfis??[]).map(r=>(
          <div key={r.id} style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:12 }}>
              <div style={{ flex:1 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6, flexWrap:"wrap" }}>
                  <span style={{ fontWeight:800, fontSize:12, color:"#64748b" }}>{r.numero}</span>
                  <Badge text={ESTADO_LABEL[r.estado]??r.estado} color={ESTADO_COLOR[r.estado]??"#64748b"}/>
                  <Badge text={r.prioridad} color={r.prioridad==="ALTA"?"#ef4444":"#f59e0b"}/>
                </div>
                <div style={{ fontSize:14, fontWeight:600, marginBottom:6 }}>{r.asunto}</div>
                <div style={{ fontSize:12, color:"#64748b" }}>De: {r.solicitante?.nombre} · Para: {r.asignado?.nombre??"—"} · Vence: {fmt(r.vence)}</div>
                {r.respuesta&&(
                  <div style={{ marginTop:10, background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:8, padding:"8px 12px" }}>
                    <div style={{ fontSize:11, fontWeight:700, color:"#10b981", marginBottom:2 }}>✓ RESPUESTA</div>
                    <div style={{ fontSize:12, color:"#334155" }}>{r.respuesta}</div>
                  </div>
                )}
              </div>
              {puede(rol,"responderRFI")&&r.estado!=="RESPONDIDO"&&r.estado!=="CERRADO"&&(
                <button onClick={()=>{setSelRfi(r.id);setResp("");}} style={{ padding:"6px 14px", background:"#f97316", color:"#fff", border:"none", borderRadius:8, fontSize:12, cursor:"pointer", fontWeight:600, flexShrink:0 }}>Responder</button>
              )}
            </div>
            {selRfi===r.id&&(
              <div style={{ marginTop:12, borderTop:"1px solid #e2e8f0", paddingTop:12 }}>
                <textarea value={resp} onChange={e=>setResp(e.target.value)} placeholder="Escribe la respuesta oficial..."
                  style={{ width:"100%", minHeight:80, border:"1px solid #e2e8f0", borderRadius:8, padding:"8px 12px", fontSize:13, resize:"vertical", boxSizing:"border-box" }}/>
                <div style={{ display:"flex", gap:8, marginTop:8 }}>
                  <button onClick={()=>responder(r.id)} disabled={saving} style={{ padding:"6px 16px", background:"#10b981", color:"#fff", border:"none", borderRadius:8, fontSize:12, cursor:saving?"not-allowed":"pointer", fontWeight:600, display:"flex", gap:6, alignItems:"center", opacity:saving?.7:1 }}>
                    {saving?<><Spinner size={12}/> Guardando</>:"Guardar respuesta"}
                  </button>
                  <button onClick={()=>setSelRfi(null)} style={{ padding:"6px 16px", background:"#fff", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:8, fontSize:12, cursor:"pointer" }}>Cancelar</button>
                </div>
              </div>
            )}
          </div>
        ))}
        {!rfis?.length&&<Empty mensaje="No hay RFIs en este proyecto."/>}
      </div>
      {showModal&&<FormModal titulo="Nueva RFI" campos={CAMPOS_RFI} onSave={handleSave} onClose={onCloseModal}/>}
    </>
  );
}

function Reuniones({ proyectoId, showModal, onCloseModal }) {
  const { data: reuniones, loading, error, reload } = useApi(()=>api.get(`/reuniones?proyectoId=${proyectoId}`),[proyectoId]);
  const [expandida, setExpandida] = useState(null);
  const [nuevoAcuerdo, setNuevoAcuerdo] = useState("");

  const agregarAcuerdo = async reunionId => {
    if (!nuevoAcuerdo.trim()) return;
    await api.post(`/reuniones/${reunionId}/acuerdos`,{descripcion:nuevoAcuerdo});
    reload(); setNuevoAcuerdo("");
  };
  const toggleAcuerdo = async (id,completado) => { await api.patch(`/reuniones/acuerdos/${id}`,{completado:!completado}); reload(); };
  const handleSave = async d => {
    const participantes = d.participantes?d.participantes.split(",").map(s=>s.trim()).filter(Boolean):[];
    await api.post("/reuniones",{...d,proyectoId,participantes});
    reload(); onCloseModal();
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <>
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {(reuniones??[]).map(r=>(
          <div key={r.id} style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", overflow:"hidden" }}>
            <div style={{ padding:"16px 20px", display:"flex", alignItems:"center", gap:12, cursor:"pointer" }} onClick={()=>setExpandida(expandida===r.id?null:r.id)}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:14, fontWeight:700 }}>{r.titulo}</div>
                <div style={{ fontSize:12, color:"#64748b", marginTop:2 }}>📅 {fmt(r.fecha)} {r.hora&&`· ${r.hora}`} · {r.participantes?.length??0} participantes</div>
              </div>
              <Badge text={ESTADO_LABEL[r.estado]??r.estado} color={ESTADO_COLOR[r.estado]??"#64748b"}/>
              <span style={{ color:"#94a3b8" }}>{expandida===r.id?"▲":"▼"}</span>
            </div>
            {expandida===r.id&&(
              <div style={{ padding:"0 20px 16px", borderTop:"1px solid #f1f5f9" }}>
                <div style={{ marginTop:12 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:"#64748b", marginBottom:6 }}>PARTICIPANTES</div>
                  <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                    {(r.participantes??[]).map((p,i)=><span key={i} style={{ background:"#f1f5f9", borderRadius:99, padding:"3px 10px", fontSize:12 }}>{p.nombre}</span>)}
                  </div>
                </div>
                <div style={{ marginTop:14 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:"#64748b", marginBottom:6 }}>ACUERDOS</div>
                  {(r.acuerdos??[]).map(a=>(
                    <div key={a.id} style={{ display:"flex", alignItems:"center", gap:8, padding:"5px 0", borderBottom:"1px solid #f1f5f9", fontSize:13, cursor:"pointer" }} onClick={()=>toggleAcuerdo(a.id,a.completado)}>
                      <span style={{ color:a.completado?"#10b981":"#cbd5e1" }}>{a.completado?"✓":"○"}</span>
                      <span style={{ textDecoration:a.completado?"line-through":"none", color:a.completado?"#94a3b8":"#334155" }}>{a.descripcion}</span>
                    </div>
                  ))}
                  <div style={{ display:"flex", gap:8, marginTop:10 }}>
                    <input value={nuevoAcuerdo} onChange={e=>setNuevoAcuerdo(e.target.value)} placeholder="Nuevo acuerdo..." onKeyDown={e=>e.key==="Enter"&&agregarAcuerdo(r.id)}
                      style={{ flex:1, border:"1px solid #e2e8f0", borderRadius:8, padding:"6px 10px", fontSize:12 }}/>
                    <button onClick={()=>agregarAcuerdo(r.id)} style={{ padding:"6px 12px", background:"#f97316", color:"#fff", border:"none", borderRadius:8, fontSize:12, cursor:"pointer" }}>Agregar</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
        {!reuniones?.length&&<Empty mensaje="No hay reuniones."/>}
      </div>
      {showModal&&<FormModal titulo="Nueva Reunión" campos={CAMPOS_REUNION} onSave={handleSave} onClose={onCloseModal}/>}
    </>
  );
}

function Directorio() {
  const [busqueda, setBusqueda] = useState("");
  const { data: usuarios, loading, error, reload } = useApi(()=>api.get("/usuarios"),[]);
  const colors = ["#3b82f6","#f97316","#10b981","#8b5cf6","#ef4444","#f59e0b"];
  const initials = n => n?.split(" ").slice(0,2).map(w=>w[0]).join("").toUpperCase();
  const visible = (usuarios??[]).filter(u=>`${u.nombre} ${u.apellido} ${u.empresa} ${u.rol}`.toLowerCase().includes(busqueda.toLowerCase()));

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      <input value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar..." style={{ padding:"9px 14px", border:"1px solid #e2e8f0", borderRadius:10, fontSize:14, background:"#fff", maxWidth:400 }}/>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))", gap:14 }}>
        {visible.map((u,i)=>(
          <div key={u.id} style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:"16px 20px" }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12 }}>
              <div style={{ width:44, height:44, borderRadius:"50%", background:colors[i%colors.length], display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontSize:14, fontWeight:700, flexShrink:0 }}>{initials(`${u.nombre} ${u.apellido}`)}</div>
              <div><div style={{ fontSize:14, fontWeight:700 }}>{u.nombre} {u.apellido}</div><Badge text={u.rol} color={ROL_COLOR[u.rol]||"#64748b"}/></div>
            </div>
            <div style={{ borderTop:"1px solid #f1f5f9", paddingTop:10, display:"flex", flexDirection:"column", gap:4 }}>
              {u.empresa&&<div style={{ fontSize:12, color:"#64748b" }}>🏢 {u.empresa}</div>}
              {u.correo&&<div style={{ fontSize:12, color:"#3b82f6" }}>✉ {u.correo}</div>}
              {u.telefono&&<div style={{ fontSize:12, color:"#64748b" }}>📱 {u.telefono}</div>}
            </div>
          </div>
        ))}
        {!visible.length&&<Empty mensaje="No se encontraron usuarios."/>}
      </div>
    </div>
  );
}



// ════════════════════════════════════════════════════════════════════
// MÓDULO: Fotos de Obra
// ════════════════════════════════════════════════════════════════════
function FotosObra({ proyectoId, rol }) {
  const [fotos, setFotos]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [uploading, setUploading]   = useState(false);
  const [uploadErr, setUploadErr]   = useState("");
  const [fotoActiva, setFotoActiva] = useState(null); // lightbox
  const [descripcion, setDescripcion] = useState("");
  const [carpeta, setCarpeta]       = useState("General");
  const [filtroCarpeta, setFiltroCarpeta] = useState("todas");
  const fileRef = useRef(null);

  const cargarFotos = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/fotos?proyectoId=${proyectoId}`);
      setFotos(data);
    } catch(e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargarFotos(); }, [proyectoId]);

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true); setUploadErr("");
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("foto", file);
        formData.append("proyectoId", proyectoId);
        formData.append("carpeta", carpeta);
        formData.append("descripcion", descripcion);
        const res = await fetch(`${API_BASE}/fotos/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${getToken()}` },
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al subir");
      }
      setDescripcion("");
      await cargarFotos();
    } catch(err) {
      setUploadErr(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const eliminarFoto = async (id) => {
    if (!confirm("¿Eliminar esta foto?")) return;
    await api.delete(`/fotos/${id}`);
    setFotos(prev => prev.filter(f => f.id !== id));
    if (fotoActiva?.id === id) setFotoActiva(null);
  };

  const carpetas = ["todas", ...new Set(fotos.map(f => f.carpeta))];
  const visible  = filtroCarpeta === "todas" ? fotos : fotos.filter(f => f.carpeta === filtroCarpeta);

  // Lightbox navigation
  const irAnterior = () => {
    const idx = visible.findIndex(f => f.id === fotoActiva?.id);
    if (idx > 0) setFotoActiva(visible[idx - 1]);
  };
  const irSiguiente = () => {
    const idx = visible.findIndex(f => f.id === fotoActiva?.id);
    if (idx < visible.length - 1) setFotoActiva(visible[idx + 1]);
  };

  const puedSubir = puede(rol, "subirFoto");

  if (loading) return <LoadingBox/>;

  return (
    <>
      {/* ── Barra de acciones ── */}
      <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:"14px 18px", marginBottom:16, display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        {/* Filtro carpetas */}
        <div style={{ display:"flex", gap:6, flexWrap:"wrap", flex:1 }}>
          {carpetas.map(c => (
            <button key={c} onClick={() => setFiltroCarpeta(c)}
              style={{ padding:"5px 12px", borderRadius:99, border:`1px solid ${filtroCarpeta===c?"#f97316":"#e2e8f0"}`, background:filtroCarpeta===c?"#fff7ed":"#fff", color:filtroCarpeta===c?"#f97316":"#64748b", fontSize:12, fontWeight:filtroCarpeta===c?700:400, cursor:"pointer" }}>
              📁 {c === "todas" ? "Todas" : c}
              <span style={{ marginLeft:4, color:"#94a3b8", fontSize:11 }}>
                ({c === "todas" ? fotos.length : fotos.filter(f=>f.carpeta===c).length})
              </span>
            </button>
          ))}
        </div>

        {/* Upload controls */}
        {puedSubir && (
          <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
            <input value={carpeta} onChange={e=>setCarpeta(e.target.value)} placeholder="Carpeta"
              style={{ border:"1px solid #e2e8f0", borderRadius:7, padding:"6px 10px", fontSize:12, width:110 }}/>
            <input value={descripcion} onChange={e=>setDescripcion(e.target.value)} placeholder="Descripción (opcional)"
              style={{ border:"1px solid #e2e8f0", borderRadius:7, padding:"6px 10px", fontSize:12, width:180 }}/>
            <input ref={fileRef} type="file" multiple accept="image/*" style={{ display:"none" }} onChange={handleUpload}/>
            <button onClick={()=>fileRef.current?.click()} disabled={uploading}
              style={{ padding:"7px 16px", background:"#f97316", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:uploading?"not-allowed":"pointer", opacity:uploading?.7:1, display:"flex", alignItems:"center", gap:6 }}>
              {uploading ? <><Spinner size={14}/> Subiendo...</> : <><span>📷</span> Subir fotos</>}
            </button>
          </div>
        )}
      </div>

      {uploadErr && <ErrBox msg={uploadErr}/>}

      {/* ── Grid de fotos ── */}
      {visible.length === 0 ? (
        <Empty mensaje="No hay fotos en esta categoría. Sube la primera."/>
      ) : (
        <div style={{ columns:"3 280px", gap:12 }}>
          {visible.map(f => (
            <div key={f.id} onClick={() => setFotoActiva(f)}
              style={{ breakInside:"avoid", marginBottom:12, borderRadius:10, overflow:"hidden", cursor:"pointer", position:"relative", border:"1px solid #e2e8f0", background:"#f8fafc", display:"block" }}
              onMouseEnter={e => e.currentTarget.querySelector(".overlay").style.opacity="1"}
              onMouseLeave={e => e.currentTarget.querySelector(".overlay").style.opacity="0"}>
              <img src={f.url} alt={f.descripcion||f.nombre} loading="lazy"
                style={{ width:"100%", display:"block", objectFit:"cover" }}/>
              {/* Overlay */}
              <div className="overlay" style={{ position:"absolute", inset:0, background:"linear-gradient(to top, #00000088, transparent)", opacity:0, transition:"opacity .2s", display:"flex", flexDirection:"column", justifyContent:"flex-end", padding:"10px 12px" }}>
                {f.descripcion && <div style={{ color:"#fff", fontSize:12, fontWeight:500, marginBottom:4 }}>{f.descripcion}</div>}
                <div style={{ color:"#ffffff99", fontSize:10 }}>{fmt(f.createdAt)} · {f.carpeta}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Lightbox ── */}
      {fotoActiva && (
        <div style={{ position:"fixed", inset:0, background:"#000000ee", zIndex:2000, display:"flex", alignItems:"center", justifyContent:"center" }}
          onClick={e => { if(e.target===e.currentTarget) setFotoActiva(null); }}>

          {/* Cerrar */}
          <button onClick={() => setFotoActiva(null)}
            style={{ position:"absolute", top:20, right:20, background:"#ffffff22", border:"none", color:"#fff", fontSize:28, cursor:"pointer", borderRadius:"50%", width:44, height:44, display:"flex", alignItems:"center", justifyContent:"center" }}>×</button>

          {/* Anterior */}
          {visible.findIndex(f=>f.id===fotoActiva.id) > 0 && (
            <button onClick={irAnterior}
              style={{ position:"absolute", left:20, background:"#ffffff22", border:"none", color:"#fff", fontSize:28, cursor:"pointer", borderRadius:"50%", width:50, height:50, display:"flex", alignItems:"center", justifyContent:"center" }}>‹</button>
          )}

          {/* Imagen */}
          <div style={{ maxWidth:"88vw", maxHeight:"88vh", display:"flex", flexDirection:"column", alignItems:"center", gap:12 }}>
            <img src={fotoActiva.url} alt={fotoActiva.descripcion||fotoActiva.nombre}
              style={{ maxWidth:"100%", maxHeight:"80vh", objectFit:"contain", borderRadius:8 }}/>
            <div style={{ display:"flex", alignItems:"center", gap:16 }}>
              {fotoActiva.descripcion && (
                <div style={{ color:"#fff", fontSize:14, fontWeight:500 }}>{fotoActiva.descripcion}</div>
              )}
              <div style={{ color:"#ffffff99", fontSize:12 }}>{fmt(fotoActiva.createdAt)} · 📁 {fotoActiva.carpeta}</div>
              {puedSubir && (
                <button onClick={()=>eliminarFoto(fotoActiva.id)}
                  style={{ padding:"5px 12px", border:"1px solid #fca5a5", borderRadius:6, background:"#ef444422", color:"#fca5a5", fontSize:12, cursor:"pointer" }}>
                  🗑 Eliminar
                </button>
              )}
              <a href={fotoActiva.url} download target="_blank" rel="noreferrer"
                style={{ padding:"5px 12px", border:"1px solid #93c5fd", borderRadius:6, background:"#3b82f622", color:"#93c5fd", fontSize:12, textDecoration:"none" }}>
                ⬇ Descargar
              </a>
            </div>
            {/* Counter */}
            <div style={{ color:"#ffffff66", fontSize:12 }}>
              {visible.findIndex(f=>f.id===fotoActiva.id)+1} / {visible.length}
            </div>
          </div>

          {/* Siguiente */}
          {visible.findIndex(f=>f.id===fotoActiva.id) < visible.length-1 && (
            <button onClick={irSiguiente}
              style={{ position:"absolute", right:20, background:"#ffffff22", border:"none", color:"#fff", fontSize:28, cursor:"pointer", borderRadius:"50%", width:50, height:50, display:"flex", alignItems:"center", justifyContent:"center" }}>›</button>
          )}
        </div>
      )}
    </>
  );
}

// ════════════════════════════════════════════════════════════════════
// MÓDULO: Presupuesto
// ════════════════════════════════════════════════════════════════════
const fmtMXN = (n) => new Intl.NumberFormat("es-MX", { style:"currency", currency:"MXN", maximumFractionDigits:0 }).format(n ?? 0);
const pct = (ejercido, total) => total > 0 ? Math.min(100, Math.round((ejercido/total)*100)) : 0;

const CAT_LABEL = { MATERIALES:"Materiales", MANO_DE_OBRA:"Mano de obra", EQUIPO:"Equipo", SUBCONTRATO:"Subcontrato", INDIRECTOS:"Indirectos", IMPREVISTOS:"Imprevistos", OTRO:"Otro" };
const CAT_COLOR = { MATERIALES:"#3b82f6", MANO_DE_OBRA:"#f97316", EQUIPO:"#8b5cf6", SUBCONTRATO:"#10b981", INDIRECTOS:"#f59e0b", IMPREVISTOS:"#ef4444", OTRO:"#64748b" };
const EST_FAC_COLOR = { PENDIENTE:"#f59e0b", PAGADA:"#10b981", CANCELADA:"#94a3b8" };

function Presupuesto({ proyectoId, rol }) {
  const [tab, setTab] = useState("resumen");
  const { data: pres, loading, error, reload } = useApi(() => api.get(`/presupuesto?proyectoId=${proyectoId}`), [proyectoId]);
  const [showModal, setShowModal] = useState(null); // "partida"|"cambio"|"factura"
  const [editItem, setEditItem]   = useState(null);
  const [saving, setSaving]       = useState(false);
  const fileRef = useRef(null);
  const [uploadingFac, setUploadingFac] = useState(null);

  const puedEditar = puede(rol, "editarPresupuesto");
  const [editMonto, setEditMonto]   = useState(false);
  const [montoInput, setMontoInput] = useState("");
  const [savingMonto, setSavingMonto] = useState(false);

  const handleGuardarMonto = async () => {
    const val = parseFloat(montoInput.replace(/[^0-9.-]/g,""));
    if (isNaN(val) || val < 0) return;
    setSavingMonto(true);
    try {
      await api.patch(`/presupuesto/${pres.id}`, { montoManual: val });
      reload(); setEditMonto(false);
    } finally { setSavingMonto(false); }
  };

  const handleNuevaPartida = async (d) => {
    setSaving(true);
    try {
      if (editItem) {
        await api.patch(`/presupuesto/partidas/${editItem.id}`, d);
      } else {
        await api.post(`/presupuesto/${pres.id}/partidas`, d);
      }
      reload(); setShowModal(null); setEditItem(null);
    } finally { setSaving(false); }
  };

  const handleNuevoCambio = async (d) => {
    setSaving(true);
    try {
      if (editItem) {
        await api.patch(`/presupuesto/cambios/${editItem.id}`, {...d, aprobado: d.aprobado==="true"});
      } else {
        await api.post(`/presupuesto/${pres.id}/cambios`, {...d, aprobado: d.aprobado==="true"});
      }
      reload(); setShowModal(null); setEditItem(null);
    } finally { setSaving(false); }
  };

  const handleNuevaFactura = async (d) => {
    setSaving(true);
    try {
      if (editItem) {
        await api.patch(`/presupuesto/facturas/${editItem.id}`, d);
      } else {
        await api.post(`/presupuesto/${pres.id}/facturas`, d);
      }
      reload(); setShowModal(null); setEditItem(null);
    } finally { setSaving(false); }
  };

  const handleUploadFactura = async (e, facturaId) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFac(facturaId);
    try {
      const formData = new FormData();
      formData.append("archivo", file);
      const res = await fetch(`${API_BASE}/presupuesto/facturas/${facturaId}/upload`, {
        method:"POST", headers:{ Authorization:`Bearer ${getToken()}` }, body:formData
      });
      if (!res.ok) throw new Error("Error al subir");
      reload();
    } finally { setUploadingFac(null); if(fileRef.current) fileRef.current.value=""; }
  };

  const eliminarPartida = async (id) => {
    if (!confirm("¿Eliminar partida?")) return;
    await api.delete(`/presupuesto/partidas/${id}`);
    reload();
  };
  const eliminarCambio = async (id) => {
    if (!confirm("¿Eliminar cambio de orden?")) return;
    await api.delete(`/presupuesto/cambios/${id}`);
    reload();
  };
  const eliminarFactura = async (id) => {
    if (!confirm("¿Eliminar factura?")) return;
    await api.delete(`/presupuesto/facturas/${id}`);
    reload();
  };

  if (loading) return <LoadingBox/>;
  if (error)   return <ErrBox msg={error} onRetry={reload}/>;

  const variacion    = (pres?.montoActual ?? 0) - (pres?.montoOriginal ?? 0);
  const pctEjercido  = pct(pres?.montoEjercido, pres?.montoActual);
  const porEjercer   = (pres?.montoActual ?? 0) - (pres?.montoEjercido ?? 0);

  const TABS = [
    { id:"resumen",  label:"📊 Resumen" },
    { id:"partidas", label:"📋 Partidas" },
    { id:"cambios",  label:"🔄 Cambios de Orden" },
    { id:"facturas", label:"🧾 Facturas" },
  ];

  return (
    <>
      {/* Tabs */}
      <div style={{ display:"flex", gap:8, marginBottom:20, flexWrap:"wrap" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={()=>setTab(t.id)}
            style={{ padding:"7px 18px", borderRadius:99, border:`1px solid ${tab===t.id?"#f97316":"#e2e8f0"}`, background:tab===t.id?"#fff7ed":"#fff", color:tab===t.id?"#f97316":"#64748b", fontSize:13, fontWeight:tab===t.id?700:400, cursor:"pointer" }}>
            {t.label}
          </button>
        ))}
        {puedEditar && tab !== "resumen" && (
          <button onClick={()=>{ setShowModal(tab==="partidas"?"partida":tab==="cambios"?"cambio":"factura"); setEditItem(null); }}
            style={{ marginLeft:"auto", padding:"7px 16px", background:"#f97316", color:"#fff", border:"none", borderRadius:8, fontSize:13, fontWeight:600, cursor:"pointer" }}>
            + Nuevo
          </button>
        )}
      </div>

      {/* ── RESUMEN ── */}
      {tab==="resumen" && (
        <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
          {/* KPIs */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14 }}>
            {[
              { label:"Presupuesto original", val:fmtMXN(pres?.montoOriginal), color:"#3b82f6", editable:true },
              { label:"Presupuesto actual",   val:fmtMXN(pres?.montoActual),   color:"#f97316" },
              { label:"Monto ejercido",        val:fmtMXN(pres?.montoEjercido), color:"#10b981" },
              { label:"Por ejercer",           val:fmtMXN(porEjercer),          color:porEjercer<0?"#ef4444":"#64748b" },
            ].map(k => (
              <div key={k.label} style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:"16px 20px" }}>
                <div style={{ color:"#64748b", fontSize:12, marginBottom:6, display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                  {k.label}
                  {k.editable && puedEditar && !editMonto && (
                    <button onClick={()=>{ setEditMonto(true); setMontoInput(String(pres?.montoOriginal??0)); }}
                      style={{ background:"none", border:"none", color:"#94a3b8", fontSize:11, cursor:"pointer", padding:0 }}>✏️ Editar</button>
                  )}
                </div>
                {k.editable && editMonto ? (
                  <div style={{ display:"flex", gap:8, alignItems:"center", marginTop:4 }}>
                    <input type="number" value={montoInput} onChange={e=>setMontoInput(e.target.value)}
                      style={{ flex:1, border:"1px solid #3b82f6", borderRadius:7, padding:"5px 8px", fontSize:16, fontWeight:700, width:"100%", boxSizing:"border-box" }}
                      autoFocus onKeyDown={e=>e.key==="Enter"&&handleGuardarMonto()}/>
                    <button onClick={handleGuardarMonto} disabled={savingMonto}
                      style={{ padding:"5px 10px", background:"#3b82f6", color:"#fff", border:"none", borderRadius:7, fontSize:12, cursor:"pointer", fontWeight:600 }}>
                      {savingMonto?<Spinner size={12}/>:"✓"}
                    </button>
                    <button onClick={()=>setEditMonto(false)}
                      style={{ padding:"5px 10px", background:"#f8fafc", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:7, fontSize:12, cursor:"pointer" }}>✕</button>
                  </div>
                ) : (
                  <div style={{ fontSize:22, fontWeight:800, color:k.color }}>{k.val}</div>
                )}
              </div>
            ))}
          </div>

          {/* Variacion */}
          {variacion !== 0 && (
            <div style={{ background:variacion>0?"#fef2f2":"#f0fdf4", border:`1px solid ${variacion>0?"#fecaca":"#bbf7d0"}`, borderRadius:10, padding:"12px 18px", display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontSize:18 }}>{variacion>0?"⚠️":"✅"}</span>
              <div>
                <div style={{ fontWeight:700, fontSize:13, color:variacion>0?"#ef4444":"#10b981" }}>
                  {variacion>0 ? `Sobrecosto de ${fmtMXN(variacion)}` : `Ahorro de ${fmtMXN(Math.abs(variacion))}`} por cambios de orden aprobados
                </div>
              </div>
            </div>
          )}

          {/* Barra de ejercido */}
          <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:10 }}>
              <span style={{ fontWeight:700, fontSize:14 }}>Avance financiero</span>
              <span style={{ fontWeight:800, fontSize:16, color:pctEjercido>90?"#ef4444":pctEjercido>70?"#f59e0b":"#10b981" }}>{pctEjercido}%</span>
            </div>
            <div style={{ background:"#e5e7eb", borderRadius:99, height:16, overflow:"hidden" }}>
              <div style={{ width:`${pctEjercido}%`, height:"100%", background:pctEjercido>90?"#ef4444":pctEjercido>70?"#f59e0b":"#10b981", borderRadius:99, transition:"width .5s" }}/>
            </div>
            <div style={{ display:"flex", justifyContent:"space-between", marginTop:6, fontSize:11, color:"#94a3b8" }}>
              <span>{fmtMXN(pres?.montoEjercido)} ejercido</span>
              <span>{fmtMXN(pres?.montoActual)} total</span>
            </div>
          </div>

          {/* Resumen por categoría */}
          <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", padding:20 }}>
            <div style={{ fontWeight:700, fontSize:14, marginBottom:14 }}>Desglose por categoría</div>
            {Object.entries(
              (pres?.partidas ?? []).reduce((acc, p) => {
                acc[p.categoria] = (acc[p.categoria]||0) + p.montoPresupuestado;
                return acc;
              }, {})
            ).sort((a,b)=>b[1]-a[1]).map(([cat, monto]) => (
              <div key={cat} style={{ display:"flex", alignItems:"center", gap:12, marginBottom:10 }}>
                <div style={{ width:12, height:12, borderRadius:3, background:CAT_COLOR[cat]||"#64748b", flexShrink:0 }}/>
                <div style={{ flex:1, fontSize:13 }}>{CAT_LABEL[cat]||cat}</div>
                <div style={{ fontSize:13, fontWeight:600 }}>{fmtMXN(monto)}</div>
                <div style={{ width:100 }}>
                  <Avance valor={pct(monto, pres?.montoOriginal)} height={6}/>
                </div>
              </div>
            ))}
            {!(pres?.partidas?.length) && <Empty mensaje="Sin partidas registradas"/>}
          </div>
        </div>
      )}

      {/* ── PARTIDAS ── */}
      {tab==="partidas" && (
        <div style={{ background:"#fff", borderRadius:12, border:"1px solid #e2e8f0", overflow:"hidden" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
            <thead>
              <tr style={{ background:"#f8fafc", borderBottom:"1px solid #e2e8f0" }}>
                {["Categoría","Concepto","Proveedor","Unidad","Cantidad","P. Unitario","Monto Pres.","Acciones"].map(h => (
                  <th key={h} style={{ padding:"10px 14px", textAlign:"left", color:"#64748b", fontWeight:700, fontSize:11, textTransform:"uppercase" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(pres?.partidas ?? []).map((p, i) => (
                <tr key={p.id} style={{ borderBottom:"1px solid #f1f5f9", background:i%2===0?"#fff":"#fafafa" }}>
                  <td style={{ padding:"10px 14px" }}><Badge text={CAT_LABEL[p.categoria]||p.categoria} color={CAT_COLOR[p.categoria]||"#64748b"}/></td>
                  <td style={{ padding:"10px 14px", fontWeight:500 }}>{p.concepto}</td>
                  <td style={{ padding:"10px 14px", color:"#64748b" }}>{p.proveedor||"—"}</td>
                  <td style={{ padding:"10px 14px", color:"#64748b" }}>{p.unidad||"—"}</td>
                  <td style={{ padding:"10px 14px", color:"#64748b" }}>{p.cantidad}</td>
                  <td style={{ padding:"10px 14px" }}>{fmtMXN(p.precioUnitario)}</td>
                  <td style={{ padding:"10px 14px", fontWeight:700 }}>{fmtMXN(p.montoPresupuestado)}</td>
                  <td style={{ padding:"10px 14px" }}>
                    {puedEditar && (
                      <div style={{ display:"flex", gap:6 }}>
                        <button onClick={()=>{ setEditItem(p); setShowModal("partida"); }} style={{ padding:"3px 8px", border:"1px solid #3b82f6", borderRadius:5, background:"#eff6ff", color:"#3b82f6", fontSize:11, cursor:"pointer" }}>✏️</button>
                        <button onClick={()=>eliminarPartida(p.id)} style={{ padding:"3px 8px", border:"1px solid #fca5a5", borderRadius:5, background:"#fef2f2", color:"#ef4444", fontSize:11, cursor:"pointer" }}>🗑</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            {(pres?.partidas ?? []).length > 0 && (
              <tfoot>
                <tr style={{ background:"#f8fafc", borderTop:"2px solid #e2e8f0" }}>
                  <td colSpan={5} style={{ padding:"10px 14px", fontWeight:700, textAlign:"right" }}>TOTAL</td>
                  <td style={{ padding:"10px 14px", fontWeight:800, fontSize:15, color:"#1a2e4a" }}>{fmtMXN(pres?.montoOriginal)}</td>
                  <td/>
                </tr>
              </tfoot>
            )}
          </table>
          {!pres?.partidas?.length && <Empty mensaje="No hay partidas. Agrega la primera."/>}
        </div>
      )}

      {/* ── CAMBIOS DE ORDEN ── */}
      {tab==="cambios" && (
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          {(pres?.cambiosOrden ?? []).map(c => (
            <div key={c.id} style={{ background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"16px 20px", display:"flex", alignItems:"flex-start", gap:14 }}>
              <div style={{ width:48, height:48, borderRadius:10, background:c.monto>=0?"#fef2f2":"#f0fdf4", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, flexShrink:0 }}>
                {c.monto>=0?"📈":"📉"}
              </div>
              <div style={{ flex:1 }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:4 }}>
                  <span style={{ fontWeight:700, color:"#64748b", fontSize:12 }}>{c.numero}</span>
                  <Badge text={c.aprobado?"Aprobado":"Pendiente"} color={c.aprobado?"#10b981":"#f59e0b"}/>
                </div>
                <div style={{ fontSize:13, fontWeight:500, marginBottom:4 }}>{c.descripcion}</div>
                <div style={{ fontSize:12, color:"#94a3b8" }}>{fmt(c.fecha)}</div>
                {c.notas && <div style={{ fontSize:12, color:"#64748b", marginTop:4 }}>{c.notas}</div>}
              </div>
              <div style={{ textAlign:"right", flexShrink:0 }}>
                <div style={{ fontSize:18, fontWeight:800, color:c.monto>=0?"#ef4444":"#10b981" }}>
                  {c.monto>=0?"+":""}{fmtMXN(c.monto)}
                </div>
                {puedEditar && (
                  <div style={{ display:"flex", gap:6, marginTop:8, justifyContent:"flex-end" }}>
                    <button onClick={()=>{ setEditItem(c); setShowModal("cambio"); }} style={{ padding:"3px 8px", border:"1px solid #3b82f6", borderRadius:5, background:"#eff6ff", color:"#3b82f6", fontSize:11, cursor:"pointer" }}>✏️</button>
                    <button onClick={()=>eliminarCambio(c.id)} style={{ padding:"3px 8px", border:"1px solid #fca5a5", borderRadius:5, background:"#fef2f2", color:"#ef4444", fontSize:11, cursor:"pointer" }}>🗑</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {!pres?.cambiosOrden?.length && <Empty mensaje="No hay cambios de orden registrados."/>}

          {/* Resumen cambios */}
          {(pres?.cambiosOrden?.length ?? 0) > 0 && (
            <div style={{ background:"#f8fafc", borderRadius:10, border:"1px solid #e2e8f0", padding:"12px 18px", display:"flex", gap:24, justifyContent:"flex-end" }}>
              <div style={{ fontSize:13, color:"#64748b" }}>Aprobados: <b style={{ color:"#10b981" }}>{(pres?.cambiosOrden??[]).filter(c=>c.aprobado).length}</b></div>
              <div style={{ fontSize:13, color:"#64748b" }}>Pendientes: <b style={{ color:"#f59e0b" }}>{(pres?.cambiosOrden??[]).filter(c=>!c.aprobado).length}</b></div>
              <div style={{ fontSize:13, color:"#64748b" }}>Impacto aprobado: <b style={{ color:variacion>=0?"#ef4444":"#10b981" }}>{variacion>=0?"+":""}{fmtMXN(variacion)}</b></div>
            </div>
          )}
        </div>
      )}

      {/* ── FACTURAS ── */}
      {tab==="facturas" && (
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          <input ref={fileRef} type="file" style={{ display:"none" }} accept=".pdf,.jpg,.png,.xml"
            onChange={e => uploadingFac && handleUploadFactura(e, uploadingFac)}/>

          {(pres?.facturas ?? []).map((f, i) => (
            <div key={f.id} style={{ background:"#fff", borderRadius:10, border:"1px solid #e2e8f0", padding:"14px 18px", display:"flex", alignItems:"center", gap:14 }}>
              <div style={{ width:44, height:44, borderRadius:8, background:(EST_FAC_COLOR[f.estado]||"#64748b")+"22", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, flexShrink:0 }}>🧾</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
                  <span style={{ fontSize:13, fontWeight:600 }}>{f.proveedor}</span>
                  {f.numero && <span style={{ fontSize:11, color:"#94a3b8" }}>#{f.numero}</span>}
                  <Badge text={f.estado} color={EST_FAC_COLOR[f.estado]||"#64748b"}/>
                </div>
                <div style={{ fontSize:12, color:"#64748b" }}>{f.concepto}</div>
                <div style={{ fontSize:11, color:"#94a3b8", marginTop:2 }}>
                  {fmt(f.fecha)} {f.partida && `· ${f.partida.concepto}`}
                </div>
              </div>
              <div style={{ fontWeight:800, fontSize:16, color:"#1a2e4a", flexShrink:0 }}>{fmtMXN(f.monto)}</div>
              {puedEditar && (
                <div style={{ display:"flex", gap:6, flexShrink:0 }}>
                  <button onClick={()=>{ setUploadingFac(f.id); fileRef.current?.click(); }} disabled={!!uploadingFac}
                    style={{ padding:"4px 8px", border:"1px solid #e2e8f0", borderRadius:5, background:"#f8fafc", color:"#64748b", fontSize:11, cursor:"pointer" }} title="Adjuntar PDF">
                    {uploadingFac===f.id ? <Spinner size={12}/> : "📎"}
                  </button>
                  {f.url && <a href={f.url} target="_blank" rel="noreferrer" style={{ padding:"4px 8px", border:"1px solid #3b82f6", borderRadius:5, background:"#eff6ff", color:"#3b82f6", fontSize:11, textDecoration:"none" }}>⬇</a>}
                  <button onClick={()=>{ setEditItem(f); setShowModal("factura"); }} style={{ padding:"4px 8px", border:"1px solid #3b82f6", borderRadius:5, background:"#eff6ff", color:"#3b82f6", fontSize:11, cursor:"pointer" }}>✏️</button>
                  <button onClick={()=>eliminarFactura(f.id)} style={{ padding:"4px 8px", border:"1px solid #fca5a5", borderRadius:5, background:"#fef2f2", color:"#ef4444", fontSize:11, cursor:"pointer" }}>🗑</button>
                </div>
              )}
            </div>
          ))}
          {!pres?.facturas?.length && <Empty mensaje="No hay facturas registradas."/>}

          {/* Resumen facturas */}
          {(pres?.facturas?.length ?? 0) > 0 && (
            <div style={{ background:"#f8fafc", borderRadius:10, border:"1px solid #e2e8f0", padding:"12px 18px", display:"flex", gap:24, justifyContent:"flex-end" }}>
              <div style={{ fontSize:13, color:"#64748b" }}>Pagadas: <b style={{ color:"#10b981" }}>{fmtMXN((pres?.facturas??[]).filter(f=>f.estado==="PAGADA").reduce((s,f)=>s+f.monto,0))}</b></div>
              <div style={{ fontSize:13, color:"#64748b" }}>Pendientes: <b style={{ color:"#f59e0b" }}>{fmtMXN((pres?.facturas??[]).filter(f=>f.estado==="PENDIENTE").reduce((s,f)=>s+f.monto,0))}</b></div>
            </div>
          )}
        </div>
      )}

      {/* ── Modales ── */}
      {showModal==="partida" && (
        <FormModal titulo={editItem?"Editar partida":"Nueva partida"}
          campos={[
            { key:"categoria",      label:"Categoría",      type:"select", opts:Object.entries(CAT_LABEL).map(([val,label])=>({val,label})), req:true },
            { key:"concepto",       label:"Concepto",        type:"text",   req:true },
            { key:"proveedor",      label:"Proveedor",       type:"text",   req:false },
            { key:"unidad",         label:"Unidad",          type:"text",   req:false },
            { key:"cantidad",       label:"Cantidad",        type:"number", req:true },
            { key:"precioUnitario", label:"Precio unitario", type:"number", req:true },
            { key:"notas",          label:"Notas",           type:"textarea", req:false },
          ]}
          initialValues={editItem ? {
            categoria: editItem.categoria, concepto: editItem.concepto,
            proveedor: editItem.proveedor||"",
            unidad: editItem.unidad||"", cantidad: editItem.cantidad,
            precioUnitario: editItem.precioUnitario, notas: editItem.notas||""
          } : {}}
          onSave={handleNuevaPartida} onClose={()=>{ setShowModal(null); setEditItem(null); }}
        />
      )}
      {showModal==="cambio" && (
        <FormModal titulo={editItem?"Editar cambio de orden":"Nuevo cambio de orden"}
          campos={[
            { key:"descripcion", label:"Descripción", type:"text",   req:true },
            { key:"monto",       label:"Monto (+ aumento / - reducción)", type:"number", req:true },
            { key:"fecha",       label:"Fecha",        type:"date",   req:false },
            { key:"aprobado",    label:"Estado",       type:"select", opts:[{val:"true",label:"Aprobado"},{val:"false",label:"Pendiente"}], req:true },
            { key:"notas",       label:"Notas",        type:"textarea", req:false },
          ]}
          initialValues={editItem ? {
            descripcion: editItem.descripcion, monto: editItem.monto,
            fecha: editItem.fecha?.split("T")[0]||"",
            aprobado: String(editItem.aprobado), notas: editItem.notas||""
          } : {}}
          onSave={handleNuevoCambio} onClose={()=>{ setShowModal(null); setEditItem(null); }}
        />
      )}
      {showModal==="factura" && (
        <FormModal titulo={editItem?"Editar factura":"Nueva factura"}
          campos={[
            { key:"proveedor", label:"Proveedor",  type:"text",   req:true },
            { key:"numero",    label:"N° factura", type:"text",   req:false },
            { key:"concepto",  label:"Concepto",   type:"text",   req:true },
            { key:"monto",     label:"Monto",      type:"number", req:true },
            { key:"fecha",     label:"Fecha",      type:"date",   req:false },
            { key:"estado",    label:"Estado",     type:"select", opts:[{val:"PENDIENTE",label:"Pendiente"},{val:"PAGADA",label:"Pagada"},{val:"CANCELADA",label:"Cancelada"}], req:true },
            { key:"notas",     label:"Notas",      type:"textarea", req:false },
          ]}
          initialValues={editItem ? {
            proveedor: editItem.proveedor, numero: editItem.numero||"",
            concepto: editItem.concepto, monto: editItem.monto,
            fecha: editItem.fecha?.split("T")[0]||"", estado: editItem.estado, notas: editItem.notas||""
          } : {}}
          onSave={handleNuevaFactura} onClose={()=>{ setShowModal(null); setEditItem(null); }}
        />
      )}
    </>
  );
}

// ── Generic Form Modal ────────────────────────────────────────────────────────
function FormModal({ titulo, campos, onSave, onClose, extraError="", initialValues={} }) {
  const [form, setForm]     = useState(Object.fromEntries(campos.map(c=>[c.key, initialValues[c.key] ?? ""])));
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState("");

  const handleSave = async () => {
    setSaving(true); setErr("");
    try { await onSave(form); } catch(e) { setErr(e.message); setSaving(false); }
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"#0008", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
      <div style={{ background:"#fff", borderRadius:16, padding:28, width:460, maxHeight:"90vh", overflow:"auto", boxShadow:"0 20px 60px #0004" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <div style={{ fontSize:16, fontWeight:700 }}>{titulo}</div>
          <button onClick={onClose} style={{ background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#94a3b8" }}>×</button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          {campos.map(c=>(
            <div key={c.key}>
              <label style={{ display:"block", fontSize:12, fontWeight:600, color:"#64748b", marginBottom:4 }}>{c.label}{c.req&&<span style={{ color:"#ef4444" }}> *</span>}</label>
              {c.type==="select"?(
                <select value={form[c.key]} onChange={e=>setForm(p=>({...p,[c.key]:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, background:"#fff" }}>
                  <option value="">Seleccionar...</option>
                  {c.opts.map(o=><option key={o.val??o} value={o.val??o}>{o.label??o}</option>)}
                </select>
              ):c.type==="textarea"?(
                <textarea value={form[c.key]} onChange={e=>setForm(p=>({...p,[c.key]:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, minHeight:80, resize:"vertical", boxSizing:"border-box" }}/>
              ):(
                <input type={c.type} value={form[c.key]} onChange={e=>setForm(p=>({...p,[c.key]:e.target.value}))} style={{ width:"100%", border:"1px solid #e2e8f0", borderRadius:8, padding:"7px 10px", fontSize:13, boxSizing:"border-box" }}/>
              )}
            </div>
          ))}
          {(err||extraError)&&<div style={{ color:"#ef4444", fontSize:12, background:"#fef2f2", border:"1px solid #fecaca", borderRadius:8, padding:"8px 12px" }}>{err||extraError}</div>}
        </div>
        <div style={{ display:"flex", gap:10, marginTop:22 }}>
          <button onClick={handleSave} disabled={saving} style={{ flex:1, padding:"9px 0", background:"#f97316", color:"#fff", border:"none", borderRadius:10, fontSize:14, fontWeight:700, cursor:saving?"not-allowed":"pointer", opacity:saving?.7:1, display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            {saving?<><Spinner size={14}/> Guardando...</>:"Guardar"}
          </button>
          <button onClick={onClose} style={{ flex:1, padding:"9px 0", background:"#fff", color:"#64748b", border:"1px solid #e2e8f0", borderRadius:10, fontSize:14, cursor:"pointer" }}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

// ── Campos de formularios ─────────────────────────────────────────────────────
const ROLES_OPTS = ["ADMIN","SUPERINTENDENTE","RESIDENTE","CONTRATISTA","CLIENTE"].map(r=>({val:r,label:r}));
const CAMPOS_USUARIO = [
  { key:"nombre",    label:"Nombre",         type:"text",     req:true  },
  { key:"apellido",  label:"Apellido",        type:"text",     req:true  },
  { key:"correo",    label:"Correo",          type:"email",    req:true  },
  { key:"password",  label:"Contraseña",      type:"password", req:true  },
  { key:"rol",       label:"Rol",             type:"select",   req:true, opts:ROLES_OPTS },
  { key:"empresa",   label:"Empresa",         type:"text",     req:false },
  { key:"telefono",  label:"Teléfono",        type:"text",     req:false },
];
const CAMPOS_PROYECTO = [
  { key:"nombre",      label:"Nombre del proyecto", type:"text",   req:true  },
  { key:"cliente",     label:"Cliente",              type:"text",   req:true  },
  { key:"ubicacion",   label:"Ubicación",            type:"text",   req:false },
  { key:"inicio",      label:"Fecha inicio",          type:"date",   req:true  },
  { key:"fin",         label:"Fecha fin estimada",    type:"date",   req:true  },
  { key:"presupuesto", label:"Presupuesto (MXN)",     type:"number", req:false },
  { key:"descripcion", label:"Descripción",           type:"textarea", req:false },
];
const CAMPOS_ACTIVIDAD = [
  { key:"nombre",  label:"Nombre de actividad", type:"text",   req:true  },
  { key:"inicio",  label:"Fecha inicio",         type:"date",   req:true  },
  { key:"fin",     label:"Fecha fin",             type:"date",   req:true  },
  { key:"avance",  label:"Avance (%)",            type:"number", req:false },
];
const CAMPOS_TAREA = [
  { key:"titulo",      label:"Título",           type:"text",     req:true  },
  { key:"descripcion", label:"Descripción",      type:"textarea", req:false },
  { key:"prioridad",   label:"Prioridad",        type:"select", opts:[{val:"ALTA",label:"Alta"},{val:"MEDIA",label:"Media"},{val:"BAJA",label:"Baja"}], req:true },
  { key:"estado",      label:"Estado inicial",   type:"select", opts:[{val:"PENDIENTE",label:"Pendiente"},{val:"EN_PROGRESO",label:"En progreso"}], req:true },
  { key:"vence",       label:"Fecha de venc.",   type:"date",     req:false },
];
const CAMPOS_REPORTE = [
  { key:"tipo",         label:"Tipo",           type:"select", opts:Object.entries(TIPO_LABEL).map(([val,label])=>({val,label})), req:true },
  { key:"descripcion",  label:"Descripción",    type:"textarea", req:true  },
  { key:"trabajadores", label:"N° trabajadores",type:"number",   req:false },
  { key:"maquinaria",   label:"N° maquinaria",  type:"number",   req:false },
];
const CAMPOS_DOC = [
  { key:"nombre",  label:"Nombre",    type:"text",   req:true  },
  { key:"tipo",    label:"Tipo",      type:"select", opts:["PDF","DOCX","XLSX","DWG","Otro"], req:true },
  { key:"carpeta", label:"Carpeta",   type:"text",   req:true  },
  { key:"url",     label:"URL (opcional)", type:"url", req:false },
];
const CAMPOS_PLANO = [
  { key:"nombre",     label:"Nombre",      type:"text",   req:true  },
  { key:"disciplina", label:"Disciplina",  type:"select", opts:["Arquitectura","Estructural","Hidrosanitaria","Eléctrica","Obra Civil"], req:true },
  { key:"revision",   label:"Revisión",    type:"text",   req:false },
  { key:"url",        label:"URL (opcional)", type:"url", req:false },
];
const CAMPOS_RFI = [
  { key:"asunto",      label:"Asunto",       type:"text",     req:true  },
  { key:"descripcion", label:"Descripción",  type:"textarea", req:false },
  { key:"prioridad",   label:"Prioridad",    type:"select", opts:[{val:"ALTA",label:"Alta"},{val:"MEDIA",label:"Media"},{val:"BAJA",label:"Baja"}], req:true },
  { key:"vence",       label:"Fecha límite", type:"date",     req:false },
];
const CAMPOS_REUNION = [
  { key:"titulo",        label:"Título",         type:"text", req:true  },
  { key:"fecha",         label:"Fecha",           type:"date", req:true  },
  { key:"hora",          label:"Hora",            type:"time", req:false },
  { key:"lugar",         label:"Lugar",           type:"text", req:false },
  { key:"participantes", label:"Participantes (separados por coma)", type:"text", req:false },
];

// ── Root ──────────────────────────────────────────────────────────────────────
export default function Root() {
  return (
    <AuthProvider>
      <AppContent/>
    </AuthProvider>
  );
}
function AppContent() {
  const { usuario, loading } = useAuth();
  if (loading) return (
    <div style={{ minHeight:"100vh", background:"#0f172a", display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <Spinner size={36}/>
    </div>
  );
  return usuario ? <AppShell/> : <LoginScreen/>;
}
