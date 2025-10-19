// src/views/calendrier/CalendrierAdmin.jsx
import { useEffect, useState, useMemo, useRef } from "react";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import frLocale from "@fullcalendar/core/locales/fr";

import {
  Box,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from "@mui/material";
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

// Endpoints
const USERS_ALLOWED_URL = `${API_BASE}/api/auth/allowed`; // liste d’agents autorisés
const USERS_FALLBACK_URL = `${API_BASE}/routes/users/by-group?group=employee&limit=200`; // fallback
const DISPO_ALL_URL = `${API_BASE}/disponibilite/all`;
const RDV_ADMIN_URL = `${API_BASE}/rendezvous/admin`;
const AFFECT_URL = `${API_BASE}/rendezvous/affecter/admin`;
const REASSIGN_URL = (id) => `${API_BASE}/rendezvous/${id}/reassign`;
const CONFIRM_URL = (id) => `${API_BASE}/rendezvous/confirmer/${id}`;
const CANCEL_URL = (id) => `${API_BASE}/rendezvous/annuler/${id}`;

const COLORS = {
  dispo: "#2196f3",
  valide: "#4caf50",
  attente: "#ff9800",
  annule: "#f44336"
};

// --- helpers dates & intervals (pour retirer la dispo sous les RDV) ---
const toDate = (d) => (d instanceof Date ? d : new Date(d));
const byStartAsc = (a, b) => +toDate(a.start) - +toDate(b.start);

function subtractOneBusy(freeStart, freeEnd, busyStart, busyEnd) {
  const fs = +toDate(freeStart);
  const fe = +toDate(freeEnd);
  const bs = +toDate(busyStart);
  const be = +toDate(busyEnd);

  if (be <= fs || bs >= fe) return [[fs, fe]]; // pas d’overlap
  if (bs <= fs && be >= fe) return []; // RDV recouvre tout
  if (bs <= fs && be < fe) return [[be, fe]]; // rogne le début
  if (bs > fs && be >= fe) return [[fs, bs]]; // rogne la fin
  return [
    [fs, bs],
    [be, fe]
  ]; // coupe en deux
}
function subtractBusiesFromFree(freeStart, freeEnd, busies) {
  let segs = [[+toDate(freeStart), +toDate(freeEnd)]];
  const sorted = [...busies].sort(byStartAsc);
  for (const b of sorted) {
    const next = [];
    for (const [s, e] of segs) {
      subtractOneBusy(s, e, b.start, b.end).forEach((p) => next.push(p));
    }
    segs = next;
    if (!segs.length) break;
  }
  return segs; // tableau de [startMs, endMs]
}

// --- autres helpers ---
const tagP = (name) => {
  const s = String(name || "").trim();
  return s && s !== "À affecter" ? `${s} - P` : s;
};
const isSameDay = (d1, d2) => {
  const a = new Date(d1),
    b = new Date(d2);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
};
const useHasSameDay =
  (events) =>
  (kind, agentId, dayRef, ignoreId = null) =>
    events.some((e) => {
      if (e?.extendedProps?.kind !== kind) return false;
      if (String(e.extendedProps.agentId) !== String(agentId)) return false;
      if (ignoreId && String(e.id) === String(ignoreId)) return false;
      return isSameDay(e.start, dayRef);
    });

export default function CalendrierAdmin() {
  const [events, setEvents] = useState([]);
  const [agents, setAgents] = useState([]);
  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(null); // { startStr, endStr }
  const [selectedEvent, setSelectedEvent] = useState(null); // EventApi (RDV)
  const [mode, setMode] = useState("assign"); // "assign" | "reassign"

  const token = localStorage.getItem("token");
  const authHeader = useMemo(() => ({ headers: { Authorization: `Bearer ${token}` } }), [token]);

  const agentIndexRef = useRef({}); // id -> {id,name,email}
  const hasSameDay = useHasSameDay(events);
  const hasDispoSameDay = (agentId, dayRef) => hasSameDay("dispo", agentId, dayRef);
  const hasRdvSameDay = (agentId, dayRef, ignoreId = null) =>
    hasSameDay("rdv", agentId, dayRef, ignoreId);

  useEffect(() => {
    (async () => {
      await fetchAgents();
      await fetchData();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildIndex = (list) => Object.fromEntries((list || []).map((a) => [String(a.id), a]));

  const fetchAgents = async () => {
    try {
      let res = await axios.get(USERS_ALLOWED_URL, authHeader);
      let items = Array.isArray(res.data) ? res.data : [];

      if (items.length === 0) {
        res = await axios.get(USERS_FALLBACK_URL, authHeader);
        items = (res.data || []).map((u) => ({
          id: u.id ?? u.value,
          name:
            u?.partner?.name ||
            u?.partner_name ||
            u?.label ||
            u?.login ||
            `Employé #${u.id ?? u.value}`,
          email: u?.partner?.email || u?.email || null
        }));
      } else {
        items = items.map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email || null
        }));
      }

      items.sort((x, y) => String(x.name).localeCompare(String(y.name)));
      setAgents(items);
      agentIndexRef.current = buildIndex(items);
      return items;
    } catch (e) {
      console.error("Erreur chargement agents autorisés:", e);
      setAgents([]);
      agentIndexRef.current = {};
      return [];
    }
  };

  const fetchData = async () => {
    try {
      const idx = agentIndexRef.current;

      // --- RDVs d’abord (pour pouvoir rogner les dispos ensuite) ---
      const rdvRes = await axios.get(RDV_ADMIN_URL, authHeader);
      const rdvs = (rdvRes.data || []).map((rdv) => {
        const start = rdv.start || rdv.dateRdv;
        const dureeMin = Number.isFinite(rdv?.duree) ? rdv.duree : 60; // 1h par défaut
        const end =
          rdv.end || (start ? new Date(new Date(start).getTime() + dureeMin * 60000) : undefined);

        const statut = rdv.statut || "en_attente";
        let color = COLORS.attente;
        if (statut === "valide") color = COLORS.valide;
        else if (statut === "annule") color = COLORS.annule;

        const agentLabel =
          idx[String(rdv?.agentId)]?.name ||
          rdv?.agent?.partner?.name ||
          rdv?.agentName ||
          (rdv?.agentId ? `Agent ${rdv.agentId}` : "À affecter");

        const clientName = rdv?.client?.partner?.name || rdv?.clientName || "Client";

        return {
          id: rdv.id,
          title: `RDV: ${clientName} / ${tagP(agentLabel)}`,
          start,
          end,
          backgroundColor: color,
          borderColor: color,
          extendedProps: {
            kind: "rdv",
            statut,
            agentId: rdv.agentId ?? null,
            agentName: tagP(agentLabel),
            clientName,
            duree: dureeMin
          }
        };
      });

      // index RDV par agent pour rogner la dispo
      const rdvByAgent = rdvs.reduce((acc, e) => {
        const aid = String(e.extendedProps.agentId || "");
        if (!aid) return acc; // RDV non assigné => ne rogne pas la dispo
        (acc[aid] ||= []).push({ start: e.start, end: e.end });
        return acc;
      }, {});

      // --- Dispos, puis soustraction des RDV du même agent ---
      const dispoRes = await axios.get(DISPO_ALL_URL, authHeader);
      const disponibilitesRaw = (dispoRes.data || []).map((item) => {
        const label = idx[String(item.agentId)]?.name || item.agentName || `Agent ${item.agentId}`;
        const title = tagP(label);
        return {
          _rawId: item.id ?? `${item.agentId}-${item.start}`,
          start: item.start,
          end: item.end,
          agentId: item.agentId,
          title
        };
      });

      const disponibilites = [];
      for (const d of disponibilitesRaw) {
        const busies = rdvByAgent[String(d.agentId)] || [];
        const segments = subtractBusiesFromFree(d.start, d.end, busies);
        segments.forEach((seg, i) => {
          const [s, e] = seg;
          if (s >= e) return;
          disponibilites.push({
            id: `dispo-${d._rawId}-seg${i}`,
            title: d.title,
            start: new Date(s).toISOString(),
            end: new Date(e).toISOString(),
            backgroundColor: COLORS.dispo,
            borderColor: COLORS.dispo,
            extendedProps: { kind: "dispo", agentId: d.agentId }
          });
        });
      }

      setEvents([...disponibilites, ...rdvs]);
    } catch (err) {
      console.error("Erreur de chargement admin :", err);
    }
  };

  // Sélection d’un créneau vide → affecter (dispo) (durée par défaut 1h)
  const handleDateSelect = (selectInfo) => {
    setMode("assign");
    const start = new Date(selectInfo.start);
    const end = new Date(start.getTime() + 60 * 60000); // +1h
    setSelectedSlot({ startStr: start.toISOString(), endStr: end.toISOString() });
    setSelectedEvent(null);
    setSelectedAgentId("");
    setAssignOpen(true);
  };

  // Clic sur un RDV → réaffecter + boutons confirmer/annuler
  const handleEventClick = (clickInfo) => {
    const kind = clickInfo?.event?.extendedProps?.kind;
    if (kind !== "rdv") return;
    setMode("reassign");
    setSelectedEvent(clickInfo.event);
    setSelectedAgentId("");
    setSelectedSlot(null);
    setAssignOpen(true);
  };

  // Agents disabled dans le Select (contrainte "1 / jour")
  const disabledAgents = useMemo(() => {
    const set = new Set();
    if (mode === "assign" && selectedSlot?.startStr) {
      agents.forEach((a) => {
        if (hasDispoSameDay(a.id, selectedSlot.startStr)) set.add(String(a.id));
      });
    } else if (mode === "reassign" && selectedEvent?.start) {
      agents.forEach((a) => {
        if (hasRdvSameDay(a.id, selectedEvent.start, selectedEvent.id)) set.add(String(a.id));
      });
      const currentId = selectedEvent?.extendedProps?.agentId;
      if (currentId) set.add(String(currentId)); // agent actuel désactivé
    }
    return set;
  }, [agents, events, mode, selectedSlot, selectedEvent, hasDispoSameDay, hasRdvSameDay]);

  // Affecter / Réaffecter
  const confirmAssign = async () => {
    if (!selectedAgentId) return;

    const refDate = mode === "reassign" ? selectedEvent?.start : selectedSlot?.startStr;

    const violation =
      mode === "reassign"
        ? hasRdvSameDay(selectedAgentId, refDate, selectedEvent?.id)
        : hasDispoSameDay(selectedAgentId, refDate);

    if (violation) {
      alert("Cet agent est déjà pris ce jour-là.");
      return;
    }

    try {
      if (mode === "reassign" && selectedEvent) {
        await axios.put(REASSIGN_URL(selectedEvent.id), { agentId: selectedAgentId }, authHeader);
      } else if (mode === "assign" && selectedSlot) {
        await axios.post(
          AFFECT_URL,
          { agentId: selectedAgentId, start: selectedSlot.startStr, end: selectedSlot.endStr },
          authHeader
        );
      }

      setAssignOpen(false);
      setSelectedSlot(null);
      setSelectedEvent(null);
      await fetchData();
    } catch (err) {
      console.error("Erreur affectation/réaffectation:", err);
      alert(err?.response?.data?.message || "Erreur lors de l’opération");
    }
  };

  // === ADMIN: Confirmer / Annuler un RDV ===
  const confirmRdvByAdmin = async () => {
    if (!selectedEvent) return;
    try {
      const body = selectedAgentId ? { agentId: selectedAgentId } : {};
      await axios.post(CONFIRM_URL(selectedEvent.id), body, authHeader);

      setAssignOpen(false);
      setSelectedSlot(null);
      setSelectedEvent(null);
      await fetchData();
    } catch (err) {
      console.error("Erreur confirmation admin:", err?.response?.data || err);
      alert(err?.response?.data?.message || "Erreur lors de la confirmation");
    }
  };

  const cancelRdvByAdmin = async () => {
    if (!selectedEvent) return;
    try {
      await axios.put(CANCEL_URL(selectedEvent.id), {}, authHeader);

      setAssignOpen(false);
      setSelectedSlot(null);
      setSelectedEvent(null);
      await fetchData();
    } catch (err) {
      console.error("Erreur annulation admin:", err?.response?.data || err);
      alert(err?.response?.data?.message || "Erreur lors de l'annulation");
    }
  };

  return (
    <>
      {/* Légende */}
      <Box display="flex" gap={2} mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <Box width={12} height={12} bgcolor={COLORS.dispo} borderRadius={1} />
          <Typography>Disponibilité Agent</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box width={12} height={12} bgcolor={COLORS.valide} borderRadius={1} />
          <Typography>RDV Validé</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box width={12} height={12} bgcolor={COLORS.attente} borderRadius={1} />
          <Typography>RDV en Attente</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box width={12} height={12} bgcolor={COLORS.annule} borderRadius={1} />
          <Typography>RDV Annulé</Typography>
        </Box>
      </Box>

      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="timeGridWeek"
        events={events}
        selectable
        select={handleDateSelect}
        eventClick={handleEventClick}
        height="auto"
        locales={[frLocale]}
        locale="fr"
        /* Horaires, pas 30 min, RDV 1h par défaut */
        slotDuration="00:30:00"
        snapDuration="00:30:00"
        slotLabelInterval="00:30:00"
        defaultTimedEventDuration="01:00:00"
        eventDurationEditable={true}
        eventResizableFromStart={true}
        businessHours={[
          { daysOfWeek: [1, 2, 3, 4, 5], startTime: "08:00", endTime: "13:00" },
          { daysOfWeek: [1, 2, 3, 4, 5], startTime: "14:00", endTime: "17:00" }
        ]}
        slotMinTime="08:00:00"
        slotMaxTime="17:00:00"
        selectConstraint="businessHours"
        eventConstraint="businessHours"
      />

      {/* Dialog assign / reassign / confirm / cancel */}
      <Dialog open={assignOpen} onClose={() => setAssignOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>
          {mode === "reassign"
            ? "Gérer ce RDV (réaffecter / confirmer / annuler)"
            : "Affecter un agent au créneau sélectionné"}
        </DialogTitle>

        <DialogContent>
          {mode === "reassign" && selectedEvent && (
            <Box mb={2}>
              <Typography variant="body2" color="text.secondary">
                {selectedEvent.extendedProps?.clientName
                  ? `RDV: ${selectedEvent.extendedProps.clientName}`
                  : selectedEvent.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {new Date(selectedEvent.start).toLocaleString()} →{" "}
                {new Date(selectedEvent.end).toLocaleString()}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Statut: {selectedEvent.extendedProps?.statut}
              </Typography>
            </Box>
          )}

          {/* Sélecteur d'agent */}
          <FormControl fullWidth sx={{ mt: 1 }}>
            <InputLabel id="agent-select-label">Agent</InputLabel>
            <Select
              labelId="agent-select-label"
              label="Agent"
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              renderValue={(value) =>
                value ? tagP(agentIndexRef.current[String(value)]?.name || "") : "Choisir un agent"
              }
              MenuProps={{ PaperProps: { sx: { maxHeight: 320 } } }}
            >
              {agents.map((a) => {
                const disabled = disabledAgents.has(String(a.id));
                const isCurrent =
                  mode === "reassign" &&
                  selectedEvent?.extendedProps?.agentId &&
                  String(selectedEvent.extendedProps.agentId) === String(a.id);

                const showSameDayHint =
                  (mode === "assign" &&
                    selectedSlot?.startStr &&
                    hasDispoSameDay(a.id, selectedSlot.startStr)) ||
                  (mode === "reassign" &&
                    selectedEvent?.start &&
                    hasRdvSameDay(a.id, selectedEvent.start, selectedEvent.id));

                return (
                  <MenuItem key={a.id} value={a.id} disabled={disabled}>
                    <Box display="flex" flexDirection="column">
                      <Typography>
                        {tagP(a.name)}
                        {isCurrent ? " (actuel)" : ""}
                        {showSameDayHint ? " — déjà pris aujourd'hui" : ""}
                      </Typography>
                      {a.email && (
                        <Typography variant="caption" color="text.secondary">
                          {a.email}
                        </Typography>
                      )}
                    </Box>
                  </MenuItem>
                );
              })}
              {agents.length === 0 && <MenuItem disabled>Aucun agent autorisé</MenuItem>}
            </Select>
          </FormControl>
        </DialogContent>

        <DialogActions sx={{ flexWrap: "wrap", gap: 1, px: 3, pb: 2 }}>
          <Button onClick={() => setAssignOpen(false)}>Fermer</Button>

          {mode === "assign" ? (
            <Button variant="contained" onClick={confirmAssign} disabled={!selectedAgentId}>
              Affecter (créer dispo)
            </Button>
          ) : (
            <>
              <Button variant="outlined" onClick={confirmAssign} disabled={!selectedAgentId}>
                Réaffecter l’agent
              </Button>

              {selectedEvent?.extendedProps?.statut === "en_attente" && (
                <Button variant="contained" color="success" onClick={confirmRdvByAdmin}>
                  Confirmer le RDV
                </Button>
              )}

              {selectedEvent && selectedEvent?.extendedProps?.statut !== "annule" && (
                <Button variant="contained" color="error" onClick={cancelRdvByAdmin}>
                  Annuler le RDV
                </Button>
              )}
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
