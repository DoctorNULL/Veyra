import fs from "node:fs/promises";
import path from "node:path";
import { atomicWriteFile } from "../utils/atomicWrite.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { buildStressRunCsv, buildTestRunCsv } from "./csvReport.js";
import { buildStressRunHtml, buildTestRunHtml } from "./htmlReport.js";
import { buildJUnitXml } from "./junitReport.js";
const EXTENSION_BY_FORMAT = { html: "html", json: "json", csv: "csv", junit: "xml" };
const CONTENT_TYPE_BY_FORMAT = {
    html: "text/html; charset=utf-8",
    json: "application/json",
    csv: "text/csv",
    junit: "application/xml"
};
/** `<runType>-<runId>-<timestamp>.<ext>` — parsed back by listArchived(). */
const ARCHIVE_FILENAME_PATTERN = /^(test|stress)-([0-9a-f-]{36})-(\d+)\.(html|json|csv|xml)$/;
const EXTENSION_TO_FORMAT = { html: "html", json: "json", csv: "csv", xml: "junit" };
/**
 * Generates HTML/JSON/CSV/JUnit reports from persisted test/stress run
 * history, and optionally archives a copy to `reports/<slug>/`. Reports are
 * plain files (like project.json), not another SQLite table — this data is
 * write-once/read-many and browsable on disk, consistent with the app's
 * local-first, human-readable-file philosophy.
 */
export class ReportService {
    projectRepository;
    testRunRepository;
    stressRunRepository;
    reportsDir;
    constructor(projectRepository, testRunRepository, stressRunRepository, reportsDir) {
        this.projectRepository = projectRepository;
        this.testRunRepository = testRunRepository;
        this.stressRunRepository = stressRunRepository;
        this.reportsDir = reportsDir;
    }
    async generate(projectSlug, runType, runId, format) {
        const project = await this.projectRepository.read(projectSlug);
        if (runType === "test") {
            const run = this.testRunRepository.getRun(runId);
            if (!run || run.projectSlug !== projectSlug) {
                throw new NotFoundError(`Test run "${runId}" was not found`);
            }
            const content = this.renderTest(project, run, format);
            return { content, contentType: CONTENT_TYPE_BY_FORMAT[format], filename: this.filename(runType, runId, format) };
        }
        const run = this.stressRunRepository.getRun(runId);
        if (!run || run.projectSlug !== projectSlug) {
            throw new NotFoundError(`Stress run "${runId}" was not found`);
        }
        if (format === "junit") {
            throw new ValidationError("JUnit export is only available for test runs");
        }
        // Every remaining format (csv/html/json) embeds the raw per-request rows.
        const results = this.stressRunRepository.listResults(runId);
        const content = this.renderStress(project, run, results, format);
        return { content, contentType: CONTENT_TYPE_BY_FORMAT[format], filename: this.filename(runType, runId, format) };
    }
    async archive(projectSlug, runType, runId, format) {
        const report = await this.generate(projectSlug, runType, runId, format);
        const dir = path.join(this.reportsDir, projectSlug);
        await fs.mkdir(dir, { recursive: true });
        const filename = `${runType}-${runId}-${Date.now()}.${EXTENSION_BY_FORMAT[format]}`;
        const filePath = path.join(dir, filename);
        await atomicWriteFile(filePath, report.content);
        const stat = await fs.stat(filePath);
        return { filename, runType, runId, format, size: stat.size, createdAt: stat.mtime.toISOString() };
    }
    async listArchived(projectSlug) {
        const dir = path.join(this.reportsDir, projectSlug);
        let entries;
        try {
            entries = await fs.readdir(dir);
        }
        catch {
            return [];
        }
        const metas = await Promise.all(entries
            .map((filename) => ({ filename, match: ARCHIVE_FILENAME_PATTERN.exec(filename) }))
            .filter((entry) => entry.match !== null)
            .map(async ({ filename, match }) => {
            const stat = await fs.stat(path.join(dir, filename));
            return {
                filename,
                runType: match[1],
                runId: match[2],
                format: EXTENSION_TO_FORMAT[match[4]],
                size: stat.size,
                createdAt: stat.mtime.toISOString()
            };
        }));
        return metas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    async readArchived(projectSlug, filename) {
        if (!ARCHIVE_FILENAME_PATTERN.test(filename)) {
            throw new ValidationError(`Invalid report filename: ${JSON.stringify(filename)}`);
        }
        const filePath = path.join(this.reportsDir, projectSlug, filename);
        try {
            const content = await fs.readFile(filePath, "utf-8");
            const format = EXTENSION_TO_FORMAT[path.extname(filename).slice(1)];
            return { content, contentType: CONTENT_TYPE_BY_FORMAT[format], filename };
        }
        catch {
            throw new NotFoundError(`Archived report "${filename}" was not found`);
        }
    }
    /** Called when a project is deleted, so its archived reports don't linger as orphaned files. */
    async purgeForProject(projectSlug) {
        await fs.rm(path.join(this.reportsDir, projectSlug), { recursive: true, force: true });
    }
    renderTest(project, run, format) {
        switch (format) {
            case "html":
                return buildTestRunHtml(project, run);
            case "json":
                return JSON.stringify({ generatedAt: new Date().toISOString(), project: project.name, run }, null, 2);
            case "csv":
                return buildTestRunCsv(run);
            case "junit":
                return buildJUnitXml(project, run);
        }
    }
    renderStress(project, run, results, format) {
        switch (format) {
            case "html":
                return buildStressRunHtml(project, run, results);
            case "json":
                return JSON.stringify({ generatedAt: new Date().toISOString(), project: project.name, run, results }, null, 2);
            case "csv":
                return buildStressRunCsv(run, results);
        }
    }
    filename(runType, runId, format) {
        return `${runType}-run-${runId}.${EXTENSION_BY_FORMAT[format]}`;
    }
}
//# sourceMappingURL=report.service.js.map