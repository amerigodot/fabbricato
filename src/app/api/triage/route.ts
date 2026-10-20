/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { NextRequest, NextResponse } from "next/server";
import { analizzaRichiestaResidente } from "@/engine/triage";
import { 
  SEED_CONDOMINIO, 
  SEED_UNITA, 
  SEED_SOGGETTI, 
  SEED_TABELLE, 
  SEED_IMPIANTI, 
  SEED_FORNITORI, 
  SEED_DELIBERE 
} from "@/domain/seed_data";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const testoMessaggio = String(body.testoMessaggio || "").trim();
    if (!testoMessaggio) {
      return NextResponse.json({ error: "Il testo della segnalazione è obbligatorio" }, { status: 400 });
    }

    const ticket = analizzaRichiestaResidente({
      condominioId: SEED_CONDOMINIO.id,
      testoMessaggio,
      segnalatoreNome: body.segnalatoreNome || "Condòmino Residente",
      segnalatoreContatto: body.segnalatoreContatto,
    }, {
      condominio: SEED_CONDOMINIO,
      unita: SEED_UNITA,
      soggetti: SEED_SOGGETTI,
      tabelleMillesimali: SEED_TABELLE,
      impianti: SEED_IMPIANTI,
      fornitori: SEED_FORNITORI,
      delibere: SEED_DELIBERE,
    });

    return NextResponse.json({ ticket });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Errore durante il triage" }, { status: 500 });
  }
}
