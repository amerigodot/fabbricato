/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { 
  Condominio, 
  Fornitore, 
  Delibera, 
  TabellaMillesimale, 
  UnitaImmobiliare, 
  Soggetto,
  RipartizioneFatturaResult, 
  AnomaliaFattura, 
  RipartizioneQuotaUnita,
  TabellaMillesimaleTipo,
  Impianto
} from "../domain/types";
import { ParsedFatturaPA } from "./fattura_parser";
import { calcolaRipartizioneMillesimaleEsatta, formatEuro } from "../domain/math_utils";

export interface ReconcileContext {
  condominio: Condominio;
  fornitori: Fornitore[];
  delibere: Delibera[];
  tabelleMillesimali: TabellaMillesimale[];
  unita: UnitaImmobiliare[];
  soggetti: Soggetto[];
  impianti: Impianto[];
}

/**
 * Motore di Riconciliazione ed Evaluation Fatture Fornitori
 * 
 * - Verifica legittimità fornitore e coerenza IBAN
 * - Effettua matching semantico/relazionale con delibere assembleari e fondi spesa
 * - Rileva anomalie di budget e tariffe
 * - Esegue la ripartizione millesimale esatta al centesimo
 */
export function riconciliaFattura(
  fattura: ParsedFatturaPA,
  ctx: ReconcileContext
): RipartizioneFatturaResult {
  const anomalie: AnomaliaFattura[] = [];

  // 1. Controllo Committente
  if (fattura.committenteCodiceFiscale !== ctx.condominio.codiceFiscale) {
    anomalie.push({
      codice: "FORNITORE_NON_CENSITO",
      severita: "BLOCKING",
      descrizione: `Codice Fiscale committente (${fattura.committenteCodiceFiscale}) non corrisponde al condominio (${ctx.condominio.codiceFiscale})`,
      dettaglioValori: {
        atteso: ctx.condominio.codiceFiscale,
        rilevato: fattura.committenteCodiceFiscale,
      },
    });
  }

  // 2. Controllo Fornitore e IBAN
  const fornitore = ctx.fornitori.find(f => f.partitaIva === fattura.fornitorePiva);
  if (!fornitore) {
    anomalie.push({
      codice: "FORNITORE_NON_CENSITO",
      severita: "BLOCKING",
      descrizione: `La Partita IVA ${fattura.fornitorePiva} (${fattura.fornitoreDenominazione}) non risulta nell'albo fornitori approvati del condominio.`,
      dettaglioValori: {
        atteso: "Fornitore censito",
        rilevato: fattura.fornitorePiva,
      },
    });
  } else {
    // Verifica IBAN antifrode
    if (fattura.fornitoreIban && fornitore.iban && fattura.fornitoreIban !== fornitore.iban) {
      anomalie.push({
        codice: "IBAN_NON_CORRISPONDENTE",
        severita: "BLOCKING",
        descrizione: `L'IBAN indicato in fattura (${fattura.fornitoreIban}) differisce dall'IBAN contrattuale registrato (${fornitore.iban}). Possibile tentativo di frode o cambio conto non comunicato.`,
        dettaglioValori: {
          atteso: fornitore.iban,
          rilevato: fattura.fornitoreIban,
        },
      });
    }
  }

  // 3. Matching con Delibera Assembleare
  let deliberaMatch: Delibera | undefined = undefined;
  
  // Cerchiamo prima per fornitore assegnatario + parole chiave nella descrizione
  const descrizioni = fattura.lineeDettaglio.map(l => l.descrizione.toLowerCase()).join(" ");
  
  for (const delibera of ctx.delibere) {
    if (delibera.stato === "APPROVATA" || delibera.stato === "ESECUZIONE") {
      const matchFornitore = delibera.fornitoreAggiudicatarioPiva === fattura.fornitorePiva;
      const matchTesto = 
        descrizioni.includes("colonna") && delibera.testoDeliberato.toLowerCase().includes("colonna") ||
        descrizioni.includes("ascensore") && delibera.testoDeliberato.toLowerCase().includes("ascensore") ||
        descrizioni.includes("caldaia") && delibera.testoDeliberato.toLowerCase().includes("caldaia");

      if (matchFornitore || matchTesto) {
        deliberaMatch = delibera;
        break;
      }
    }
  }

  // 4. Verifica Tetto di Spesa / Budget
  if (deliberaMatch) {
    if (fattura.importoTotaleCentesimi > deliberaMatch.tettoSpesaAutorizzatoCentesimi) {
      const diffCentesimi = fattura.importoTotaleCentesimi - deliberaMatch.tettoSpesaAutorizzatoCentesimi;
      anomalie.push({
        codice: "BUDGET_DELIBERA_SUPERATO",
        severita: "BLOCKING",
        descrizione: `L'importo della fattura (${formatEuro(fattura.importoTotaleCentesimi)}) supera il tetto massimo autorizzato nella delibera assembleare (${formatEuro(deliberaMatch.tettoSpesaAutorizzatoCentesimi)}) di ${formatEuro(diffCentesimi)}. Richiede approvazione straordinaria o storno.`,
        dettaglioValori: {
          atteso: deliberaMatch.tettoSpesaAutorizzatoCentesimi,
          rilevato: fattura.importoTotaleCentesimi,
        },
      });
    }
  }

  // 5. Selezione Tabella Millesimale di Ripartizione
  let tipoTabella: TabellaMillesimaleTipo = "A_PROPRIETA_GENERALE";
  if (deliberaMatch) {
    tipoTabella = deliberaMatch.tabellaApplicabile;
  } else if (descrizioni.includes("ascensore")) {
    tipoTabella = "C_ASCENSORE";
  } else if (descrizioni.includes("scale") || descrizioni.includes("pulizia")) {
    tipoTabella = "B_SCALE";
  }

  const tabella = ctx.tabelleMillesimali.find(t => t.tipo === tipoTabella) || ctx.tabelleMillesimali[0];

  // 6. Calcolo Deterministico Quote Millesimali (Zero floating-point drift)
  const ripartizioneRaw = calcolaRipartizioneMillesimaleEsatta(
    fattura.importoTotaleCentesimi,
    tabella.quote,
    tabella.totaleMillesimi
  );

  // Mappa dei soggetti per lookup veloce
  const soggettiMap = new Map(ctx.soggetti.map(s => [s.id, s]));

  // Costruzione elenco quote per ciascuna unità
  const quoteUnita: RipartizioneQuotaUnita[] = [];
  let sommaQuoteCentesimi = 0;

  for (const unita of ctx.unita) {
    const millesimi = tabella.quote[unita.id] ?? 0;
    const quotaCentesimi = ripartizioneRaw[unita.id] ?? 0;
    sommaQuoteCentesimi += quotaCentesimi;

    const proprietario = soggettiMap.get(unita.proprietarioId);
    const proprietarioNome = proprietario ? `${proprietario.cognome} ${proprietario.nome}` : "N/D";

    quoteUnita.push({
      unitaId: unita.id,
      subalterno: unita.subalterno,
      proprietarioNome,
      millesimi,
      quotaCentesimi,
      quotaEuroFormatted: formatEuro(quotaCentesimi),
    });
  }

  // Ordinamento per subalterno
  quoteUnita.sort((a, b) => a.subalterno - b.subalterno);

  const quadraturaPerfetta = sommaQuoteCentesimi === fattura.importoTotaleCentesimi;
  const haAnomalieBloccanti = anomalie.some(a => a.severita === "BLOCKING");
  const approvabileInAutomatico = quadraturaPerfetta && !haAnomalieBloccanti;

  return {
    fatturaNumero: fattura.numeroDocumento,
    dataDocumento: fattura.dataDocumento,
    fornitoreRagioneSociale: fattura.fornitoreDenominazione,
    fornitorePiva: fattura.fornitorePiva,
    importoTotaleCentesimi: fattura.importoTotaleCentesimi,
    importoTotaleEuroFormatted: formatEuro(fattura.importoTotaleCentesimi),
    tabellaMillesimaleUsata: tipoTabella,
    deliberaCollegataId: deliberaMatch?.id,
    anomalieRilevate: anomalie,
    approvabileInAutomatico,
    quoteUnita,
    sommaQuoteCentesimi,
    quadraturaPerfetta,
  };
}
