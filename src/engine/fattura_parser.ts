/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { XMLParser } from "fast-xml-parser";
import { parseEuroToCentesimi } from "../domain/math_utils";

export interface ParsedFatturaPA {
  numeroDocumento: string;
  dataDocumento: string; // YYYY-MM-DD
  tipoDocumento: string; // TD01 (fattura ordinaria), etc.
  importoTotaleCentesimi: number;
  imponibileCentesimi: number;
  impostaIvaCentesimi: number;
  aliquotaIva: number;
  
  // Fornitore (Cedente/Prestatore)
  fornitorePiva: string;
  fornitoreCodiceFiscale?: string;
  fornitoreDenominazione: string;
  fornitoreIban?: string;
  
  // Condominio Committente
  committenteCodiceFiscale: string;
  committenteDenominazione?: string;
  
  // Linee di dettaglio
  lineeDettaglio: Array<{
    numeroLinea: number;
    descrizione: string;
    prezzoTotaleCentesimi: number;
  }>;
  
  rawXml: string;
}

/**
 * Parser per lo standard italiano FatturaPA (SDI v1.2 / FPR12 / FPA12)
 */
export function parseFatturaElettronicaXml(xmlContent: string): ParsedFatturaPA {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true, // rimuove namespace come p: o ns2:
    trimValues: true,
    parseTagValue: false, // mantiene le stringhe (es. P.IVA con zero iniziale e IBAN)
  });

  const parsed = parser.parse(xmlContent);
  const root = parsed.FatturaElettronica || parsed;
  const header = root.FatturaElettronicaHeader || {};
  const body = Array.isArray(root.FatturaElettronicaBody) 
    ? root.FatturaElettronicaBody[0] 
    : root.FatturaElettronicaBody || {};

  // 1. Dati Fornitore (CedentePrestatore)
  const cedente = header.CedentePrestatore || {};
  const datiAnagraficiCedente = cedente.DatiAnagrafici || {};
  const idFiscaleCedente = datiAnagraficiCedente.IdFiscaleIVA || {};
  const rawPiva = String(idFiscaleCedente.IdCodice || "").trim();
  // In Italia la Partita IVA è una stringa numerica di 11 cifre (preserva eventuale zero iniziale)
  const piva = /^\d+$/.test(rawPiva) && rawPiva.length < 11 
    ? rawPiva.padStart(11, "0") 
    : rawPiva;
  const cfCedente = datiAnagraficiCedente.CodiceFiscale ? String(datiAnagraficiCedente.CodiceFiscale).trim() : undefined;
  
  const anagraficaCedente = datiAnagraficiCedente.Anagrafica || {};
  const denominazioneCedente = String(
    anagraficaCedente.Denominazione || 
    `${anagraficaCedente.Nome || ""} ${anagraficaCedente.Cognome || ""}`.trim() || 
    "Fornitore Non Denominato"
  );

  // 2. Dati Committente (CessionarioCommittente - Condominio)
  const committente = header.CessionarioCommittente || {};
  const datiAnagraficiComm = committente.DatiAnagrafici || {};
  const cfCommittente = String(
    datiAnagraficiComm.CodiceFiscale || 
    datiAnagraficiComm.IdFiscaleIVA?.IdCodice || 
    ""
  ).trim();

  // 3. Dati Generali Documento
  const datiGenerali = body.DatiGenerali || {};
  const doc = datiGenerali.DatiGeneraliDocumento || {};
  const numeroDocumento = String(doc.Numero || "Senza-Numero").trim();
  const dataDocumento = String(doc.Data || new Date().toISOString().slice(0, 10)).trim();
  const tipoDocumento = String(doc.TipoDocumento || "TD01").trim();

  // 4. Linee Dettaglio Beni/Servizi
  const beniServizi = body.DatiBeniServizi || {};
  const rawLinee = beniServizi.DettaglioLinee 
    ? (Array.isArray(beniServizi.DettaglioLinee) ? beniServizi.DettaglioLinee : [beniServizi.DettaglioLinee])
    : [];

  const lineeDettaglio = rawLinee.map((linea: any, idx: number) => ({
    numeroLinea: Number(linea.NumeroLinea || idx + 1),
    descrizione: String(linea.Descrizione || "Voce senza descrizione"),
    prezzoTotaleCentesimi: parseEuroToCentesimi(linea.PrezzoTotale ?? linea.PrezzoUnitario ?? 0),
  }));

  // 5. Importi e IVA
  const riepilogo = beniServizi.DatiRiepilogo 
    ? (Array.isArray(beniServizi.DatiRiepilogo) ? beniServizi.DatiRiepilogo[0] : beniServizi.DatiRiepilogo)
    : {};
  
  const imponibileCentesimi = parseEuroToCentesimi(riepilogo.ImponibileImporto ?? 0);
  const impostaIvaCentesimi = parseEuroToCentesimi(riepilogo.Imposta ?? 0);
  const aliquotaIva = Number(riepilogo.AliquotaIVA ?? 22.0);

  // Totale: se presente esplicitamente in DatiGeneraliDocumento, usa quello, altrimenti imponibile + imposta
  let importoTotaleCentesimi = doc.ImportoTotaleDocumento 
    ? parseEuroToCentesimi(doc.ImportoTotaleDocumento)
    : (imponibileCentesimi + impostaIvaCentesimi);

  // 6. Dati Pagamento (IBAN)
  const datiPagamento = body.DatiPagamento 
    ? (Array.isArray(body.DatiPagamento) ? body.DatiPagamento[0] : body.DatiPagamento)
    : {};
  const dettaglioPagamento = datiPagamento.DettaglioPagamento
    ? (Array.isArray(datiPagamento.DettaglioPagamento) ? datiPagamento.DettaglioPagamento[0] : datiPagamento.DettaglioPagamento)
    : {};
  const fornitoreIban = dettaglioPagamento.IBAN ? String(dettaglioPagamento.IBAN).trim() : undefined;

  return {
    numeroDocumento,
    dataDocumento,
    tipoDocumento,
    importoTotaleCentesimi,
    imponibileCentesimi,
    impostaIvaCentesimi,
    aliquotaIva,
    fornitorePiva: piva,
    fornitoreCodiceFiscale: cfCedente,
    fornitoreDenominazione: denominazioneCedente,
    fornitoreIban,
    committenteCodiceFiscale: cfCommittente,
    lineeDettaglio,
    rawXml: xmlContent,
  };
}

/**
 * Generatore di XML FatturaPA di esempio per test e demo live
 */
export function generateSampleFatturaXml(params: {
  numero: string;
  data: string;
  pivaFornitore: string;
  denominazioneFornitore: string;
  cfCondominio: string;
  descrizioneIntervento: string;
  imponibile: number;
  aliquotaIva?: number;
  iban?: string;
}): string {
  const aliquota = params.aliquotaIva ?? 22;
  const imposta = (params.imponibile * aliquota) / 100;
  const totale = params.imponibile + imposta;

  return `<?xml version="1.0" encoding="UTF-8"?>
<p:FatturaElettronica xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2" versione="FPR12">
  <FatturaElettronicaHeader>
    <DatiTrasmissione>
      <IdTrasmittente>
        <IdPaese>IT</IdPaese>
        <IdCodice>${params.pivaFornitore}</IdCodice>
      </IdTrasmittente>
      <ProgressivoInvio>00042</ProgressivoInvio>
      <FormatoTrasmissione>FPR12</FormatoTrasmissione>
      <CodiceDestinatario>0000000</CodiceDestinatario>
    </DatiTrasmissione>
    <CedentePrestatore>
      <DatiAnagrafici>
        <IdFiscaleIVA>
          <IdPaese>IT</IdPaese>
          <IdCodice>${params.pivaFornitore}</IdCodice>
        </IdFiscaleIVA>
        <Anagrafica>
          <Denominazione>${params.denominazioneFornitore}</Denominazione>
        </Anagrafica>
        <RegimeFiscale>RF01</RegimeFiscale>
      </DatiAnagrafici>
      <Sede>
        <Indirizzo>Via Milano 1</Indirizzo>
        <CAP>20100</CAP>
        <Comune>Milano</Comune>
        <Provincia>MI</Provincia>
        <Nazione>IT</Nazione>
      </Sede>
    </CedentePrestatore>
    <CessionarioCommittente>
      <DatiAnagrafici>
        <CodiceFiscale>${params.cfCondominio}</CodiceFiscale>
        <Anagrafica>
          <Denominazione>Condominio Committente</Denominazione>
        </Anagrafica>
      </DatiAnagrafici>
      <Sede>
        <Indirizzo>Ripa di Porta Ticinese 84</Indirizzo>
        <CAP>20143</CAP>
        <Comune>Milano</Comune>
        <Provincia>MI</Provincia>
        <Nazione>IT</Nazione>
      </Sede>
    </CessionarioCommittente>
  </FatturaElettronicaHeader>
  <FatturaElettronicaBody>
    <DatiGenerali>
      <DatiGeneraliDocumento>
        <TipoDocumento>TD01</TipoDocumento>
        <Divisa>EUR</Divisa>
        <Data>${params.data}</Data>
        <Numero>${params.numero}</Numero>
        <ImportoTotaleDocumento>${totale.toFixed(2)}</ImportoTotaleDocumento>
      </DatiGeneraliDocumento>
    </DatiGenerali>
    <DatiBeniServizi>
      <DettaglioLinee>
        <NumeroLinea>1</NumeroLinea>
        <Descrizione>${params.descrizioneIntervento}</Descrizione>
        <Quantita>1.00</Quantita>
        <PrezzoUnitario>${params.imponibile.toFixed(2)}</PrezzoUnitario>
        <PrezzoTotale>${params.imponibile.toFixed(2)}</PrezzoTotale>
        <AliquotaIVA>${aliquota.toFixed(2)}</AliquotaIVA>
      </DettaglioLinee>
      <DatiRiepilogo>
        <AliquotaIVA>${aliquota.toFixed(2)}</AliquotaIVA>
        <ImponibileImporto>${params.imponibile.toFixed(2)}</ImponibileImporto>
        <Imposta>${imposta.toFixed(2)}</Imposta>
        <EsigibilitaIVA>I</EsigibilitaIVA>
      </DatiRiepilogo>
    </DatiBeniServizi>
    <DatiPagamento>
      <CondizioniPagamento>TP02</CondizioniPagamento>
      <DettaglioPagamento>
        <ModalitaPagamento>MP05</ModalitaPagamento>
        <ImportoPagamento>${totale.toFixed(2)}</ImportoPagamento>
        ${params.iban ? `<IBAN>${params.iban}</IBAN>` : ""}
      </DettaglioPagamento>
    </DatiPagamento>
  </FatturaElettronicaBody>
</p:FatturaElettronica>`;
}
