/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { NextResponse } from "next/server";
import { 
  SEED_CONDOMINIO, 
  SEED_UNITA, 
  SEED_SOGGETTI, 
  SEED_TABELLE, 
  SEED_IMPIANTI, 
  SEED_FORNITORI, 
  SEED_DELIBERE 
} from "@/domain/seed_data";

export async function GET() {
  return NextResponse.json({
    condominio: SEED_CONDOMINIO,
    unita: SEED_UNITA,
    soggetti: SEED_SOGGETTI,
    tabelleMillesimali: SEED_TABELLE,
    impianti: SEED_IMPIANTI,
    fornitori: SEED_FORNITORI,
    delibere: SEED_DELIBERE,
  });
}
