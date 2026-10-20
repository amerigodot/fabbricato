/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { z } from "zod";

// --- Anagrafica Condominio ---
export interface Condominio {
  id: string;
  denominazione: string;
  codiceFiscale: string;
  indirizzo: string;
  citta: string;
  cap: string;
  annoCostruzione: number;
  pianiTotali: number;
  scaleTotali: number;
  unitaTotali: number;
  contoCorrenteIBAN: string;
  amministratoreAssegnato: string;
  emailEmergenze: string;
}

// --- Tabelle Millesimali ---
export type TabellaMillesimaleTipo = 
  | "A_PROPRIETA_GENERALE"   // Proprietà generale (1000 millesimi)
  | "B_SCALE"                 // Art. 1124 c.c. (50% valore, 50% altezza piano)
  | "C_ASCENSORE"             // Manutenzione e forza motrice ascensore
  | "D_COLONNA_SCARICO_A"     // Impianto idrico colonna bagni A
  | "D_COLONNA_SCARICO_B";    // Impianto idrico colonna bagni B

export interface QuotaMillesimale {
  unitaId: string;
  subalterno: number;
  millesimi: number; // espresso in millesimi (es. 62.45)
}

export interface TabellaMillesimale {
  id: string;
  tipo: TabellaMillesimaleTipo;
  nome: string;
  descrizione: string;
  totaleMillesimi: number; // deve sommare a 1000.000 (o quota parte abilitata)
  quote: Record<string, number>; // unitaId -> millesimi
}

// --- Unità Immobiliare & Persone ---
export interface Soggetto {
  id: string;
  nome: string;
  cognome: string;
  codiceFiscale: string;
  email: string;
  telefono: string;
  ruolo: "PROPRIETARIO" | "INQUILINO" | "USUFRUTTUARIO";
}

export interface UnitaImmobiliare {
  id: string;
  condominioId: string;
  subalterno: number;
  foglio: number;
  particella: number;
  piano: number; // 0 = terra, 1 = primo, etc.
  scala: "A" | "B";
  interno: string;
  destinazioneUso: "ABITAZIONE" | "NEGOZIO" | "CANTINA" | "BOX";
  superficieMq: number;
  proprietarioId: string;
  inquilinoId?: string;
  colonneIdricheCollegate: string[]; // id delle colonne montanti che attraversano l'unità
}

// --- Topologia & Impianti dell'Edificio ---
export interface Impianto {
  id: string;
  condominioId: string;
  tipo: "COLONNA_SCARICO" | "ASCENSORE" | "CALDAIA_CENTRALE" | "AUTOCLAVE" | "LASTRICO_SOLARE" | "TETTO";
  nome: string;
  descrizione: string;
  ubicazione: string;
  unitaServite: string[]; // array di unitaId servite da questo impianto
  fornitoreManutentorePiva: string; // P.IVA del fornitore di riferimento storico
  ultimoInterventoData?: string;
  noteTecniche?: string;
}

// --- Fornitori Qualificati ---
export interface Fornitore {
  partitaIva: string;
  ragioneSociale: string;
  codiceFiscale?: string;
  indirizzo: string;
  telefono: string;
  email: string;
  iban: string;
  categoria: "IDRAULICO" | "ASCENSORISTA" | "ELETTRICISTA" | "PULIZIE" | "SPURGHI" | "EDILE";
  affidabilitaScore: number; // da 0 a 100
  isConvenzionatoLivia: boolean;
  tariffaOrariaStandard?: number;
}

// --- Delibere Assembleari & Fondi Spesa ---
export interface Delibera {
  id: string;
  condominioId: string;
  numeroVerbale: string;
  dataAssemblea: string; // YYYY-MM-DD
  ordineDelGiornoNumero: number;
  titolo: string;
  testoDeliberato: string;
  tabellaApplicabile: TabellaMillesimaleTipo;
  tipoSpesa: "ORDINARIA" | "STRAORDINARIA";
  tettoSpesaAutorizzatoCentesimi: number; // importo autorizzato in centesimi di euro (es. 450000 = 4.500,00 €)
  fornitoreAggiudicatarioPiva?: string;
  stato: "APPROVATA" | "IMPUGNATA" | "ESECUZIONE" | "CONCLUSA";
  quorumFavorevoliMillesimi: number;
}

// --- Ticket dei Residenti ---
export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "CRITICAL";

export interface Ticket {
  id: string;
  condominioId: string;
  unitaId?: string;
  segnalatoreNome: string;
  segnalatoreContatto: string;
  testoSegnalazioneOriginale: string;
  categoriaRilevata: "INFILTRAZIONE_ACQUA" | "BLOCCO_ASCENSORE" | "RISCALDAMENTO" | "PULIZIA_DECORO" | "CONTABILITA" | "ALTRO";
  priorita: TicketPriority;
  slaOre: number;
  scadenzaSla: string; // ISO string
  impiantoCoinvoltoId?: string;
  unitaCoinvolteSovrastanti?: string[];
  fornitoreSuggeritoPiva?: string;
  stato: "RICEVUTO" | "ANALISI_CONTESTO" | "APPROVATO_DA_AMMINISTRATORE" | "ASSEGNATO_FORNITORE" | "RISOLTO";
  bozzaMessaggioFornitore: string;
  bozzaRispostaCondomino: string;
  confidenceScore: number; // 0.0 - 1.0
  richiedeSupervisioneUmana: boolean;
  motivoSupervisione?: string;
  createdAt: string;
}

// --- Fattura Elettronica & Ripartizione ---
export interface RipartizioneQuotaUnita {
  unitaId: string;
  subalterno: number;
  proprietarioNome: string;
  millesimi: number;
  quotaCentesimi: number;
  quotaEuroFormatted: string;
}

export interface RipartizioneFatturaResult {
  fatturaNumero: string;
  dataDocumento: string;
  fornitoreRagioneSociale: string;
  fornitorePiva: string;
  importoTotaleCentesimi: number;
  importoTotaleEuroFormatted: string;
  tabellaMillesimaleUsata: TabellaMillesimaleTipo;
  deliberaCollegataId?: string;
  anomalieRilevate: AnomaliaFattura[];
  approvabileInAutomatico: boolean;
  quoteUnita: RipartizioneQuotaUnita[];
  sommaQuoteCentesimi: number;
  quadraturaPerfetta: boolean; // true se sommaQuoteCentesimi === importoTotaleCentesimi
}

export interface AnomaliaFattura {
  codice: "FORNITORE_NON_CENSITO" | "BUDGET_DELIBERA_SUPERATO" | "IBAN_NON_CORRISPONDENTE" | "TARIFFA_ANOMALA" | "DUPLICATO_PROBABILE";
  severita: "WARNING" | "BLOCKING";
  descrizione: string;
  dettaglioValori?: {
    atteso: string | number;
    rilevato: string | number;
  };
}
