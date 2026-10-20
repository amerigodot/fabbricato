/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { Ticket, TicketPriority, Fornitore } from "../domain/types";
import { ReconcileContext } from "./reconciler";
import { risolviTopologiaSpaziale } from "./spatial_graph";

export interface TriageInput {
  condominioId: string;
  testoMessaggio: string;
  segnalatoreNome?: string;
  segnalatoreContatto?: string;
}

/**
 * Pipeline di Triage Intelligente & Context-Aware per Richieste Residenti
 */
export function analizzaRichiestaResidente(
  input: TriageInput,
  ctx: ReconcileContext
): Ticket {
  const testo = input.testoMessaggio.toLowerCase();
  const ticketId = `tkt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Estrazione Unità / Scala / Piano tramite Regex ed euristica
  let internoTrovato: string | undefined = undefined;
  let scalaTrovata: "A" | "B" | undefined = undefined;

  const matchInterno = testo.match(/interno\s*(\d+)|int\.?\s*(\d+)|alloggio\s*(\d+)|sub\.?\s*(\d+)/i);
  if (matchInterno) {
    internoTrovato = matchInterno[1] || matchInterno[2] || matchInterno[3] || matchInterno[4];
  }

  const matchScala = testo.match(/scala\s*([ab])/i);
  if (matchScala) {
    scalaTrovata = matchScala[1].toUpperCase() as "A" | "B";
  }

  // Fallback: se ha digitato solo un numero tra 1 e 10
  if (!internoTrovato) {
    const matchNumero = testo.match(/\b([1-9]|10)\b/);
    if (matchNumero) {
      internoTrovato = matchNumero[1];
    }
  }

  // 2. Risoluzione Topologica dell'edificio
  const topo = internoTrovato 
    ? risolviTopologiaSpaziale(internoTrovato, scalaTrovata, {
        unita: ctx.unita,
        impianti: ctx.impianti,
        soggetti: ctx.soggetti,
      })
    : undefined;

  // 3. Classificazione Semantica del Problema & SLA
  let categoria: Ticket["categoriaRilevata"] = "ALTRO";
  let priorita: TicketPriority = "NORMAL";
  let slaOre = 24; // SLA standard
  let impiantoCoinvoltoId: string | undefined = undefined;
  let fornitoreSuggerito: Fornitore | undefined = undefined;
  let richiedeSupervisioneUmana = false;
  let motivoSupervisione: string | undefined = undefined;
  let confidenceScore = 0.85;

  if (testo.includes("infiltrazione") || testo.includes("perdita") || testo.includes("acqua") || testo.includes("gocciola") || testo.includes("allagamento")) {
    categoria = "INFILTRAZIONE_ACQUA";
    priorita = "CRITICAL";
    slaOre = 1; // Promessa Livia: risposta entro 1 ora sulle emergenze

    // Trova colonna idrica interessata
    if (topo && topo.colonneIdricheCoinvolte.length > 0) {
      const colonna = topo.colonneIdricheCoinvolte[0];
      impiantoCoinvoltoId = colonna.id;
      fornitoreSuggerito = ctx.fornitori.find(f => f.partitaIva === colonna.fornitoreManutentorePiva);
    } else {
      // Fallback a fornitore idraulico convenzionato
      fornitoreSuggerito = ctx.fornitori.find(f => f.categoria === "IDRAULICO" && f.isConvenzionatoLivia);
    }
  } else if (testo.includes("ascensore") || testo.includes("bloccato") || testo.includes("fermo") || testo.includes("porte")) {
    categoria = "BLOCCO_ASCENSORE";
    const personeDentro = testo.includes("persone") || testo.includes("intrappolat") || testo.includes("bambin");
    priorita = personeDentro ? "CRITICAL" : "HIGH";
    slaOre = personeDentro ? 1 : 4;
    
    const ascensore = ctx.impianti.find(i => i.tipo === "ASCENSORE");
    impiantoCoinvoltoId = ascensore?.id;
    fornitoreSuggerito = ctx.fornitori.find(f => f.partitaIva === ascensore?.fornitoreManutentorePiva);
  } else if (testo.includes("caloriferi") || testo.includes("freddo") || testo.includes("riscaldamento") || testo.includes("caldaia")) {
    categoria = "RISCALDAMENTO";
    priorita = "HIGH";
    slaOre = 6;
    
    const caldaia = ctx.impianti.find(i => i.tipo === "CALDAIA_CENTRALE");
    impiantoCoinvoltoId = caldaia?.id;
    fornitoreSuggerito = ctx.fornitori.find(f => f.partitaIva === caldaia?.fornitoreManutentorePiva);
  } else if (testo.includes("pulizia") || testo.includes("sporco") || testo.includes("androne") || testo.includes("scale")) {
    categoria = "PULIZIA_DECORO";
    priorita = "LOW";
    slaOre = 48;
    fornitoreSuggerito = ctx.fornitori.find(f => f.categoria === "PULIZIE");
  } else if (testo.includes("spese") || testo.includes("bollettino") || testo.includes("rata") || testo.includes("millesimi")) {
    categoria = "CONTABILITA";
    priorita = "NORMAL";
    slaOre = 12;
  }

  // 4. Guardrail di Supervisione Umana (Human-in-the-loop)
  if (testo.includes("avvocato") || testo.includes("causa") || testo.includes("danni morali") || testo.includes("carabinieri") || testo.includes("denuncia")) {
    richiedeSupervisioneUmana = true;
    motivoSupervisione = "Rilevata minaccia di contenzioso legale o richiesta di risarcimento danni: necessaria gestione riservata dell'amministratore.";
    confidenceScore = 0.50;
  } else if (!internoTrovato && (categoria === "INFILTRAZIONE_ACQUA" || categoria === "BLOCCO_ASCENSORE")) {
    richiedeSupervisioneUmana = true;
    motivoSupervisione = "Segnalazione di emergenza ma impossibile risalire con certezza all'interno o all'impianto: richiesta chiamata urgente di conferma.";
    confidenceScore = 0.60;
  }

  // 5. Scadenza SLA calcolata
  const now = new Date();
  const scadenza = new Date(now.getTime() + slaOre * 60 * 60 * 1000);

  // 6. Generazione Bozza Messaggio per il Fornitore Tecnico
  let bozzaFornitore = "";
  if (fornitoreSuggerito) {
    const unitaInfo = topo?.unitaTarget 
      ? `int. ${topo.unitaTarget.interno} (P${topo.unitaTarget.piano}, Scala ${topo.unitaTarget.scala})` 
      : "in fase di conferma";
    
    const vicinoSopra = topo?.unitaSovrastante 
      ? `Alloggio sovrastante: int. ${topo.unitaSovrastante.unita.interno} (P${topo.unitaSovrastante.unita.piano}, Sig. ${topo.unitaSovrastante.inquilino?.nome || topo.unitaSovrastante.proprietario?.cognome || ""}, tel ${topo.unitaSovrastante.inquilino?.telefono || topo.unitaSovrastante.proprietario?.telefono || ""}).` 
      : "";

    const storico = topo?.colonneIdricheCoinvolte[0]?.ultimoInterventoData 
      ? `[Ultimo intervento colonna: ${topo.colonneIdricheCoinvolte[0].ultimoInterventoData}]` 
      : "";

    bozzaFornitore = `Ciao ${fornitoreSuggerito.ragioneSociale},\nIntervento urgente ${ctx.condominio.denominazione} (${ctx.condominio.indirizzo}).\nProblema: ${categoria} su ${unitaInfo}. ${vicinoSopra} ${storico}\nPriorità: ${priorita} (SLA intervento ${slaOre}h).\nCodice portone: 3847. Fateci sapere quando arrivate sul posto.`;
  }

  // 7. Generazione Bozza Risposta Trasparente per il Residente
  const condominoNome = topo?.inquilinoTarget?.nome || topo?.proprietarioTarget?.nome || input.segnalatoreNome || "Condòmino";
  let bozzaResidente = `Gentile ${condominoNome},\nabbiamo preso in carico la sua segnalazione (Ticket: ${ticketId}).\n`;
  
  if (categoria === "INFILTRAZIONE_ACQUA" && topo?.unitaSovrastante) {
    bozzaResidente += `Dall'analisi della planimetria dell'edificio l'infiltrazione afferisce alla colonna montante bagni della Scala ${topo.unitaTarget?.scala}. Abbiamo allertato in parallelo il referente dell'unità al piano superiore (int. ${topo.unitaSovrastante.unita.interno}) e attivato l'idraulico convenzionato con priorità emergenza (SLA: risposta/intervento entro ${slaOre} ora).\n`;
  } else {
    bozzaResidente += `La pratica è classificata con priorità ${priorita}. Il nostro team operativo sta coordinando il sopralluogo tecnico entro ${slaOre} ore.\n`;
  }
  bozzaResidente += `Può monitorare ogni euro speso e lo stato in tempo reale dalla sua applicazione Livia.`;

  return {
    id: ticketId,
    condominioId: ctx.condominio.id,
    unitaId: topo?.unitaTarget?.id,
    segnalatoreNome: condominoNome,
    segnalatoreContatto: input.segnalatoreContatto || topo?.inquilinoTarget?.telefono || topo?.proprietarioTarget?.telefono || "N/D",
    testoSegnalazioneOriginale: input.testoMessaggio,
    categoriaRilevata: categoria,
    priorita,
    slaOre,
    scadenzaSla: scadenza.toISOString(),
    impiantoCoinvoltoId,
    unitaCoinvolteSovrastanti: topo?.unitaSovrastante ? [topo.unitaSovrastante.unita.id] : undefined,
    fornitoreSuggeritoPiva: fornitoreSuggerito?.partitaIva,
    stato: "RICEVUTO",
    bozzaMessaggioFornitore: bozzaFornitore,
    bozzaRispostaCondomino: bozzaResidente,
    confidenceScore,
    richiedeSupervisioneUmana,
    motivoSupervisione,
    createdAt: now.toISOString(),
  };
}
