/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

/**
 * Largest Remainder Method (Hare-Niemeyer / Hamilton)
 * 
 * Garantisce una ripartizione millesimale esatta al centesimo:
 * - Nessun drift di floating point
 * - La somma delle quote dei singoli condòmini coincide SEMPRE esattamente
 *   con l'importo totale della fattura (somma == totale al centesimo).
 * 
 * @param totaleCentesimi Importo totale della spesa espresso in centesimi di euro (es. 125034 = 1.250,34 €)
 * @param quoteMillesimi Mappa unitaId -> millesimi (es. "sub-3": 74.25)
 * @param totaleMillesimi Di norma 1000.000, oppure il totale dei soli partecipanti alla colonna/scala
 */
export function calcolaRipartizioneMillesimaleEsatta(
  totaleCentesimi: number,
  quoteMillesimi: Record<string, number>,
  totaleMillesimi: number = 1000.0
): Record<string, number> {
  const entries = Object.entries(quoteMillesimi);
  if (entries.length === 0) return {};
  if (totaleCentesimi === 0) {
    const res: Record<string, number> = {};
    for (const [id] of entries) res[id] = 0;
    return res;
  }

  interface Allocazione {
    unitaId: string;
    millesimi: number;
    quotaIntera: number;
    resto: number;
  }

  let sommaAllocata = 0;
  const allocazioni: Allocazione[] = [];

  for (const [unitaId, millesimi] of entries) {
    if (millesimi <= 0) {
      allocazioni.push({ unitaId, millesimi, quotaIntera: 0, resto: 0 });
      continue;
    }
    // Quota esatta continua in centesimi
    const quotaContinua = (totaleCentesimi * millesimi) / totaleMillesimi;
    const quotaIntera = Math.floor(quotaContinua);
    const resto = quotaContinua - quotaIntera;

    allocazioni.push({
      unitaId,
      millesimi,
      quotaIntera,
      resto,
    });
    sommaAllocata += quotaIntera;
  }

  // Centesimi rimanenti da distribuire
  let centesimiRimanenti = totaleCentesimi - sommaAllocata;

  // Ordiniamo per resto decrescente (e in caso di parità per millesimi decrescenti, poi ID deterministico)
  allocazioni.sort((a, b) => {
    if (Math.abs(b.resto - a.resto) > 1e-9) {
      return b.resto - a.resto;
    }
    if (Math.abs(b.millesimi - a.millesimi) > 1e-9) {
      return b.millesimi - a.millesimi;
    }
    return a.unitaId.localeCompare(b.unitaId);
  });

  // Distribuzione di 1 centesimo a chi ha il maggior resto
  for (let i = 0; i < allocazioni.length && centesimiRimanenti > 0; i++) {
    allocazioni[i].quotaIntera += 1;
    centesimiRimanenti -= 1;
  }

  // Costruzione risultato finale
  const result: Record<string, number> = {};
  for (const alloc of allocazioni) {
    result[alloc.unitaId] = alloc.quotaIntera;
  }

  return result;
}

/**
 * Converte centesimi di euro in stringa formattata italiana (es. 125034 -> "1.250,34 €")
 */
export function formatEuro(centesimi: number): string {
  const euro = centesimi / 100;
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(euro);
}

/**
 * Converte stringa o numero euro in centesimi interi
 * Supporta sia il formato standard XML/DB (es. "2135.00") 
 * che il formato localizzato italiano (es. "2.135,00 €" o "2135,00")
 */
export function parseEuroToCentesimi(val: string | number): number {
  if (typeof val === "number") {
    return Math.round(val * 100);
  }
  let str = String(val).replace(/€/g, "").trim();
  if (!str) return 0;

  // Se contiene virgola, è formato italiano (es. "2.135,00" o "1250,50")
  if (str.includes(",")) {
    str = str.replace(/\./g, "").replace(/,/g, ".");
  }
  // Se non contiene virgola ma contiene punto (es. "2135.00"), è già standard decimal
  
  const parsed = parseFloat(str);
  if (isNaN(parsed)) return 0;
  return Math.round(parsed * 100);
}
