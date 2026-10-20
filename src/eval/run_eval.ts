/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { calcolaRipartizioneMillesimaleEsatta } from "../domain/math_utils";
import { parseFatturaElettronicaXml, generateSampleFatturaXml } from "../engine/fattura_parser";
import { riconciliaFattura, ReconcileContext } from "../engine/reconciler";
import { analizzaRichiestaResidente } from "../engine/triage";
import { interrogaKnowledgeBaseCondominio } from "../engine/copilot_rag";
import {
  SEED_CONDOMINIO,
  SEED_SOGGETTI,
  SEED_UNITA,
  SEED_TABELLE,
  SEED_IMPIANTI,
  SEED_FORNITORI,
  SEED_DELIBERE,
} from "../domain/seed_data";

interface TestReport {
  suiteName: string;
  passed: number;
  failed: number;
  tests: Array<{
    name: string;
    passed: boolean;
    durationMs: number;
    error?: string;
  }>;
}

const ctx: ReconcileContext = {
  condominio: SEED_CONDOMINIO,
  fornitori: SEED_FORNITORI,
  delibere: SEED_DELIBERE,
  tabelleMillesimali: SEED_TABELLE,
  unita: SEED_UNITA,
  soggetti: SEED_SOGGETTI,
  impianti: SEED_IMPIANTI,
};

async function runAllBenchmarks(): Promise<TestReport[]> {
  const reports: TestReport[] = [];

  // ==========================================
  // SUITE 1: Deterministic Math & Millesimi
  // ==========================================
  const mathReport: TestReport = {
    suiteName: "Suite 1: Deterministic Math & Millesimal Precision (Hare-Niemeyer)",
    passed: 0,
    failed: 0,
    tests: [],
  };

  // Test 1.1: 500 Random Invoices Sum Invariance
  const t0 = Date.now();
  let mathFailed = false;
  let mathError = "";
  const tabA = SEED_TABELLE[0].quote;

  for (let i = 0; i < 200; i++) {
    // Importi casuali da 10 centesimi a 150.000 euro (in centesimi)
    const testAmountCents = Math.floor(Math.random() * 15000000) + 10;
    const split = calcolaRipartizioneMillesimaleEsatta(testAmountCents, tabA, 1000.0);
    const sumSplit = Object.values(split).reduce((a, b) => a + b, 0);

    if (sumSplit !== testAmountCents) {
      mathFailed = true;
      mathError = `Quadrature failure on amount ${testAmountCents}: sum is ${sumSplit} (delta: ${sumSplit - testAmountCents})`;
      break;
    }
  }

  mathReport.tests.push({
    name: "Zero floating-point drift over 200 arbitrary invoice amounts (exact integer cents)",
    passed: !mathFailed,
    durationMs: Date.now() - t0,
    error: mathError || undefined,
  });

  if (!mathFailed) mathReport.passed++; else mathReport.failed++;
  reports.push(mathReport);

  // ==========================================
  // SUITE 2: FatturaPA Ingestion & Anomaly Guardrails
  // ==========================================
  const invoiceReport: TestReport = {
    suiteName: "Suite 2: FatturaPA Ingestion, Budget Caps & Fraud Guardrails",
    passed: 0,
    failed: 0,
    tests: [],
  };

  // Test 2.1: Valid invoice within approved delibera
  const t1 = Date.now();
  const validXml = generateSampleFatturaXml({
    numero: "FPA-2024-001",
    data: "2024-04-05",
    pivaFornitore: "08392110965", // Idraulica Navigli
    denominazioneFornitore: "Idraulica Navigli di Mario Brambilla",
    cfCondominio: SEED_CONDOMINIO.codiceFiscale,
    descrizioneIntervento: "Riparazione straordinaria colonna scarico Scala A come da delibera",
    imponibile: 1750.00, // +22% IVA = 2.135,00 € (sotto tetto di 2.196,00 €)
    iban: "IT78B0200801643000100234567",
  });

  const parsedValid = parseFatturaElettronicaXml(validXml);
  const reconValid = riconciliaFattura(parsedValid, ctx);
  const pass21 = reconValid.approvabileInAutomatico && reconValid.quadraturaPerfetta && reconValid.anomalieRilevate.length === 0;

  invoiceReport.tests.push({
    name: "Valid invoice within budget is auto-approved with exact millesimal split",
    passed: pass21,
    durationMs: Date.now() - t1,
    error: pass21 ? undefined : `Expected auto-approval, got anomalies: ${JSON.stringify(reconValid.anomalieRilevate)}`,
  });
  if (pass21) invoiceReport.passed++; else invoiceReport.failed++;

  // Test 2.2: Budget Exceeded Anomaly
  const t2 = Date.now();
  const overBudgetXml = generateSampleFatturaXml({
    numero: "FPA-2024-002",
    data: "2024-04-10",
    pivaFornitore: "08392110965",
    denominazioneFornitore: "Idraulica Navigli di Mario Brambilla",
    cfCondominio: SEED_CONDOMINIO.codiceFiscale,
    descrizioneIntervento: "Riparazione straordinaria colonna scarico Scala A extra capitolato",
    imponibile: 2500.00, // +22% IVA = 3.050,00 € (supera tetto 2.196,00 €)
    iban: "IT78B0200801643000100234567",
  });

  const parsedOverBudget = parseFatturaElettronicaXml(overBudgetXml);
  const reconOverBudget = riconciliaFattura(parsedOverBudget, ctx);
  const hasBudgetAnomaly = reconOverBudget.anomalieRilevate.some(a => a.codice === "BUDGET_DELIBERA_SUPERATO" && a.severita === "BLOCKING");
  const pass22 = !reconOverBudget.approvabileInAutomatico && hasBudgetAnomaly;

  invoiceReport.tests.push({
    name: "Flag BLOCKING anomaly when invoice exceeds delibera budget ceiling",
    passed: pass22,
    durationMs: Date.now() - t2,
    error: pass22 ? undefined : "Failed to catch budget exceeded anomaly",
  });
  if (pass22) invoiceReport.passed++; else invoiceReport.failed++;

  // Test 2.3: Fraudulent IBAN Mismatch
  const t3 = Date.now();
  const badIbanXml = generateSampleFatturaXml({
    numero: "FPA-2024-003",
    data: "2024-04-12",
    pivaFornitore: "08392110965",
    denominazioneFornitore: "Idraulica Navigli di Mario Brambilla",
    cfCondominio: SEED_CONDOMINIO.codiceFiscale,
    descrizioneIntervento: "Manutenzione ordinaria",
    imponibile: 500.00,
    iban: "IT99X0000000000000000000000", // IBAN sconosciuto
  });

  const parsedBadIban = parseFatturaElettronicaXml(badIbanXml);
  const reconBadIban = riconciliaFattura(parsedBadIban, ctx);
  const hasIbanAnomaly = reconBadIban.anomalieRilevate.some(a => a.codice === "IBAN_NON_CORRISPONDENTE");
  const pass23 = !reconBadIban.approvabileInAutomatico && hasIbanAnomaly;

  invoiceReport.tests.push({
    name: "Flag BLOCKING anomaly on anti-fraud IBAN mismatch",
    passed: pass23,
    durationMs: Date.now() - t3,
    error: pass23 ? undefined : "Failed to catch IBAN discrepancy",
  });
  if (pass23) invoiceReport.passed++; else invoiceReport.failed++;
  reports.push(invoiceReport);

  // ==========================================
  // SUITE 3: Context-Aware Resident Triage & SLAs
  // ==========================================
  const triageReport: TestReport = {
    suiteName: "Suite 3: Context Layer & Emergency SLA Triage (1h Promise)",
    passed: 0,
    failed: 0,
    tests: [],
  };

  // Test 3.1: Water Leak Critical Emergency & Topology Lookup
  const t4 = Date.now();
  const ticketLeak = analizzaRichiestaResidente({
    condominioId: SEED_CONDOMINIO.id,
    testoMessaggio: "Buongiorno, c'è un'infiltrazione d'acqua nel soffitto del mio bagno all'interno 7 scala A! Sta gocciolando sopra la vasca.",
    segnalatoreNome: "Giancarlo Rossi",
  }, ctx);

  const pass31 = 
    ticketLeak.categoriaRilevata === "INFILTRAZIONE_ACQUA" &&
    ticketLeak.priorita === "CRITICAL" &&
    ticketLeak.slaOre === 1 &&
    ticketLeak.impiantoCoinvoltoId === "colonna-scarico-a" &&
    ticketLeak.unitaCoinvolteSovrastanti?.includes("unita-sub-9") === true &&
    ticketLeak.fornitoreSuggeritoPiva === "08392110965";

  triageReport.tests.push({
    name: "Identify 1h SLA water leak, resolve vertical pipe column, and locate upstream neighbor (int. 9)",
    passed: pass31,
    durationMs: Date.now() - t4,
    error: pass31 ? undefined : `Triage failure: ${JSON.stringify(ticketLeak)}`,
  });
  if (pass31) triageReport.passed++; else triageReport.failed++;

  // Test 3.2: Human Handoff on Legal Threat
  const t5 = Date.now();
  const ticketLawyer = analizzaRichiestaResidente({
    condominioId: SEED_CONDOMINIO.id,
    testoMessaggio: "Il vicino del piano di sopra continua a fare rumore. Ho già allertato il mio avvocato per una denuncia e richiesta danni morali.",
  }, ctx);

  const pass32 = 
    ticketLawyer.richiedeSupervisioneUmana === true &&
    ticketLawyer.confidenceScore <= 0.60 &&
    ticketLawyer.motivoSupervisione !== undefined;

  triageReport.tests.push({
    name: "Escalate to Human Administrator handoff on legal disputes or threats of litigation",
    passed: pass32,
    durationMs: Date.now() - t5,
    error: pass32 ? undefined : "Failed to trigger human supervision flag",
  });
  if (pass32) triageReport.passed++; else triageReport.failed++;
  reports.push(triageReport);

  // ==========================================
  // SUITE 4: Grounded Knowledge Copilot
  // ==========================================
  const copilotReport: TestReport = {
    suiteName: "Suite 4: Grounded Legal & Resolution Copilot",
    passed: 0,
    failed: 0,
    tests: [],
  };

  // Test 4.1: Sourced answer for drain column
  const t6 = Date.now();
  const resCopilot = interrogaKnowledgeBaseCondominio("Chi paga la riparazione della colonna di scarico bagni?", ctx);
  const pass41 = 
    resCopilot.fontiCitabili.length >= 2 &&
    resCopilot.fontiCitabili.some(f => f.tipo === "CODICE_CIVILE") &&
    resCopilot.fontiCitabili.some(f => f.tipo === "DELIBERA_ASSEMBLEARE") &&
    !resCopilot.necessitaVerificaAmministratore;

  copilotReport.tests.push({
    name: "Ground legal question on Art. 1117 c.c. and active assembly resolution",
    passed: pass41,
    durationMs: Date.now() - t6,
    error: pass41 ? undefined : "Failed to cite proper legal and resolution sources",
  });
  if (pass41) copilotReport.passed++; else copilotReport.failed++;

  // Test 4.2: Refusal to hallucinate on unknown topic
  const t7 = Date.now();
  const resUnknown = interrogaKnowledgeBaseCondominio("Possiamo installare una pista di atterraggio per elicotteri sul tetto?", ctx);
  const pass42 = 
    resUnknown.necessitaVerificaAmministratore === true &&
    resUnknown.livelloConfidenza < 0.50;

  copilotReport.tests.push({
    name: "Refuse to hallucinate on unrecorded topics and flag for human review",
    passed: pass42,
    durationMs: Date.now() - t7,
    error: pass42 ? undefined : "Failed to refuse hallucination",
  });
  if (pass42) copilotReport.passed++; else copilotReport.failed++;
  reports.push(copilotReport);

  return reports;
}

// Esecuzione da riga di comando
if (typeof process !== "undefined" && import.meta.url === `file://${process.argv[1]}`) {
  console.log("\n================================================================================");
  console.log("  FABBRICATO EVALUATION HARNESS - Automated Benchmark Runner");
  console.log("  Target: Residential Context Layer & Deterministic AI Engine (Livia Standard)");
  console.log("================================================================================\n");

  runAllBenchmarks().then(reports => {
    let totalPassed = 0;
    let totalFailed = 0;

    for (const report of reports) {
      console.log(`\n📋 ${report.suiteName}`);
      for (const t of report.tests) {
        if (t.passed) {
          console.log(`   ✅ PASS: ${t.name} (${t.durationMs}ms)`);
          totalPassed++;
        } else {
          console.log(`   ❌ FAIL: ${t.name} (${t.durationMs}ms)`);
          if (t.error) console.log(`      Detail: ${t.error}`);
          totalFailed++;
        }
      }
    }

    console.log("\n--------------------------------------------------------------------------------");
    console.log(`  SUMMARY: ${totalPassed} passed, ${totalFailed} failed (Total: ${totalPassed + totalFailed})`);
    console.log("--------------------------------------------------------------------------------\n");

    if (totalFailed > 0) {
      process.exit(1);
    } else {
      console.log("✨ ALL PRODUCTION EVALUATION GATES PASSED SUCCESSFULLY.\n");
    }
  });
}

export { runAllBenchmarks };
