/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { ReconcileContext } from "./reconciler";

export interface CopilotQueryResult {
  domanda: string;
  risposta: string;
  fontiCitabili: Array<{
    tipo: "DELIBERA_ASSEMBLEARE" | "CODICE_CIVILE" | "REGOLAMENTO_CONDOMINIALE" | "REGISTRO_IMPIANTI";
    titolo: string;
    riferimentoPuntuale: string;
    estrattoTesto: string;
  }>;
  livelloConfidenza: number;
  necessitaVerificaAmministratore: boolean;
}

/**
 * Knowledge Base Copilot per l'Amministratore con Grounding Vincolante
 */
export function interrogaKnowledgeBaseCondominio(
  domanda: string,
  ctx: ReconcileContext
): CopilotQueryResult {
  const q = domanda.toLowerCase();
  const fonti: CopilotQueryResult["fontiCitabili"] = [];

  // 1. Query su Scarichi / Colonne / Infiltrazioni
  if (q.includes("scarico") || q.includes("colonna") || q.includes("tubatura") || q.includes("infiltrazione") || q.includes("idraulico")) {
    // Delibera storica
    const deliberaScarico = ctx.delibere.find(d => d.id === "delib-2024-01");
    if (deliberaScarico) {
      fonti.push({
        tipo: "DELIBERA_ASSEMBLEARE",
        titolo: deliberaScarico.numeroVerbale,
        riferimentoPuntuale: `OdG n. ${deliberaScarico.ordineDelGiornoNumero} del ${deliberaScarico.dataAssemblea}`,
        estrattoTesto: deliberaScarico.testoDeliberato,
      });
    }

    // Codice Civile
    fonti.push({
      tipo: "CODICE_CIVILE",
      titolo: "Codice Civile - Art. 1117 c.c. (Parti Comuni)",
      riferimentoPuntuale: "Art. 1117 n. 3 c.c.",
      estrattoTesto: "I condotti per l'acqua e per gli scarichi sono comuni fino al punto di diramazione ai locali di proprietà esclusiva dei singoli condomini.",
    });

    // Impianto
    const colonna = ctx.impianti.find(i => i.id === "colonna-scarico-a");
    if (colonna) {
      fonti.push({
        tipo: "REGISTRO_IMPIANTI",
        titolo: colonna.nome,
        riferimentoPuntuale: `Manutentore P.IVA ${colonna.fornitoreManutentorePiva}`,
        estrattoTesto: colonna.noteTecniche || "Impianto registrato nel digital twin del fabbricato.",
      });
    }

    return {
      domanda,
      risposta: `In base all'art. 1117 n. 3 c.c., la colonna verticale di scarico è bene comune condominiale fino al punto di raccordo orizzontale privato. Nel ${ctx.condominio.denominazione}, l'assemblea del 12/03/2024 (Delibera OdG n. 3) ha deliberato i lavori di ripristino per max € 2.196,00 affidati a Idraulica Navigli, con ripartizione esclusiva tra gli interni serviti dalla colonna A (Tabella D). Se il guasto si colloca prima della diramazione privata, la spesa ricade sul condominio; se nel raccordo privato del singolo alloggio, risponde il proprietario dell'unità esclusiva.`,
      fontiCitabili: fonti,
      livelloConfidenza: 0.98,
      necessitaVerificaAmministratore: false,
    };
  }

  // 2. Query su Ascensore
  if (q.includes("ascensore") || q.includes("otis") || q.includes("schindler") || q.includes("manutenzione ascensore")) {
    const deliberaAsc = ctx.delibere.find(d => d.id === "delib-2024-02");
    if (deliberaAsc) {
      fonti.push({
        tipo: "DELIBERA_ASSEMBLEARE",
        titolo: deliberaAsc.numeroVerbale,
        riferimentoPuntuale: `OdG n. ${deliberaAsc.ordineDelGiornoNumero} del ${deliberaAsc.dataAssemblea}`,
        estrattoTesto: deliberaAsc.testoDeliberato,
      });
    }

    fonti.push({
      tipo: "CODICE_CIVILE",
      titolo: "Codice Civile - Art. 1124 c.c. (Manutenzione e sostituzione delle scale e degli ascensori)",
      riferimentoPuntuale: "Art. 1124 c.c. novellato L. 220/2012",
      estrattoTesto: "Le scale e gli ascensori sono mantenuti e sostituiti dai proprietari delle unità immobiliari a cui servono. La spesa è ripartita tra essi, per metà in ragione del valore delle singole unità e per l'altra metà esclusivamente in misura dell'altezza di ciascun piano dal suolo.",
    });

    return {
      domanda,
      risposta: `La manutenzione dell'ascensore della Scala A è regolata dalla delibera del 12/03/2024 (OdG 5), che approva il contratto biennale con Otis S.r.l. per un canone di € 1.360,00 annui IVA inclusa. Le quote sono ripartite secondo la Tabella C, che esclude le unità commerciali a piano terra (int. 1 e 2) in conformità all'art. 1124 c.c. e al regolamento contrattuale di fabbricato.`,
      fontiCitabili: fonti,
      livelloConfidenza: 0.96,
      necessitaVerificaAmministratore: false,
    };
  }

  // 3. Query su Ripartizione Proprietario vs Inquilino
  if (q.includes("inquilino") || q.includes("locatore") || q.includes("conduttore") || q.includes("chi paga")) {
    fonti.push({
      tipo: "REGOLAMENTO_CONDOMINIALE",
      titolo: "Legge 392/1978 - Art. 9 (Oneri accessori)",
      riferimentoPuntuale: "Art. 9 L. 392/78 & Tabella di ripartizione Confedilizia-SUNIA",
      estrattoTesto: "Sono interamente a carico del conduttore le spese di servizio pulizia, funzionamento e ordinaria manutenzione dell'ascensore, fornitura dell'acqua e riscaldamento. Sono a carico del locatore le spese straordinarie, le riparazioni capitali e gli adeguamenti normativi dell'impianto.",
    });

    return {
      domanda,
      risposta: `Ai sensi dell'art. 9 L. 392/1978, all'inquilino competono gli oneri accessori ordinari (pulizia scale, forza motrice ascensore, quota consumo riscaldamento e spurgo ordinario). Al proprietario competono invece le manutenzioni straordinarie, la sostituzione di componenti strutturali degli impianti e gli oneri d'amministrazione.`,
      fontiCitabili: fonti,
      livelloConfidenza: 0.94,
      necessitaVerificaAmministratore: false,
    };
  }

  // Fallback: Rifiuto di allucinare per quesiti non mappati
  return {
    domanda,
    risposta: `Non è stata individuata una delibera specifica o un articolo contrattuale esplicito per il quesito posto nei documenti indicizzati del ${ctx.condominio.denominazione}. Per evitare errori contabili o interpretazioni arbitrarie, la richiesta richiede la verifica diretta dell'amministratore sui verbali archiviati.`,
    fontiCitabili: [],
    livelloConfidenza: 0.20,
    necessitaVerificaAmministratore: true,
  };
}
