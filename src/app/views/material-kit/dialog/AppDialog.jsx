import { useEffect, useState, useCallback } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import { Box, Typography, Stack, Chip } from "@mui/material";
import axios from "axios";
import useAuth from "app/hooks/useAuth";
import frLocale from '@fullcalendar/core/locales/fr';

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

// utils dates / soustraction d'intervalles
const toDate = (d) => (d instanceof Date ? d : new Date(d));
const byStartAsc = (a, b) => +toDate(a.start) - +toDate(b.start);
function cutOne(freeStart, freeEnd, busyStart, busyEnd) {
  const fs = +toDate(freeStart), fe = +toDate(freeEnd);
  const bs = +toDate(busyStart), be = +toDate(busyEnd);
  if (be <= fs || bs >= fe) return [[fs, fe]];        // pas d’overlap
  if (bs <= fs && be >= fe) return [];                // recouvre tout
  if (bs <= fs && be <  fe) return [[be, fe]];        // rogne début
  if (bs >  fs && be >= fe) return [[fs, bs]];        // rogne fin
  return [[fs, bs], [be, fe]];                        // coupe en 2
}
function subtractMany(freeStart, freeEnd, busies) {
  let segs = [[+toDate(freeStart), +toDate(freeEnd)]];
  const sorted = [...busies].sort(byStartAsc);
  for (const b of sorted) {
    const next = [];
    for (const [s, e] of segs) cutOne(s, e, b.start, b.end).forEach(p => next.push(p));
    segs = next;
    if (!segs.length) break;
  }
  return segs;
}

export default function ClientReservationCalendar() {
  const [events, setEvents] = useState([]);
  const [joursBloques, setJoursBloques] = useState([]);
  const { role, user } = useAuth();
  const token = localStorage.getItem("token");

  const fetchAll = useCallback(async () => {
    try {
      // 1) Dispos (tous agents)
      const dispoRes = await axios.get(`${API_BASE}/disponibilite/all`);
      const dispos = dispoRes.data || [];

      // 2) Jours sans dispo (30 jours à venir)
      const joursAvecDispo = new Set(dispos.map((d) => new Date(d.start).toDateString()));
      const joursFuturs = Array.from({ length: 30 }, (_, i) => {
        const d = new Date(); d.setDate(d.getDate() + i); return d.toDateString();
      });
      setJoursBloques(joursFuturs.filter((j) => !joursAvecDispo.has(j)));

      // 3) RDVs de CE client (utilisés pour colorer en orange ET pour rogner les dispos)
      const rdvRes = await axios.get(`${API_BASE}/rendezvous/client`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const rdvList = rdvRes.data || [];

      // RDV → events (orangé/vert)
      const rdvEvents = rdvList.map((rdv) => {
        const start = new Date(rdv.dateRdv || rdv.start);
        const duree = Number.isFinite(rdv?.duree) ? rdv.duree : 60; // 1h par défaut
        const end = new Date(start.getTime() + duree * 60000);

        let color = "#ff9800";
        let title = "⏳ En attente de confirmation";
        if (rdv.statut === "valide") { color = "#4caf50"; title = "✅ RDV confirmé"; }
        if (rdv.statut === "annule") { color = "#f44336"; title = "❌ RDV annulé"; }

        return {
          title,
          start: start.toISOString(),
          end: end.toISOString(),
          backgroundColor: color,
          borderColor: color,
          extendedProps: { kind: "rdv" }
        };
      });

      // construire la liste des intervalles RDV pour rogner les dispos
      const busyIntervals = rdvEvents.map(e => ({ start: e.start, end: e.end }));

      // Dispos – RDV (on retire TOUT RDV du client, peu importe l’agent,
      // pour que l’heure réservée soit 100% orange)
      const dispoEvents = [];
      for (const d of dispos) {
        const segments = subtractMany(d.start, d.end, busyIntervals);
        segments.forEach((seg, i) => {
          const [s, e] = seg;
          if (s >= e) return;
          dispoEvents.push({
            title: "🟢 Créneau disponible",
            start: new Date(s).toISOString(),
            end: new Date(e).toISOString(),
            backgroundColor: "#c8e6c9",
            borderColor: "#81c784",
            extendedProps: { kind: "dispo" },
            id: `dispo-${d.id ?? `${d.agentId}-${d.start}`}-seg${i}`
          });
        });
      }

      setEvents([...dispoEvents, ...rdvEvents]);
    } catch (err) {
      console.error("Erreur chargement données:", err);
    }
  }, [token]);

  useEffect(() => {
    if (role === "CLIENT" && user?.id) fetchAll();
  }, [role, user?.id, fetchAll]);

  const isDateSelectable = (selectInfo) => {
    const selectedDay = new Date(selectInfo.start).toDateString();
    return !joursBloques.includes(selectedDay);
  };

  const handleEventClick = async (clickInfo) => {
    const { start, end, extendedProps, id } = clickInfo.event;
    if (extendedProps?.kind !== "dispo") return; // on ne réserve que sur un créneau dispo

    // Par défaut on réserve 1h à partir du début du créneau cliqué
    const startTime = new Date(start);
    const endTime   = new Date(startTime.getTime() + 60 * 60000);

    const ok = window.confirm(
      `Souhaitez-vous réserver le créneau du ${startTime.toLocaleString()} (1h) ?`
    );
    if (!ok) return;

    try {
      await axios.post(
        `${API_BASE}/rendezvous/reserver`,
        { dateRdv: startTime.toISOString(), duree: 60 },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      // Rechargement local pour retirer immédiatement le vert sous l’orangé
      await fetchAll();
      alert("✅ Réservation enregistrée ! En attente de confirmation.");
    } catch (err) {
      alert("❌ Erreur lors de la réservation.");
      console.error(err);
    }
  };

  const blockedEvents = joursBloques.map((day) => {
    const date = new Date(day);
    date.setHours(0, 0, 0, 0);
    return {
      title: "🚫 Aucun agent disponible",
      start: date.toISOString(),
      allDay: true,
      display: "background",
      backgroundColor: "#ffcdd2",
      overlap: false
    };
  });

  return (
    <Box m={2}>
      <Typography variant="h5" gutterBottom>
        Réserver un rendez-vous
      </Typography>

      {/* Légende */}
      <Stack direction="row" spacing={2} mb={2}>
        <Chip label="🟢 Créneau disponible" style={{ backgroundColor: "#c8e6c9" }} />
        <Chip label="✅ RDV confirmé" style={{ backgroundColor: "#4caf50", color: "#fff" }} />
        <Chip label="⏳ RDV en attente" style={{ backgroundColor: "#ff9800", color: "#fff" }} />
        <Chip label="🚫 Jour non réservable" style={{ backgroundColor: "#ffcdd2" }} />
      </Stack>

      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="timeGridWeek"
        headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" }}
        eventClick={handleEventClick}
        selectAllow={isDateSelectable}
        events={[...events, ...blockedEvents]}
        allDaySlot={false}
        height="auto"
          locales={[frLocale]}
  locale="fr"
        eventDisplay="auto"

        /* 👇 mêmes réglages que l’admin: pas 30min, durée 1h défaut, horaires + pause */
        slotDuration="00:30:00"
        snapDuration="00:30:00"
        slotLabelInterval="00:30:00"
        defaultTimedEventDuration="01:00:00"
        businessHours={[
          { daysOfWeek: [1,2,3,4,5], startTime: "08:00", endTime: "13:00" },
          { daysOfWeek: [1,2,3,4,5], startTime: "14:00", endTime: "17:00" }
        ]}
        slotMinTime="08:00:00"
        slotMaxTime="17:00:00"
        selectConstraint="businessHours"
        eventConstraint="businessHours"
      />
    </Box>
  );
}
