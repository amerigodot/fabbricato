# fabbricato

> **The Deep Context Layer & Deterministic AI Reasoning Engine for Italian Condominiums.**  
> Built as an open-source architectural reference addressing the core challenges of modern, tech-enabled residential property administration.

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6.svg)](https://www.typescriptlang.org/)
[![Evaluation Harness](https://img.shields.io/badge/Evaluation-8%2F8%20Passed%20(100%25)-success)](src/eval/run_eval.ts)
[![Node](https://img.shields.io/badge/Node.js-v20%2B-green.svg)](https://nodejs.org/)

---

## The Thesis

Italians have poured their life savings and identity into their homes, yet residential administration remains trapped in archaic silos: unreadable yearly PDFs, unanswered phone calls, unmonitored contractors, and the pervasive cultural resignation of *"tanto è così"*.

Bolt-on generic AI wrappers fail in this domain because:
1. **Condominium accounting is unforgiving**: A rounding discrepancy of 2 cents on a millesimal breakdown triggers legal disputes (ex art. 1137 c.c.).
2. **Context is vertical and physical**: When a pipe leaks on the 3rd floor, the system must know which vertical column runs through that shaft, which apartment sits directly above, and which plumber replaced the joint 8 months ago.
3. **Law & resolutions are strictly bounded**: AI cannot invent or guess. Answers must cite specific assembly resolutions (*delibere*) or articles of the Italian Civil Code (artt. 1117, 1124, 1126 c.c.).
4. **Human accountability is non-negotiable**: Ambiguity, litigation threats, or unrecorded claims must automatically route to a dedicated human administrator.

`fabbricato` provides the foundational context architecture to solve these challenges deterministically.

---

## Architectural Overview

```mermaid
flowchart TD
    subgraph BuildingContext["1. Building Deep Context Layer"]
        B[Condominio Navigli 84]
        U[Unità & Anagrafica Condòmini]
        M[Tabelle Millesimali A / B / C / D]
        S[3D Spatial Topology & Colonne Montanti]
        D[Registro Delibere & Tetti di Spesa]
    end

    subgraph AccountingEngine["2. FatturaPA & Reconciler"]
        XML[Fattura Elettronica SDI XML] --> Parse[Parser FatturaPA]
        Parse --> AnomalyCheck{Anomaly Guardrails}
        AnomalyCheck -- "IBAN Truffaldino / Tetto Superato" --> Flag[Blocco & Segnalazione]
        AnomalyCheck -- "Valida" --> Splitter[Largest Remainder Splitter]
        Splitter --> CentsAccurate[Ripartizione Esatta al Centesimo]
    end

    subgraph TriageEngine["3. Context-Aware Resident Triage"]
        Msg[Richiesta Residente in NL] --> TopoResolver[Spatial Topology Solver]
        TopoResolver --> SLAEngine[1-Hour Emergency SLA]
        SLAEngine --> PlumberLookup[Lookup Fornitore Storico]
        PlumberLookup --> Drafts[Bozze WhatsApp & Tracking Residente]
        SLAEngine --> LegalCheck{Minaccia Contenzioso?}
        LegalCheck -- Sì --> Escalation[Human Handoff all'Amministratore]
    end

    subgraph GroundedCopilot["4. Legal & Delibere Copilot"]
        Query[Domanda Amministratore] --> BoundedRAG[Grounded Retrieval]
        BoundedRAG --> CC[Artt. 1117/1124 c.c. + Verbali]
        BoundedRAG -- Non Censito --> Refuse[Rifiuto Allucinazione]
    end
```

---

## Core Pillars & Implementation

### 1. The Largest Remainder Method (Zero Floating-Point Drift)
In Italian condo administration, calculating a € 1,450.33 invoice across 10 units with fractional millesimi using naive floating-point division leads to lost or phantom cents (`€ 1.450,32` or `€ 1.450,34`). 

`fabbricato` uses the **Hare-Niemeyer (Hamilton) Largest Remainder Algorithm** ([`src/domain/math_utils.ts`](src/domain/math_utils.ts)):
* Operates strictly on integer cents.
* Allocates integer base shares, calculates remainders, and distributes leftover cents deterministically to the highest remainders.
* **Guarantees 100% exact quadrature (`sum(shares) === total_invoice`) across any number of units and tables.**

### 2. Italian `FatturaPA` XML Ingestion & Anomaly Guardrails
The engine natively parses official Italian electronic invoices ([`src/engine/fattura_parser.ts`](src/engine/fattura_parser.ts)):
* Preserves leading zeroes on Italian 11-digit Partite IVA.
* Cross-checks the supplier against the building's approved vendor register.
* **Anti-Fraud IBAN Verification**: Flags discrepancies between invoice IBAN and contracted vendor IBAN.
* **Budget Ceiling Enforcement**: Cross-checks invoice amounts against approved assembly resolutions (`tettoSpesaAutorizzatoCentesimi`), blocking auto-approval if the budget is exceeded.

### 3. 3D Spatial Topology & Emergency SLA Triage
When a resident reports an issue in natural language (e.g. *"C'è una perdita d'acqua dal soffitto del bagno, interno 7, scala A"*), [`src/engine/triage.ts`](src/engine/triage.ts):
1. Resolves the vertical 3D building axis ([`src/engine/spatial_graph.ts`](src/engine/spatial_graph.ts)): identifies that apartment 7 is on the 3rd floor, apartment 9 sits directly above on the 4th floor, and both are connected via `colonna-scarico-a`.
2. Locates the historical plumber who last worked on that column (*Mario Brambilla*, rating 96, P.IVA 08392110965).
3. Assigns a **1-hour emergency SLA** (fulfilling Livia's one-hour emergency response promise).
4. Generates contextual drafts:
   * **For the plumber**: Unit details, upstairs neighbor contact info, building entry code, and prior repair history.
   * **For the resident**: Transparent reassurance and real-time tracking link.
5. **Human Escalation**: If the report contains legal threats or damage claims, it automatically halts automated resolution and alerts the human administrator.

### 4. Grounded Knowledge Copilot with Explicit Refusal
The Copilot ([`src/engine/copilot_rag.ts`](src/engine/copilot_rag.ts)) responds to building governance queries:
* Cites exact articles of the Italian Civil Code (e.g. art. 1117 n. 3 c.c. for common drain stacks; art. 1124 c.c. for stairs and elevators).
* References active assembly resolutions (verbale, date, OdG number, authorized cap, and applicable millesimal table).
* **Strict Refusal**: If a question concerns unrecorded matters (e.g. unauthorized rooftop alterations), it refuses to speculate and flags the issue for physical archive inspection.

---

## Evaluation Suite (`npm test`)

Reliability is proven through continuous, automated benchmarks. Run the test suite:

```bash
npm test
```

### Benchmark Results

```text
================================================================================
  FABBRICATO EVALUATION HARNESS - Automated Benchmark Runner
  Target: Residential Context Layer & Deterministic AI Engine (Livia Standard)
================================================================================

📋 Suite 1: Deterministic Math & Millesimal Precision (Hare-Niemeyer)
   ✅ PASS: Zero floating-point drift over 200 arbitrary invoice amounts (11ms)

📋 Suite 2: FatturaPA Ingestion, Budget Caps & Fraud Guardrails
   ✅ PASS: Valid invoice within budget is auto-approved with exact split (9ms)
   ✅ PASS: Flag BLOCKING anomaly when invoice exceeds delibera budget ceiling (1ms)
   ✅ PASS: Flag BLOCKING anomaly on anti-fraud IBAN mismatch (1ms)

📋 Suite 3: Context Layer & Emergency SLA Triage (1h Promise)
   ✅ PASS: Identify 1h SLA water leak, resolve pipe column, locate neighbor (1ms)
   ✅ PASS: Escalate to Human Administrator handoff on legal disputes (0ms)

📋 Suite 4: Grounded Legal & Resolution Copilot
   ✅ PASS: Ground legal question on Art. 1117 c.c. and active assembly resolution (1ms)
   ✅ PASS: Refuse to hallucinate on unrecorded topics and flag for review (0ms)

--------------------------------------------------------------------------------
  SUMMARY: 8 passed, 0 failed (Total: 8)
--------------------------------------------------------------------------------
✨ ALL PRODUCTION EVALUATION GATES PASSED SUCCESSFULLY.
```

---

## Project Structure

```
fabbricato/
├── LICENSE                     # Apache 2.0 License
├── README.md                   # System Architecture & Documentation
├── package.json                # TypeScript, Next.js, Fast-XML-Parser, Zod
├── tsconfig.json               # Strict TypeScript configuration
├── src/
│   ├── domain/
│   │   ├── types.ts            # Core ontology: Condominio, Unità, Millesimi, Impianti, Delibere
│   │   ├── math_utils.ts       # Largest Remainder Method (exact integer cents)
│   │   └── seed_data.ts        # Realistic seed: "Condominio Ripa di Porta Ticinese 84, Milano"
│   ├── engine/
│   │   ├── fattura_parser.ts   # Italian FatturaPA (SDI FPR12/FPA12) XML parser
│   │   ├── reconciler.ts       # Budget cap validation, fraud checks & millesimal split
│   │   ├── spatial_graph.ts    # 3D building vertical topology & shaft solver
│   │   ├── triage.ts           # Natural language resident triage & 1h emergency SLA
│   │   └── copilot_rag.ts      # Grounded legal & resolution query engine
│   ├── eval/
│   │   └── run_eval.ts         # Automated evaluation benchmark harness
│   └── app/
│       ├── layout.tsx          # Root layout
│       ├── globals.css         # Styling
│       └── api/
│           ├── building/       # GET: Digital twin payload
│           ├── invoice/        # POST: Invoice parse, audit & reconciliation
│           ├── triage/         # POST: Resident request triage
│           ├── copilot/        # POST: Grounded resolution query
│           └── eval/           # GET: Run evaluation benchmarks programmatically
```

---

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/amerigodot/fabbricato.git
cd fabbricato
npm install
```

### 2. Run Benchmarks
```bash
npm test
```

### 3. Run Dev Server (API endpoints ready)
```bash
npm run dev
```

Test an endpoint:
```bash
curl http://localhost:3000/api/eval
```

---

## License

Distributed under the **Apache License 2.0**. See [`LICENSE`](LICENSE) for details.
