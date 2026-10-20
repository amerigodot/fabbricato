/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { UnitaImmobiliare, Impianto, Soggetto } from "../domain/types";

export interface SpatialTopologyContext {
  unita: UnitaImmobiliare[];
  impianti: Impianto[];
  soggetti: Soggetto[];
}

export interface UnitaConnessa {
  unita: UnitaImmobiliare;
  proprietario?: Soggetto;
  inquilino?: Soggetto;
  relazione: "STESSA_UNITA" | "PIANO_SUPERIORE" | "PIANO_INFERIORE" | "STESSA_COLONNA";
}

export interface RisoluzioneSpazialeResult {
  unitaTarget?: UnitaImmobiliare;
  proprietarioTarget?: Soggetto;
  inquilinoTarget?: Soggetto;
  unitaSovrastante?: UnitaConnessa;
  unitaSottostante?: UnitaConnessa;
  colonneIdricheCoinvolte: Impianto[];
  tutteUnitaSuColonna: UnitaConnessa[];
}

/**
 * Risolve la topologia 3D del condominio:
 * - Individua le unità fisicamente adiacenti (sopra/sotto)
 * - Mappa le colonne montanti verticali che attraversano gli alloggi
 */
export function risolviTopologiaSpaziale(
  unitaIdOrInterno: string,
  scala: "A" | "B" | undefined,
  ctx: SpatialTopologyContext
): RisoluzioneSpazialeResult {
  const soggettiMap = new Map(ctx.soggetti.map(s => [s.id, s]));

  // Trova unità target per ID o per numero interno (+ eventuale scala)
  const unitaTarget = ctx.unita.find(u => {
    if (u.id === unitaIdOrInterno) return true;
    if (u.interno.toLowerCase() === unitaIdOrInterno.toLowerCase()) {
      if (scala) return u.scala === scala;
      return true;
    }
    return false;
  });

  if (!unitaTarget) {
    return {
      colonneIdricheCoinvolte: [],
      tutteUnitaSuColonna: [],
    };
  }

  const proprietarioTarget = soggettiMap.get(unitaTarget.proprietarioId);
  const inquilinoTarget = unitaTarget.inquilinoId ? soggettiMap.get(unitaTarget.inquilinoId) : undefined;

  // Unità al piano superiore (stessa scala, piano + 1)
  const targetPianoSup = ctx.unita.find(u => 
    u.scala === unitaTarget.scala && 
    u.piano === unitaTarget.piano + 1
  );

  let unitaSovrastante: UnitaConnessa | undefined;
  if (targetPianoSup) {
    unitaSovrastante = {
      unita: targetPianoSup,
      proprietario: soggettiMap.get(targetPianoSup.proprietarioId),
      inquilino: targetPianoSup.inquilinoId ? soggettiMap.get(targetPianoSup.inquilinoId) : undefined,
      relazione: "PIANO_SUPERIORE",
    };
  }

  // Unità al piano inferiore (stessa scala, piano - 1)
  const targetPianoInf = ctx.unita.find(u => 
    u.scala === unitaTarget.scala && 
    u.piano === unitaTarget.piano - 1
  );

  let unitaSottostante: UnitaConnessa | undefined;
  if (targetPianoInf) {
    unitaSottostante = {
      unita: targetPianoInf,
      proprietario: soggettiMap.get(targetPianoInf.proprietarioId),
      inquilino: targetPianoInf.inquilinoId ? soggettiMap.get(targetPianoInf.inquilinoId) : undefined,
      relazione: "PIANO_INFERIORE",
    };
  }

  // Colonne idriche che attraversano questa unità
  const colonneIdricheCoinvolte = ctx.impianti.filter(imp => 
    imp.tipo === "COLONNA_SCARICO" && 
    imp.unitaServite.includes(unitaTarget.id)
  );

  // Tutte le unità collegate alle stesse colonne
  const unitaColonnaIds = new Set<string>();
  for (const col of colonneIdricheCoinvolte) {
    for (const uid of col.unitaServite) {
      if (uid !== unitaTarget.id) unitaColonnaIds.add(uid);
    }
  }

  const tutteUnitaSuColonna: UnitaConnessa[] = [];
  for (const uid of unitaColonnaIds) {
    const u = ctx.unita.find(item => item.id === uid);
    if (u) {
      tutteUnitaSuColonna.push({
        unita: u,
        proprietario: soggettiMap.get(u.proprietarioId),
        inquilino: u.inquilinoId ? soggettiMap.get(u.inquilinoId) : undefined,
        relazione: "STESSA_COLONNA",
      });
    }
  }

  return {
    unitaTarget,
    proprietarioTarget,
    inquilinoTarget,
    unitaSovrastante,
    unitaSottostante,
    colonneIdricheCoinvolte,
    tutteUnitaSuColonna,
  };
}
