import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Stack,
  Chip,
  Divider,
  IconButton,
  TextField,
  Tooltip as MuiTooltip,
} from "@mui/material";
import Pagination from "@mui/material/Pagination";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import ArrowDropUpRoundedIcon from "@mui/icons-material/ArrowDropUpRounded";
import ArrowDropDownRoundedIcon from "@mui/icons-material/ArrowDropDownRounded";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  Tooltip,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";

/* ------------------------------------------------------------------ */

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

const CardShell = ({ children, ...props }) => (
  <Card
    elevation={0}
    sx={{ border: "1px solid", borderColor: "divider", bgcolor: "background.paper" }}
    {...props}
  >
    <CardContent sx={{ p: 2.25 }}>{children}</CardContent>
  </Card>
);

const Stat = ({ label, value, color = "default" }) => (
  <Chip
    label={
      <span>
        <b>{value}</b> {label}
      </span>
    }
    size="small"
    color={color}
    sx={{ mr: 1 }}
  />
);

const COLORS_OK = ["#2e7d32", "#e0e0e0"]; // ok / reste
const COLORS_BAD = ["#d32f2f", "#cfd8dc"]; // dépassé / reste

function aggregateStatus(rows = []) {
  const agg = rows.reduce(
    (acc, r) => {
      const s = String(r.sla_status || "").toLowerCase();
      if (s.startsWith("dans le délai")) acc.ok += 1;
      else if (s.startsWith("dépassé")) acc.late += 1;
      else acc.na += 1;
      return acc;
    },
    { ok: 0, late: 0, na: 0 }
  );
  const total = agg.ok + agg.late + agg.na;
  const pctOk = total ? Math.round((agg.ok / total) * 100) : 0;
  const pctLate = total ? Math.round((agg.late / total) * 100) : 0;
  return { ...agg, total, pctOk, pctLate };
}

function useFetch(url, deps = []) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const rows = await resp.json();
        if (!cancelled) setData(Array.isArray(rows) ? rows : rows?.rows || []);
      } catch (e) {
        if (!cancelled) setError(e.message || "Erreur réseau");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, loading, error, refetch: () => {} };
}

/* ---- helpers tri ---- */
const toTime = (v) => (v ? new Date(v).getTime() : Number.NEGATIVE_INFINITY);
const dirMul = (dir) => (dir === "asc" ? 1 : -1);

const SortHeader = ({ label, active, dir = "asc" }) => (
  <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
    <span>{label}</span>
    {active ? (dir === "asc" ? <ArrowDropUpRoundedIcon /> : <ArrowDropDownRoundedIcon />) : null}
  </Box>
);

function SectionHeader({ icon, title, subtitle, onRefresh, right }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
      <Box
        sx={{
          width: 36,
          height: 36,
          borderRadius: "50%",
          bgcolor: "primary.light",
          color: "primary.main",
          display: "grid",
          placeItems: "center",
        }}
      >
        {icon}
      </Box>
      <Box>
        <Typography variant="subtitle2" color="text.secondary">
          {subtitle}
        </Typography>
        <Typography variant="h6" fontWeight={800}>
          {title}
        </Typography>
      </Box>
      <Box sx={{ flex: 1 }} />
      {right}
      <MuiTooltip title="Rafraîchir">
        <IconButton size="small" onClick={onRefresh}>
          <RefreshRoundedIcon />
        </IconButton>
      </MuiTooltip>
    </Stack>
  );
}

/* ================================================================== */

export default function SLAKPIDashboard() {
  // Seuils SLA
  const [invoiceDays, setInvoiceDays] = useState(10);
  const [quoteDays, setQuoteDays] = useState(3);

  // Pagination
  const PAGE_SIZE = 10;
  const [lateInvPage, setLateInvPage] = useState(1);
  const [lateQuoPage, setLateQuoPage] = useState(1);

  // Tri (➡️ maintenant **dans** le composant)
  const [invSort, setInvSort] = useState({ key: "date_invoice", dir: "desc" });
  const toggleInvSort = (key) =>
    setInvSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const [quoSort, setQuoSort] = useState({ key: "date_devis", dir: "desc" });
  const toggleQuoSort = (key) =>
    setQuoSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  // Data
  const invoicesUrl = `${API_BASE}/dossier/kpi/invoices-sla?days=${invoiceDays}`;
  const quotesUrl = `${API_BASE}/dossier/kpi/quotes-sla?days=${quoteDays}`;
  const { data: invoices } = useFetch(invoicesUrl, [invoicesUrl]);
  const { data: quotes } = useFetch(quotesUrl, [quotesUrl]);

  const invAgg = useMemo(() => aggregateStatus(invoices), [invoices]);
  const quoAgg = useMemo(() => aggregateStatus(quotes), [quotes]);

  const invDonut = useMemo(
    () => [
      { name: "Dans le délai", value: invAgg.ok },
      { name: "Autres", value: Math.max(0, invAgg.total - invAgg.ok) },
    ],
    [invAgg]
  );
  const invLateDonut = useMemo(
    () => [
      { name: "Dépassé", value: invAgg.late },
      { name: "Autres", value: Math.max(0, invAgg.total - invAgg.late) },
    ],
    [invAgg]
  );

  const quoDonut = useMemo(
    () => [
      { name: "Dans le délai", value: quoAgg.ok },
      { name: "Autres", value: Math.max(0, quoAgg.total - quoAgg.ok) },
    ],
    [quoAgg]
  );
  const quoLateDonut = useMemo(
    () => [
      { name: "Dépassé", value: quoAgg.late },
      { name: "Autres", value: Math.max(0, quoAgg.total - quoAgg.late) },
    ],
    [quoAgg]
  );

  // “Derniers”
  const latestInvoices = useMemo(
    () =>
      [...invoices]
        .sort((a, b) => new Date(b.date_invoice || 0) - new Date(a.date_invoice || 0))
        .slice(0, 8),
    [invoices]
  );
  const latestQuotes = useMemo(
    () =>
      [...quotes]
        .sort((a, b) => new Date(b.date_devis || 0) - new Date(a.date_devis || 0))
        .slice(0, 8),
    [quotes]
  );

  /* -------------------- Factures > en dépassement (triables) -------------------- */
  const lateInvoicesAll = useMemo(() => {
    const filtered = invoices.filter((r) => String(r.sla_status || "").toLowerCase().startsWith("dépassé"));
    const { key, dir } = invSort;

    const getter =
      {
        invoice_number: (x) => String(x.invoice_number || ""),
        date_invoice: (x) => toTime(x.date_invoice),
        payment_date: (x) => toTime(x.payment_date),
        days_to_payment: (x) =>
          Number.isFinite(x.days_to_payment) ? x.days_to_payment : Number.NEGATIVE_INFINITY,
      }[key] || ((x) => toTime(x.date_invoice));

    const m = dirMul(dir);
    return filtered.slice().sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (typeof va === "string" || typeof vb === "string") return m * String(va).localeCompare(String(vb));
      return m * (va - vb);
    });
  }, [invoices, invSort]);

  const lateInvPageCount = Math.max(1, Math.ceil(lateInvoicesAll.length / PAGE_SIZE));
  const lateInvoices = useMemo(() => {
    const start = (lateInvPage - 1) * PAGE_SIZE;
    return lateInvoicesAll.slice(start, start + PAGE_SIZE);
  }, [lateInvPage, lateInvoicesAll]);

  /* ---------------------- Devis > en dépassement (triables) --------------------- */
  const lateQuotesAll = useMemo(() => {
    const filtered = quotes.filter((r) => String(r.sla_status || "").toLowerCase().startsWith("dépassé"));
    const { key, dir } = quoSort;

    const getter =
      {
        devis: (x) => String(x.devis || ""),
        date_devis: (x) => toTime(x.date_devis),
        date_creation_dossier: (x) => toTime(x.date_creation_dossier),
        days_to_send: (x) => (Number.isFinite(x.days_to_send) ? x.days_to_send : Number.NEGATIVE_INFINITY),
      }[key] || ((x) => toTime(x.date_devis));

    const m = dirMul(dir);
    return filtered.slice().sort((a, b) => {
      const va = getter(a);
      const vb = getter(b);
      if (typeof va === "string" || typeof vb === "string") return m * String(va).localeCompare(String(vb));
      return m * (va - vb);
    });
  }, [quotes, quoSort]);

  const lateQuoPageCount = Math.max(1, Math.ceil(lateQuotesAll.length / PAGE_SIZE));
  const lateQuotes = useMemo(() => {
    const start = (lateQuoPage - 1) * PAGE_SIZE;
    return lateQuotesAll.slice(start, start + PAGE_SIZE);
  }, [lateQuoPage, lateQuotesAll]);

  // Reset pages quand sources changent
  useEffect(() => setLateInvPage(1), [invoiceDays, invoices.length, invSort]);
  useEffect(() => setLateQuoPage(1), [quoteDays, quotes.length, quoSort]);

  /* --------------------------------- UI --------------------------------- */

  return (
    <Box sx={{ maxWidth: 1440, mx: "auto", p: { xs: 1.5, md: 3 } }}>
      <Grid container spacing={2.25}>
        {/* ====== Paramètres ====== */}
        <Grid item xs={12}>
          <CardShell>
            <Stack direction="row" alignItems="center" spacing={1.5}>
              <SettingsRoundedIcon />
              <Typography variant="subtitle2">Paramètres SLA</Typography>
              <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
              <TextField
                label="Factures (jours)"
                size="small"
                type="number"
                inputProps={{ min: 0 }}
                value={invoiceDays}
                onChange={(e) => setInvoiceDays(Math.max(0, parseInt(e.target.value || "0", 10)))}
                sx={{ width: 170 }}
              />
              <TextField
                label="Devis (jours)"
                size="small"
                type="number"
                inputProps={{ min: 0 }}
                value={quoteDays}
                onChange={(e) => setQuoteDays(Math.max(0, parseInt(e.target.value || "0", 10)))}
                sx={{ width: 160 }}
              />
              <Box sx={{ flex: 1 }} />
            </Stack>
          </CardShell>
        </Grid>

        {/* ====== KPI 1 : Factures ====== */}
        <Grid item xs={12} md={6}>
          <CardShell>
            <SectionHeader
              icon={<ReceiptLongRoundedIcon />}
              title="Respect du délai de paiement"
              subtitle={`Factures • SLA = ${invoiceDays} jours`}
              onRefresh={() => {}}
              right={
                <Stack direction="row">
                  <Stat label="dans délai" value={invAgg.ok} color="success" />
                  <Stat label="dépassé" value={invAgg.late} color="error" />
                </Stack>
              }
            />

            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <CardShell>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                    Dans le délai
                  </Typography>
                  <Box sx={{ height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={invDonut} dataKey="value" nameKey="name" outerRadius={80} label>
                          {invDonut.map((_, i) => (
                            <Cell key={i} fill={COLORS_OK[i % COLORS_OK.length]} />
                          ))}
                        </Pie>
                        <Legend />
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                  <Typography variant="h6" fontWeight={800}>
                    {invAgg.pctOk}%
                  </Typography>
                </CardShell>
              </Grid>
              <Grid item xs={12} md={6}>
                <CardShell>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                    Dépassé
                  </Typography>
                  <Box sx={{ height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={invLateDonut} dataKey="value" nameKey="name" outerRadius={80} label>
                          {invLateDonut.map((_, i) => (
                            <Cell key={i} fill={COLORS_BAD[i % COLORS_BAD.length]} />
                          ))}
                        </Pie>
                        <Legend />
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                  <Typography variant="h6" fontWeight={800}>
                    {invAgg.pctLate}%
                  </Typography>
                </CardShell>
              </Grid>

              {/* Dernières factures */}
              <Grid item xs={12}>
                <Box
                  sx={{
                    border: "1px dashed",
                    borderColor: "divider",
                    borderRadius: 1.25,
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "1.2fr 1fr 1fr 1fr",
                      bgcolor: "rgba(76,175,80,0.08)",
                      px: 1.25,
                      py: 0.75,
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                  >
                    <span>N° facture</span>
                    <span>Date facturation</span>
                    <span>Date paiement</span>
                    <span>Jours</span>
                  </Box>
                  {latestInvoices.map((r, i) => (
                    <Box
                      key={i}
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1.2fr 1fr 1fr 1fr",
                        px: 1.25,
                        py: 0.6,
                        borderTop: "1px solid",
                        borderColor: "divider",
                        fontSize: 13,
                      }}
                    >
                      <Typography noWrap title={r.invoice_number || ""}>
                        {r.invoice_number || "—"}
                      </Typography>
                      <Typography>
                        {r.date_invoice ? new Date(r.date_invoice).toLocaleDateString() : "—"}
                      </Typography>
                      <Typography>
                        {r.payment_date ? new Date(r.payment_date).toLocaleDateString() : "—"}
                      </Typography>
                      <Typography>{Number.isFinite(r.days_to_payment) ? r.days_to_payment : "—"}</Typography>
                    </Box>
                  ))}
                </Box>
              </Grid>

              {/* Factures en dépassement (sortable + pagination) */}
              <Grid item xs={12}>
                <CardShell>
                  <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1 }}>
                    <ReceiptLongRoundedIcon />
                    <Typography variant="h6" fontWeight={800}>
                      Factures en dépassement de délai
                    </Typography>
                    <Chip
                      size="small"
                      color="error"
                      label={`${lateInvoicesAll.length} facture${lateInvoicesAll.length > 1 ? "s" : ""}`}
                      sx={{ ml: 1 }}
                    />
                    <Box sx={{ flex: 1 }} />
                    <Pagination
                      size="small"
                      page={lateInvPage}
                      onChange={(_, p) => setLateInvPage(p)}
                      count={lateInvPageCount}
                      showFirstButton
                      showLastButton
                    />
                  </Stack>

                  <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1.25, overflow: "hidden" }}>
                    {/* Header triable */}
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1.2fr 1fr 1fr 0.8fr 1.6fr",
                        bgcolor: "rgba(244,67,54,0.08)",
                        px: 1.25,
                        py: 0.75,
                        fontWeight: 700,
                        fontSize: 12,
                      }}
                    >
                      <span style={{ cursor: "pointer" }} onClick={() => toggleInvSort("invoice_number")}>
                        <SortHeader label="N° facture" active={invSort.key === "invoice_number"} dir={invSort.dir} />
                      </span>
                      <span style={{ cursor: "pointer" }} onClick={() => toggleInvSort("date_invoice")}>
                        <SortHeader label="Date facturation" active={invSort.key === "date_invoice"} dir={invSort.dir} />
                      </span>
                      <span style={{ cursor: "pointer" }} onClick={() => toggleInvSort("payment_date")}>
                        <SortHeader label="Date paiement" active={invSort.key === "payment_date"} dir={invSort.dir} />
                      </span>
                      <span style={{ cursor: "pointer" }} onClick={() => toggleInvSort("days_to_payment")}>
                        <SortHeader label="Jours" active={invSort.key === "days_to_payment"} dir={invSort.dir} />
                      </span>
                      <span>Statut</span>
                    </Box>

                    {/* Rows paginés */}
                    {lateInvoices.map((r, i) => (
                      <Box
                        key={`${r.invoice_number || i}-${i}`}
                        sx={{
                          display: "grid",
                          gridTemplateColumns: "1.2fr 1fr 1fr 0.8fr 1.6fr",
                          px: 1.25,
                          py: 0.6,
                          borderTop: "1px solid",
                          borderColor: "divider",
                          fontSize: 13,
                        }}
                      >
                        <Typography noWrap title={r.invoice_number || ""}>
                          {r.invoice_number || "—"}
                        </Typography>
                        <Typography>
                          {r.date_invoice ? new Date(r.date_invoice).toLocaleDateString() : "—"}
                        </Typography>
                        <Typography>
                          {r.payment_date ? new Date(r.payment_date).toLocaleDateString() : "—"}
                        </Typography>
                        <Typography>{Number.isFinite(r.days_to_payment) ? r.days_to_payment : "—"}</Typography>
                        <Typography color="error" fontWeight={600}>
                          {r.sla_status || "—"}
                        </Typography>
                      </Box>
                    ))}

                    {lateInvoices.length === 0 && (
                      <Box sx={{ px: 1.25, py: 1, color: "text.secondary" }}>
                        <Typography variant="body2">Aucune facture en dépassement pour le SLA actuel.</Typography>
                      </Box>
                    )}
                  </Box>

                  <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
                    <Pagination
                      size="small"
                      page={lateInvPage}
                      onChange={(_, p) => setLateInvPage(p)}
                      count={lateInvPageCount}
                      showFirstButton
                      showLastButton
                    />
                  </Box>
                </CardShell>
              </Grid>
            </Grid>
          </CardShell>
        </Grid>

        {/* ====== KPI 2 : Devis ====== */}
        <Grid item xs={12} md={6}>
          <CardShell>
            <SectionHeader
              icon={<DescriptionRoundedIcon />}
              title="Respect du délai d'envoi des devis"
              subtitle={`Devis • SLA = ${quoteDays} jours`}
              onRefresh={() => {}}
              right={
                <Stack direction="row">
                  <Stat label="dans délai" value={quoAgg.ok} color="success" />
                  <Stat label="dépassé" value={quoAgg.late} color="error" />
                </Stack>
              }
            />

            <Grid container spacing={2}>
              {/* Donuts + derniers devis identiques à avant */}
              <Grid item xs={12} md={6}>
                <CardShell>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                    Dans le délai
                  </Typography>
                  <Box sx={{ height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={quoDonut} dataKey="value" nameKey="name" outerRadius={80} label>
                          {quoDonut.map((_, i) => (
                            <Cell key={i} fill={COLORS_OK[i % COLORS_OK.length]} />
                          ))}
                        </Pie>
                        <Legend />
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                  <Typography variant="h6" fontWeight={800}>
                    {quoAgg.pctOk}%
                  </Typography>
                </CardShell>
              </Grid>
              <Grid item xs={12} md={6}>
                <CardShell>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                    Dépassé
                  </Typography>
                  <Box sx={{ height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={quoLateDonut} dataKey="value" nameKey="name" outerRadius={80} label>
                          {quoLateDonut.map((_, i) => (
                            <Cell key={i} fill={COLORS_BAD[i % COLORS_BAD.length]} />
                          ))}
                        </Pie>
                        <Legend />
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                  <Typography variant="h6" fontWeight={800}>
                    {quoAgg.pctLate}%
                  </Typography>
                </CardShell>
              </Grid>

              {/* Derniers devis */}
              <Grid item xs={12}>
                <Box
                  sx={{
                    border: "1px dashed",
                    borderColor: "divider",
                    borderRadius: 1.25,
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "1.6fr 1fr 1fr 1fr",
                      bgcolor: "rgba(33,150,243,0.08)",
                      px: 1.25,
                      py: 0.75,
                      fontWeight: 700,
                      fontSize: 12,
                    }}
                  >
                    <span>Devis</span>
                    <span>Date devis</span>
                    <span>Date création dossier</span>
                    <span>Jours</span>
                  </Box>
                  {latestQuotes.map((r, i) => (
                    <Box
                      key={i}
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1.6fr 1fr 1fr 1fr",
                        px: 1.25,
                        py: 0.6,
                        borderTop: "1px solid",
                        borderColor: "divider",
                        fontSize: 13,
                      }}
                    >
                      <Typography noWrap title={r.devis || ""}>
                        {r.devis || "—"}
                      </Typography>
                      <Typography>{r.date_devis ? new Date(r.date_devis).toLocaleDateString() : "—"}</Typography>
                      <Typography>
                        {r.date_creation_dossier ? new Date(r.date_creation_dossier).toLocaleDateString() : "—"}
                      </Typography>
                      <Typography>{Number.isFinite(r.days_to_send) ? r.days_to_send : "—"}</Typography>
                    </Box>
                  ))}
                </Box>
              </Grid>

              {/* Devis en dépassement (sortable + pagination) */}
              <Grid item xs={12}>
                <CardShell>
                  <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1 }}>
                    <DescriptionRoundedIcon />
                    <Typography variant="h6" fontWeight={800}>
                      Devis en dépassement de délai
                    </Typography>
                    <Chip size="small" color="error" label={`${lateQuotesAll.length} devis`} sx={{ ml: 1 }} />
                    <Box sx={{ flex: 1 }} />
                    <Pagination
                      size="small"
                      page={lateQuoPage}
                      onChange={(_, p) => setLateQuoPage(p)}
                      count={lateQuoPageCount}
                      showFirstButton
                      showLastButton
                    />
                  </Stack>

                  <Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 1.25, overflow: "hidden" }}>
                    {/* Header triable */}
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1.4fr 1fr 1fr 0.8fr 1.6fr",
                        bgcolor: "rgba(244,67,54,0.08)",
                        px: 1.25,
                        py: 0.75,
                        fontWeight: 700,
                        fontSize: 12,
                      }}
                    >
                      <span style={{ cursor: "pointer" }} onClick={() => toggleQuoSort("devis")}>
                        <SortHeader label="Devis" active={quoSort.key === "devis"} dir={quoSort.dir} />
                      </span>
                      <span style={{ cursor: "pointer" }} onClick={() => toggleQuoSort("date_devis")}>
                        <SortHeader label="Date devis" active={quoSort.key === "date_devis"} dir={quoSort.dir} />
                      </span>
                      <span style={{ cursor: "pointer" }} onClick={() => toggleQuoSort("date_creation_dossier")}>
                        <SortHeader
                          label="Date création dossier"
                          active={quoSort.key === "date_creation_dossier"}
                          dir={quoSort.dir}
                        />
                      </span>
                      <span style={{ cursor: "pointer" }} onClick={() => toggleQuoSort("days_to_send")}>
                        <SortHeader label="Jours" active={quoSort.key === "days_to_send"} dir={quoSort.dir} />
                      </span>
                      <span>Statut</span>
                    </Box>

                    {/* Rows paginés */}
                    {lateQuotes.map((r, i) => (
                      <Box
                        key={`${r.devis || i}-${i}`}
                        sx={{
                          display: "grid",
                          gridTemplateColumns: "1.4fr 1fr 1fr 0.8fr 1.6fr",
                          px: 1.25,
                          py: 0.6,
                          borderTop: "1px solid",
                          borderColor: "divider",
                          fontSize: 13,
                        }}
                      >
                        <Typography noWrap title={r.devis || ""}>{r.devis || "—"}</Typography>
                        <Typography>{r.date_devis ? new Date(r.date_devis).toLocaleDateString() : "—"}</Typography>
                        <Typography>
                          {r.date_creation_dossier ? new Date(r.date_creation_dossier).toLocaleDateString() : "—"}
                        </Typography>
                        <Typography>{Number.isFinite(r.days_to_send) ? r.days_to_send : "—"}</Typography>
                        <Typography color="error" fontWeight={600}>{r.sla_status || "—"}</Typography>
                      </Box>
                    ))}

                    {lateQuotes.length === 0 && (
                      <Box sx={{ px: 1.25, py: 1, color: "text.secondary" }}>
                        <Typography variant="body2">Aucun devis en dépassement pour le SLA actuel.</Typography>
                      </Box>
                    )}
                  </Box>

                  <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
                    <Pagination
                      size="small"
                      page={lateQuoPage}
                      onChange={(_, p) => setLateQuoPage(p)}
                      count={lateQuoPageCount}
                      showFirstButton
                      showLastButton
                    />
                  </Box>
                </CardShell>
              </Grid>
            </Grid>
          </CardShell>
        </Grid>

        {/* ====== Synthèse comparée ====== */}
        <Grid item xs={12}>
          <CardShell>
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                  Répartition Factures
                </Typography>
                <Box sx={{ height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[{ name: "OK", v: invAgg.ok }, { name: "Dépassé", v: invAgg.late }]} barCategoryGap={30}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="v" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 0.5 }}>
                  Répartition Devis
                </Typography>
                <Box sx={{ height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[{ name: "OK", v: quoAgg.ok }, { name: "Dépassé", v: quoAgg.late }]} barCategoryGap={30}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="v" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </Grid>
            </Grid>
          </CardShell>
        </Grid>
      </Grid>
    </Box>
  );
}
