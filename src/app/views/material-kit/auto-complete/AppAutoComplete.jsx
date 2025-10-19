// AjouterDocumentForm.jsx
import { useEffect, useState, useMemo } from "react";
import {
  Box,
  Button,
  Grid,
  MenuItem,
  Select,
  TextField,
  Typography,
  Tabs,
  Tab,
  InputLabel,
  FormControl,
  FormControlLabel,
  Checkbox
} from "@mui/material";
import Autocomplete from "@mui/material/Autocomplete";
import MDEditor from "@uiw/react-md-editor";
import axios from "axios";

const BASE = "http://localhost:4000";
const API = {
  activities: (q = "") => `${BASE}/routes/activities${q ? `?q=${encodeURIComponent(q)}` : ""}`,
  departments: () => `${BASE}/routes/departments`,
  clients: (q = "", page = 1, size = 50) =>
    `${BASE}/routes/users/by-group?page=${page}&size=${size}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  dossier: () => `${BASE}/dossier/`,
  documentBulk: () => `${BASE}/document/document/bulk`
};

// value = product_tmpl_id si dispo ; label = name/default_code
const normalizeActivities = (arr = []) =>
  (Array.isArray(arr) ? arr : []).map((o, i) => ({
    ...o,
    value: o?.product_tmpl_id ?? o?.tmplId ?? o?.value ?? o?.id ?? `act#${i}`,
    label: o?.label ?? o?.name ?? o?.default_code ?? String(o?.id ?? `act#${i}`)
  }));

// générique {value,label}
const normalizeOptions = (arr = []) =>
  (Array.isArray(arr) ? arr : []).map((o, i) => ({
    ...o,
    value: o?.value ?? o?.id ?? `${o?.label ?? o?.name ?? "opt"}#${i}`,
    label: o?.label ?? o?.name ?? String(o?.value ?? o?.id ?? "")
  }));

const TABS = ["Prestation", "Description détaillée"];

export default function AjouterDocumentForm() {
  const [tabIndex, setTabIndex] = useState(0);

  const [formData, setFormData] = useState({
    nom_projet: "",
    activityId: null,
    activite: "",
    date: "",
    entete_texte: "",
    clientId: null,
    client: "",
    adresse_client: "",
    departmentId: null,
    departement: "",
    reference_bordereau: "",
    bureau_order: "",
    t: false,
    iat: "",
    pays: "Tunisie",
    analyticAccountId: null, // optionnel
  });

  const [activities, setActivities] = useState([]);
  const [clients, setClients] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [countries] = useState(["Tunisie", "France", "Maroc", "Algérie"]);

  const [createdPrestationId, setCreatedPrestationId] = useState(null);
  const [files, setFiles] = useState([]);

  const setField = (k, v) => setFormData((p) => ({ ...p, [k]: v }));

  // === Lookups
  useEffect(() => {
    axios.get(API.departments())
      .then((r) => setDepartments(normalizeOptions(r.data)))
      .catch(() => setDepartments([]));
  }, []);

  useEffect(() => {
    axios.get(API.activities())
      .then((r) => setActivities(normalizeActivities(r.data)))
      .catch(() => setActivities([]));
  }, []);

  useEffect(() => {
    axios.get(API.clients("", 1, 50))
      .then((r) => {
        const arr = Array.isArray(r.data?.data) ? r.data.data : (Array.isArray(r.data) ? r.data : []);
        setClients(normalizeOptions(arr));
      })
      .catch(() => setClients([]));
  }, []);

  const fetchActivities = async (q) => {
    try {
      const { data } = await axios.get(API.activities(q));
      setActivities(normalizeActivities(data));
    } catch {
      setActivities([]);
    }
  };
  const fetchClients = async (q) => {
    try {
      const { data } = await axios.get(API.clients(q || "", 1, 50));
      const arr = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
      setClients(normalizeOptions(arr));
    } catch {
      setClients([]);
    }
  };

  const onClientChange = (_e, opt) => {
    setField("clientId", opt?.value ?? null);
    setField("client", opt?.label ?? opt?.name ?? "");
    const guessAddress = opt?.address || opt?.email || "";
    if (guessAddress) setField("adresse_client", guessAddress);
  };

  // === Submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.nom_projet?.trim()) return alert("Nom du projet est requis.");
    if (!formData.activityId && !formData.activite) return alert("Sélectionnez l’activité.");
    if (!formData.clientId && !formData.client) return alert("Sélectionnez le client.");
    if (!formData.departmentId && !formData.departement) return alert("Sélectionnez le département.");

    try {
      const payload = {
        activityId: formData.activityId,
        departmentId: formData.departmentId,
        clientId: formData.clientId,
        activite: formData.activite,
        departement: formData.departement,
        client: formData.client,
        analyticAccountId: formData.analyticAccountId ?? null,
        nom_projet: formData.nom_projet,
        date: formData.date,
        entete_texte: formData.entete_texte,
        reference_bordereau: formData.reference_bordereau,
        bureau_order: formData.bureau_order,
        t: formData.t,
        iat: formData.iat,
        pays: formData.pays,
        adresse_client: formData.adresse_client
      };

      console.log("[Dossier] payload envoyé ->", payload);

      const { data } = await axios.post(API.dossier(), payload);
      const newId = data?.id || data?.dossier?.id;
      if (newId) {
        setCreatedPrestationId(newId);
        setTabIndex(1);
      }
      alert("Prestation créée ✅");
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Erreur inconnue";
      console.error("[Dossier] erreur POST /dossier", err?.response?.data || err);
      alert("❌ " + msg);
    }
  };

  // === Upload
  const onPickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    setFiles((prev) => [...prev, ...picked]);
  };
  const removeFile = (idx) => setFiles((prev) => prev.filter((_, i) => i !== idx));

  const uploadAll = async () => {
    if (!createdPrestationId) return alert("Crée d'abord la prestation (onglet Prestation).");
    if (!files.length) return alert("Ajoute au moins un fichier.");

    const fd = new FormData();
    fd.append("prestationId", String(createdPrestationId));
    fd.append("type", "document");
    fd.append("adresse_client", formData.adresse_client || "");
    fd.append("reference_bordereau", formData.reference_bordereau || "");
    fd.append("bureau_order", formData.bureau_order || "");
    fd.append("t", formData.t ? "true" : "false");
    fd.append("pays", formData.pays || "");
    fd.append("date", formData.date || "");
    fd.append("entete_texte", formData.entete_texte || "");
    fd.append("actif", "true");
    fd.append("nom_projet", formData.nom_projet || "");
    fd.append("activite", formData.activite || "");
    fd.append("client", formData.client || "");
    fd.append("departement", formData.departement || "");
    fd.append("iat", formData.iat || "");
    files.forEach((f) => fd.append("files", f));

    try {
      await axios.post(API.documentBulk(), fd, { headers: { "Content-Type": "multipart/form-data" } });
      alert("Documents ajoutés à la prestation ✅");
      setFiles([]);
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || "Erreur upload";
      console.error("[document/bulk] error", e?.response?.data || e);
      alert("❌ " + msg);
    }
  };

  // === Helpers & UI
  const activitiesList  = useMemo(() => (Array.isArray(activities) ? activities : []), [activities]);
  const clientsList     = useMemo(() => (Array.isArray(clients) ? clients : []), [clients]);
  const departmentsList = useMemo(() => (Array.isArray(departments) ? departments : []), [departments]);

  const eqByValue = (o, v) => String(o?.value) === String(v?.value);
  const renderOpt = (props, option) => <li {...props} key={String(option.value)}>{option.label}</li>;

  return (
    <Box p={3} bgcolor="#fff" borderRadius={2} boxShadow={2}>
      <Typography variant="h6" gutterBottom>Créer une prestation</Typography>

      <Tabs value={tabIndex} onChange={(_, v) => setTabIndex(v)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2 }}>
        {TABS.map((label, i) => <Tab key={i} label={label} />)}
      </Tabs>

      <form onSubmit={handleSubmit}>
        {tabIndex === 0 && (
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField label="Nom du projet" value={formData.nom_projet}
                    onChange={(e) => setField("nom_projet", e.target.value)} fullWidth required />
                </Grid>

                <Grid item xs={12}>
                  <Autocomplete
                    options={activitiesList}
                    getOptionLabel={(o) => o?.label ?? ""}
                    value={activitiesList.find((a) => String(a.value) === String(formData.activityId)) || null}
                    onChange={(_, opt) => {
                      setField("activityId", opt?.value || null);
                      setField("activite", opt?.label || "");
                    }}
                    onInputChange={(_, q) => fetchActivities(q)}
                    isOptionEqualToValue={eqByValue}
                    renderOption={renderOpt}
                    renderInput={(params) => <TextField {...params} label="Activité" fullWidth />}
                  />
                </Grid>

                <Grid item xs={12}>
                  <TextField label="Date" type="date" value={formData.date || ""}
                    onChange={(e) => setField("date", e.target.value)} InputLabelProps={{ shrink: true }} fullWidth />
                </Grid>

                <Grid item xs={12}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Entête-texte</Typography>
                  <Box data-color-mode="light">
                    <MDEditor value={formData.entete_texte} onChange={(v) => setField("entete_texte", v || "")} height={180} />
                  </Box>
                </Grid>
              </Grid>
            </Grid>

            <Grid item xs={12} md={6}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <Autocomplete
                    options={clientsList}
                    getOptionLabel={(o) => o?.label ?? o?.name ?? ""}
                    value={clientsList.find((c) => String(c.value) === String(formData.clientId)) || null}
                    onChange={onClientChange}
                    onInputChange={(_, q) => fetchClients(q)}
                    isOptionEqualToValue={eqByValue}
                    renderOption={renderOpt}
                    renderInput={(params) => <TextField {...params} label="Client" fullWidth />}
                  />
                </Grid>

                <Grid item xs={12}>
                  <TextField label="Adresse Client" value={formData.adresse_client}
                    onChange={(e) => setField("adresse_client", e.target.value)} fullWidth />
                </Grid>

                <Grid item xs={12}>
                  <FormControl fullWidth>
                    <InputLabel>Département</InputLabel>
                    <Select label="Département" value={formData.departmentId ?? ""}
                      onChange={(e) => {
                        const opt = departmentsList.find((d) => String(d.value) === String(e.target.value));
                        setField("departmentId", opt?.value || null);
                        setField("departement", opt?.label || "");
                      }}>
                      {departmentsList.map((dep) => (
                        <MenuItem key={String(dep.value)} value={dep.value}>{dep.label}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12}>
                  <TextField label="Référence Bordereau (CTI)" value={formData.reference_bordereau}
                    onChange={(e) => setField("reference_bordereau", e.target.value)} fullWidth />
                </Grid>

                <Grid item xs={12}>
                  <TextField label="Bureau d'ordre" value={formData.bureau_order}
                    onChange={(e) => setField("bureau_order", e.target.value)} fullWidth />
                </Grid>

                <Grid item xs={12}>
                  <FormControlLabel control={<Checkbox checked={!!formData.t}
                    onChange={(e) => setField("t", e.target.checked)} />} label="T" />
                </Grid>

                <Grid item xs={12}>
                  <TextField label="IAT" value={formData.iat}
                    onChange={(e) => setField("iat", e.target.value)} fullWidth />
                </Grid>

                <Grid item xs={12}>
                  <Autocomplete options={countries} freeSolo value={formData.pays || ""}
                    onChange={(_, val) => setField("pays", val || "")}
                    onInputChange={(_, val) => setField("pays", val || "")}
                    renderInput={(params) => <TextField {...params} label="Pays" fullWidth />} />
                </Grid>
              </Grid>
            </Grid>

            <Grid item xs={12}>
              <Box display="flex" justifyContent="flex-end" mt={1}>
                <Button type="submit" variant="contained">Enregistrer</Button>
              </Box>
            </Grid>
          </Grid>
        )}

        {tabIndex === 1 && (
          <Box>
            <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: "bold", color: "purple" }}>
              Description détaillée & pièces jointes
            </Typography>

            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Button variant="outlined" component="label">
                  Choisir des fichiers (images/PDF)
                  <input type="file" hidden multiple accept="image/*,application/pdf" onChange={onPickFiles}/>
                </Button>
                {createdPrestationId && (
                  <Typography variant="body2" sx={{ ml: 2 }} color="success.main">
                    Prestation ID: {createdPrestationId}
                  </Typography>
                )}
              </Grid>

              <Grid item xs={12}>
                {files.length === 0 ? (
                  <Typography color="text.secondary">Aucun fichier sélectionné.</Typography>
                ) : (
                  <Box sx={{ display: "grid", gap: 1 }}>
                    {files.map((f, i) => (
                      <Box key={`${f.name}#${i}`} sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Typography sx={{ flex: 1 }} noWrap title={f.name}>
                          • {f.name} ({Math.round(f.size / 1024)} Ko)
                        </Typography>
                        <Button size="small" onClick={() => removeFile(i)}>Retirer</Button>
                      </Box>
                    ))}
                  </Box>
                )}
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Entête-texte (contenu détaillé)</Typography>
                <Box data-color-mode="light">
                  <MDEditor value={formData.entete_texte} onChange={(v) => setField("entete_texte", v || "")} height={200}/>
                </Box>
              </Grid>

              <Grid item xs={12}>
                <FormControlLabel control={<Checkbox checked readOnly />} label="Document actif" />
              </Grid>
            </Grid>

            <Box display="flex" justifyContent="space-between" mt={4}>
              <Button variant="outlined" onClick={() => setTabIndex(0)}>Retour</Button>
              <Button variant="contained" onClick={uploadAll}>Ajouter les documents</Button>
            </Box>
          </Box>
        )}
      </form>
    </Box>
  );
}
