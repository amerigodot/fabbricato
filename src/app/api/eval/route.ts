/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import { NextResponse } from "next/server";
import { runAllBenchmarks } from "@/eval/run_eval";

export async function GET() {
  try {
    const reports = await runAllBenchmarks();
    let totalPassed = 0;
    let totalFailed = 0;

    for (const r of reports) {
      totalPassed += r.passed;
      totalFailed += r.failed;
    }

    return NextResponse.json({
      timestamp: new Date().toISOString(),
      summary: {
        totalPassed,
        totalFailed,
        totalTests: totalPassed + totalFailed,
        allPassed: totalFailed === 0,
      },
      reports,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Errore benchmark" }, { status: 500 });
  }
}
