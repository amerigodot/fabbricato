/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { NextRequest, NextResponse } from "next/server";
import { interrogaKnowledgeBaseCondominio } from "@/engine/copilot_rag";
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
    const domanda = String(body.domanda || "").trim();
    if (!domanda) {
      return NextResponse.json({ error: "La domanda è obbligatoria" }, { status: 400 });
    }

    const result = interrogaKnowledgeBaseCondominio(domanda, {
      condominio: SEED_CONDOMINIO,
      unita: SEED_UNITA,
      soggetti: SEED_SOGGETTI,
      tabelleMillesimali: SEED_TABELLE,
      impianti: SEED_IMPIANTI,
      fornitori: SEED_FORNITORI,
      delibere: SEED_DELIBERE,
    });

    return NextResponse.json({ result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Errore durante la consultazione della knowledge base" }, { status: 500 });
  }
}
