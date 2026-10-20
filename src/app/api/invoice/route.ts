/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { NextRequest, NextResponse } from "next/server";
import { parseFatturaElettronicaXml, generateSampleFatturaXml } from "@/engine/fattura_parser";
import { riconciliaFattura } from "@/engine/reconciler";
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
    let xmlContent = body.xmlContent;

    // Se richiesto uno scenario predefinito
    if (body.scenario) {
      if (body.scenario === "VALID") {
        xmlContent = generateSampleFatturaXml({
          numero: "FPA-2024-001",
          data: "2024-04-05",
          pivaFornitore: "08392110965",
          denominazioneFornitore: "Idraulica Navigli di Mario Brambilla",
          cfCondominio: SEED_CONDOMINIO.codiceFiscale,
          descrizioneIntervento: "Riparazione straordinaria colonna scarico Scala A come da delibera",
          imponibile: 1750.00,
          iban: "IT78B0200801643000100234567",
        });
      } else if (body.scenario === "OVER_BUDGET") {
        xmlContent = generateSampleFatturaXml({
          numero: "FPA-2024-002",
          data: "2024-04-10",
          pivaFornitore: "08392110965",
          denominazioneFornitore: "Idraulica Navigli di Mario Brambilla",
          cfCondominio: SEED_CONDOMINIO.codiceFiscale,
          descrizioneIntervento: "Riparazione straordinaria colonna scarico Scala A con opere impreviste",
          imponibile: 2500.00, // Totale oltre il tetto di 2.196,00 €
          iban: "IT78B0200801643000100234567",
        });
      } else if (body.scenario === "FRAUD_IBAN") {
        xmlContent = generateSampleFatturaXml({
          numero: "FPA-2024-003",
          data: "2024-04-12",
          pivaFornitore: "08392110965",
          denominazioneFornitore: "Idraulica Navigli di Mario Brambilla",
          cfCondominio: SEED_CONDOMINIO.codiceFiscale,
          descrizioneIntervento: "Manutenzione ordinaria ascensore e idraulica",
          imponibile: 650.00,
          iban: "IT99X0000000000000000000000", // IBAN disallineato
        });
      }
    }

    if (!xmlContent) {
      return NextResponse.json({ error: "Fornire xmlContent o scenario valido" }, { status: 400 });
    }

    const parsed = parseFatturaElettronicaXml(xmlContent);
    const result = riconciliaFattura(parsed, {
      condominio: SEED_CONDOMINIO,
      unita: SEED_UNITA,
      soggetti: SEED_SOGGETTI,
      tabelleMillesimali: SEED_TABELLE,
      impianti: SEED_IMPIANTI,
      fornitori: SEED_FORNITORI,
      delibere: SEED_DELIBERE,
    });

    return NextResponse.json({
      parsed,
      reconciliation: result,
      xmlContent,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Errore elaborazione fattura" }, { status: 500 });
  }
}
