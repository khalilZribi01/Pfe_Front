import { useEffect, useMemo, useState } from "react";
import {
  Box, Card, CardContent, Grid, Typography,
  TextField, Button, LinearProgress, Alert, Table,
  TableHead, TableRow, TableCell, TableBody
} from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import ArrowDropUpRoundedIcon from "@mui/icons-material/ArrowDropUpRounded";
import ArrowDropDownRoundedIcon from "@mui/icons-material/ArrowDropDownRounded";
import dayjs from "dayjs";
import axios from "axios";
import {
  PieChart, Pie, Cell, Legend, Tooltip, ResponsiveContainer
} from "recharts";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

/* =================== PALETTE & LABELS =================== */
const STATE_COLORS = {
  done:        "#2e7d32",
  cancel:      "#e53935",
  draft:       "#6d6d6d",
  in_progress: "#0288d1",
  unknown:     "#bdbdbd"
};
const PRETTY = (s) => {
  const m = {
    done: "Terminé", cancel: "Annulé", draft: "Brouillon",
    in_progress: "En cours", unknown: "Inconnu"
  };
  return m[s] || s;
};

/* ---------- Couleurs 5 états SLA ---------- */
const SLA_COLORS_EXT = {
  OK:         "#2e7d32",
  DELAY:      "#e53935",
  NA_BOTH:    "#9e9e9e",
  NA_CREATION:"#bdbdbd",
  NA_START:   "#cfd8dc",
};

/* ===== helpers dates & tri ===== */
const toTime = (v) => (v ? dayjs(v).valueOf() : 0);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const dirMul = (dir) => (dir === "asc" ? 1 : -1);
const SortHeader = ({ label, active, dir="asc" }) => (
  <Box sx={{ display:"inline-flex", alignItems:"center", gap:0.25 }}>
    <span>{label}</span>
    {active ? (dir==="asc" ? <ArrowDropUpRoundedIcon/> : <ArrowDropDownRoundedIcon/>) : null}
  </Box>
);

/* =================== COMPOSANT =================== */
export default function KpiPrestationsParEtat() {
  const [from, setFrom] = useState(dayjs().startOf("year").format("YYYY-MM-DD"));
  const [to, setTo]     = useState(dayjs().add(1,"day").format("YYYY-MM-DD"));

  // widget 1 (répartition par état)
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);

  // tri tableau widget 1
  const [stateSort, setStateSort] = useState({ key: "value", dir: "desc" });
  const toggleStateSort = (key) =>
    setStateSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  // widget 2 (prestations-sla) — résumé 5 états
  const [slaDays, setSlaDays] = useState(5);
  const [slaRows, setSlaRows] = useState([]);
  const [slaSummary, setSlaSummary] = useState({
    ok:0, late:0, na_both:0, na_creation:0, na_start:0,
    calculables:0, total:0, pctOk:0, pctLate:0
  });

  // tri tableau SLA
  const [slaSort, setSlaSort] = useState({ key: "date_depart", dir: "desc" });
  const toggleSlaSort = (key) =>
    setSlaSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const [loading, setLoading] = useState(false);
  const [loadingSla, setLoadingSla] = useState(false);
  const [err, setErr] = useState("");
  const [errSla, setErrSla] = useState("");

  const toISO = (v) => dayjs(v, ["YYYY-MM-DD","DD/MM/YYYY"]).format("YYYY-MM-DD");

  /* ----------------- Fetch #1: Répartition par état ----------------- */
  const fetchData = async () => {
    setLoading(true); setErr("");
    try {
      const r = await axios.get(`${API_BASE}/kpi/prestations-by-state`, {
        params: { from: toISO(from), to: toISO(to) }
      });
      setRows(r.data?.rows || []);
      setTotal(r.data?.total || 0);
    } catch (e) {
      setErr(e?.response?.data?.message || e.message);
    } finally { setLoading(false); }
  };

  /* ----------------- Fetch #2: KPI Prestations SLA ----------------- */
  const fetchSla = async () => {
    setLoadingSla(true); setErrSla("");
    try {
      const r = await axios.get(`${API_BASE}/dossier/kpi/prestations-sla`, {
        params: { from: toISO(from), to: toISO(to), days: slaDays }
      });
      setSlaRows(r.data?.rows || []);
      setSlaSummary(
        r.data?.summary || {
          ok:0, late:0, na_both:0, na_creation:0, na_start:0,
          calculables:0, total:0, pctOk:0, pctLate:0
        }
      );
    } catch (e) {
      setErrSla(e?.response?.data?.message || e.message);
    } finally { setLoadingSla(false); }
  };

  useEffect(() => { fetchData(); fetchSla(); }, []); // initial

  /* ----------------- Donut #1 (répartition par état) ----------------- */
  const chartData = useMemo(() => {
    const sorted = [...rows].sort((a,b)=>b.count-a.count);
    return sorted.map(r => ({
      name: PRETTY(r.state),
      value: Number(r.count || 0),
      pct: Number(r.pct || 0),
      rawState: r.state
    }));
  }, [rows]);

  const stateTableData = useMemo(() => {
    const base = chartData.slice();
    const { key, dir } = stateSort;
    const getter = {
      name:  (x) => String(x.name || ""),
      value: (x) => Number(x.value || 0),
      pct:   (x) => Number(x.pct || 0),
    }[key] || ((x) => Number(x.value || 0));
    const m = dirMul(dir);
    return base.sort((a,b) => m * cmp(getter(a), getter(b)));
  }, [chartData, stateSort]);

  const centerLabel = useMemo(() => {
    if (!total) return "0";
    const top = chartData[0];
    return `${total} • ${top?.name || "—"} ${top?.pct ?? 0}%`;
  }, [chartData, total]);

  /* ----------------- Donut #2 (prestations-sla) : 5 états ----------------- */
  const ok          = Number(slaSummary.ok || 0);
  const late        = Number(slaSummary.late || 0);
  const naBoth      = Number(slaSummary.na_both || 0);
  const naCreation  = Number(slaSummary.na_creation || 0);
  const naStart     = Number(slaSummary.na_start || 0);
  const calculables = ok + late;

  const pctOkLocal   = calculables ? Math.round((ok   / calculables) * 100) : 0;
  const pctLateLocal = calculables ? Math.round((late / calculables) * 100) : 0;

  const slaChartData = [
    { key: "OK",          name: "Dans le délai",                      value: ok,         pct: pctOkLocal },
    { key: "DELAY",       name: "Dépassé",                            value: late,       pct: pctLateLocal },
    { key: "NA_BOTH",     name: "Non calculable (dates manquantes)",  value: naBoth,     pct: 0 },
    { key: "NA_CREATION", name: "Non calculable (création manquante)", value: naCreation, pct: 0 },
    { key: "NA_START",    name: "Non calculable (début manquant)",     value: naStart,    pct: 0 },
  ].filter(d => d.value > 0);

  const slaCenterLabel = `${slaSummary.total || 0} • OK ${pctOkLocal}%`;

  /* ----------------- Tri tableau SLA (par date) ----------------- */
  const slaRowsSorted = useMemo(() => {
    const enriched = slaRows.map(r => ({
      ...r,
      _date_creation: r.date_creation || r.created_at || null,
      _date_depart:   r.date || r.date_start_prevue || r.date_prevue || null,
    }));

    const { key, dir } = slaSort;
    const getter = {
      date_creation: (x) => toTime(x._date_creation),
      date_depart:   (x) => toTime(x._date_depart),
      days_to_start: (x) => Number.isFinite(x.days_to_start) ? x.days_to_start : Number.NEGATIVE_INFINITY,
      nom_projet:    (x) => String(x.nom_projet || ""),
    }[key] || ((x) => toTime(x._date_depart));

    const m = dirMul(dir);
    return enriched.slice().sort((a,b) => m * cmp(getter(a), getter(b)));
  }, [slaRows, slaSort]);

  const slaRowColor = (r) => SLA_COLORS_EXT[r.sla_code?.toUpperCase?.() || ""] ||
    (String(r.sla_status||'').startsWith('Dans') ? SLA_COLORS_EXT.OK :
     String(r.sla_status||'').startsWith('Dépassé') ? SLA_COLORS_EXT.DELAY : SLA_COLORS_EXT.NA_START);

  return (
    <Box>
      {/* =================== WIDGET 1 : Répartition par état =================== */}
      <Card elevation={0} sx={{ border: "1px solid", borderColor: "divider", mb: 2 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md="auto">
              <Typography variant="h6" fontWeight={800}>Répartition par état</Typography>
              <Typography variant="body2" color="text.secondary">
                {total} prestations
              </Typography>
            </Grid>
            <Grid item xs />
            <Grid item xs={12} md={2.5}>
              <TextField type="date" size="small" fullWidth label="Du" value={from} onChange={(e)=>setFrom(e.target.value)}/>
            </Grid>
            <Grid item xs={12} md={2.5}>
              <TextField type="date" size="small" fullWidth label="Au" value={to} onChange={(e)=>setTo(e.target.value)}/>
            </Grid>
            <Grid item xs={12} md="auto">
              <Button variant="contained" size="small" startIcon={<PlayArrowIcon/>} onClick={fetchData} sx={{ minWidth: 140 }}>
                Actualiser
              </Button>
            </Grid>
          </Grid>

          {loading ? (
            <Box mt={2}><LinearProgress/></Box>
          ) : err ? (
            <Box mt={2}><Alert severity="error">{err}</Alert></Box>
          ) : (
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} md={7}>
                <Box sx={{ height: 330 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={80}
                        outerRadius={120}
                        paddingAngle={2}
                        label={(e)=>`${e.name} ${e.pct}%`}
                      >
                        {chartData.map((d, i) => (
                          <Cell key={i} fill={STATE_COLORS[d.rawState] || "#90caf9"} />
                        ))}
                      </Pie>
                      <Legend />
                      <Tooltip formatter={(v, n, p)=>[`${v} (${p.payload.pct}%)`, p.payload.name]}/>
                    </PieChart>
                  </ResponsiveContainer>
                </Box>
                <Box sx={{ position:"relative", top:"-210px", textAlign:"center", pointerEvents:"none" }}>
                  <Typography variant="subtitle1" fontWeight={700}>{centerLabel}</Typography>
                </Box>
              </Grid>

              <Grid item xs={12} md={5}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ cursor:"pointer" }} onClick={()=>toggleStateSort("name")}>
                        <SortHeader label="État" active={stateSort.key==="name"} dir={stateSort.dir}/>
                      </TableCell>
                      <TableCell align="right" sx={{ cursor:"pointer" }} onClick={()=>toggleStateSort("value")}>
                        <SortHeader label="Nb" active={stateSort.key==="value"} dir={stateSort.dir}/>
                      </TableCell>
                      <TableCell align="right" sx={{ cursor:"pointer" }} onClick={()=>toggleStateSort("pct")}>
                        <SortHeader label="%" active={stateSort.key==="pct"} dir={stateSort.dir}/>
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stateTableData.map((r)=>(
                      <TableRow key={r.rawState}>
                        <TableCell>
                          <Box sx={{ display:"inline-block", width:10, height:10, bgcolor: STATE_COLORS[r.rawState] || "#90caf9", borderRadius:0.5, mr:1 }}/>
                          {r.name}
                        </TableCell>
                        <TableCell align="right">{r.value}</TableCell>
                        <TableCell align="right">{r.pct}%</TableCell>
                      </TableRow>
                    ))}
                    {stateTableData.length===0 && (
                      <TableRow><TableCell colSpan={3}>Aucune donnée</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </Grid>
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* =================== WIDGET 2 : KPI Prestations SLA =================== */}
      <Card elevation={0} sx={{ border: "1px solid", borderColor: "divider" }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md="auto">
              <Typography variant="h6" fontWeight={800}>Respect des délais (Prestations)</Typography>
              <Typography variant="body2" color="text.secondary">
                {slaSummary.total} prestations • SLA = {slaDays} jours
              </Typography>
            </Grid>
            <Grid item xs />
            <Grid item xs={12} md={2.5}>
              <TextField type="date" size="small" fullWidth label="Du" value={from} onChange={(e)=>setFrom(e.target.value)}/>
            </Grid>
            <Grid item xs={12} md={2.5}>
              <TextField type="date" size="small" fullWidth label="Au" value={to} onChange={(e)=>setTo(e.target.value)}/>
            </Grid>
            <Grid item xs={12} md={2}>
              <TextField type="number" size="small" fullWidth label="SLA (jours)" inputProps={{ min: 0 }}
                         value={slaDays} onChange={(e)=>setSlaDays(Math.max(0, parseInt(e.target.value || "0", 10)))}/>
            </Grid>
            <Grid item xs={12} md="auto">
              <Button variant="contained" size="small" startIcon={<PlayArrowIcon/>} onClick={fetchSla} sx={{ minWidth: 160 }}>
                Actualiser SLA
              </Button>
            </Grid>
          </Grid>

          {loadingSla ? (
            <Box mt={2}><LinearProgress/></Box>
          ) : errSla ? (
            <Box mt={2}><Alert severity="error">{errSla}</Alert></Box>
          ) : (
            <Grid container spacing={2} sx={{ mt: 1 }}>
              {/* Donut SLA 5 états */}
              <Grid item xs={12} md={7}>
                <Box sx={{ height: 330 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={slaChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={80}
                        outerRadius={120}
                        paddingAngle={2}
                        label={(e)=>`${e.name}${e.pct ? ` ${e.pct}%` : ""}`}
                      >
                        {slaChartData.map((d, i) => (
                          <Cell key={i} fill={SLA_COLORS_EXT[d.key] || "#90caf9"} />
                        ))}
                      </Pie>
                      <Legend />
                      <Tooltip formatter={(v, n, p)=>[`${v}${p.payload.pct ? ` (${p.payload.pct}%)` : ""}`, p.payload.name]}/>
                    </PieChart>
                  </ResponsiveContainer>
                </Box>
                <Box sx={{ position:"relative", top:"-210px", textAlign:"center", pointerEvents:"none" }}>
                  <Typography variant="subtitle1" fontWeight={700}>{slaCenterLabel}</Typography>
                </Box>
              </Grid>

              {/* Tableau détaillé SLA (tri par dates) */}
              <Grid item xs={12} md={5}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ cursor:"pointer" }} onClick={()=>toggleSlaSort("nom_projet")}>
                        <SortHeader label="Projet" active={slaSort.key==="nom_projet"} dir={slaSort.dir}/>
                      </TableCell>
                      <TableCell align="right" sx={{ cursor:"pointer" }} onClick={()=>toggleSlaSort("days_to_start")}>
                        <SortHeader label="Jours" active={slaSort.key==="days_to_start"} dir={slaSort.dir}/>
                      </TableCell>
                      <TableCell sx={{ cursor:"pointer" }} onClick={()=>toggleSlaSort("date_creation")}>
                        <SortHeader label="Date création" active={slaSort.key==="date_creation"} dir={slaSort.dir}/>
                      </TableCell>
                      <TableCell sx={{ cursor:"pointer" }} onClick={()=>toggleSlaSort("date_depart")}>
                        <SortHeader label="Date départ (réelle/prévue)" active={slaSort.key==="date_depart"} dir={slaSort.dir}/>
                      </TableCell>
                      <TableCell>Statut</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {slaRowsSorted.slice(0, 12).map((r) => (
                      <TableRow key={r.id}>
                        <TableCell title={r.nom_projet || ""}>
                          {r.num_prestation ? `[${r.num_prestation}] ` : ""}{r.nom_projet || "—"}
                        </TableCell>
                        <TableCell align="right">
                          {Number.isFinite(r.days_to_start) ? r.days_to_start : "—"}
                        </TableCell>
                        <TableCell>
                          {r._date_creation ? dayjs(r._date_creation).format("DD/MM/YYYY") : "—"}
                        </TableCell>
                        <TableCell>
                          {r._date_depart ? dayjs(r._date_depart).format("DD/MM/YYYY") : "—"}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display:"inline-block", width:10, height:10, bgcolor: slaRowColor(r), borderRadius:0.5, mr:1 }} />
                          {r.sla_status || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                    {slaRowsSorted.length === 0 && (
                      <TableRow><TableCell colSpan={5}>Aucune donnée</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </Grid>
            </Grid>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
