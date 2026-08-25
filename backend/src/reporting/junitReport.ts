import type { Project } from "../models/project.model.js";
import type { TestRunDetail } from "../models/testRun.model.js";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Standard JUnit XML (one `<testsuite>`, one `<testcase>` per test case
 * result) for CI/CD consumption. Only meaningful for test runs — a stress
 * run's per-request results aren't pass/fail in the sense JUnit expects.
 */
export function buildJUnitXml(project: Project, run: TestRunDetail): string {
  const timeSec = run.results.reduce((sum, r) => sum + (r.timingMs ?? 0), 0) / 1000;

  const cases = run.results
    .map((result) => {
      const name = xmlEscape(result.testCaseName);
      const timeAttr = ((result.timingMs ?? 0) / 1000).toFixed(3);
      if (result.passed) {
        return `    <testcase name="${name}" classname="${xmlEscape(project.name)}" time="${timeAttr}" />`;
      }
      const failedAssertions = result.assertions.filter((a) => !a.passed);
      const message = xmlEscape(
        result.errorMessage ?? failedAssertions.map((a) => a.message ?? a.type).join("; ") ?? "Assertion failed"
      );
      return (
        `    <testcase name="${name}" classname="${xmlEscape(project.name)}" time="${timeAttr}">\n` +
        `      <failure message="${message}">${message}</failure>\n` +
        `    </testcase>`
      );
    })
    .join("\n");

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<testsuite name="${xmlEscape(project.name)}" tests="${run.totalCount}" failures="${run.failedCount}" time="${timeSec.toFixed(3)}" timestamp="${run.startedAt}">\n` +
    `${cases}\n` +
    `</testsuite>\n`
  );
}
