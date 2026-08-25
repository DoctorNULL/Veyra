# Veyra — Next-Generation Local-First API Testing & Stress Engineering Platform

> **Build, Fuzz, Stress, and Verify APIs Entirely on Your Local Machine — No Cloud Required.**

---

## Promotional Overview & Product Showcase

**Veyra** is a state-of-the-art, local-first API development, automated functional testing, multi-surface resilience fuzzing, and stress-engineering platform. Built from the ground up for modern developers, QA engineers, and DevOps teams, Veyra combines the visual ergonomics of Postman with the raw performance of load generators like k6 and the intelligent negative fuzzing of advanced security test suites — without ever routing your data, tokens, or traffic through third-party cloud servers.

Whether you're developing REST microservices, running multi-stage authentication workflows, executing chaos & fuzzing suites, or stress-testing throughput at 500+ concurrent virtual users, Veyra gives you absolute control, privacy, and precision on your own hardware.

---

## Core Pillars & Architectural Philosophy

- 🔒 **100% Local-First & Zero Telemetry**: Every project, environment, secret, test result, and benchmark is stored locally on your disk. No accounts, no forced cloud sync, and no third-party tracking.
- 📁 **Clean File-System Project Storage**: Projects are stored as human-readable `.json` files inside standard directories (`projects/<slug>/`), allowing effortless Git version control, branch switching, and backup.
- ⚡ **Dual-Engine Architecture**:
  - **Precision HTTP Engine**: Detailed header manipulation, cookie jar state tracking, DNS/TLS timing metrics, and security audits.
  - **High-Throughput Stress Engine**: Multi-worker asynchronous load generator capable of sustaining hundreds of requests/sec with live streaming metrics over Server-Sent Events (SSE).
- 💾 **Embedded High-Performance SQLite Analytics**: Persists millions of test run records, latency distributions, and metric snapshots with zero external database configuration.
- 🎨 **Modern, Fluid UI Design**: Built with React 18, TailwindCSS, Recharts, Lucide-inspired micro-interactions, dark/light themes, and instant autosave.

---

## Complete Feature Matrix

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│                                   VEYRA PLATFORM                                  │
├──────────────────────┬──────────────────────┬─────────────────────────────────────┤
│  API DEVELOPMENT     │  TESTING & FUZZING   │  STRESS & RESILIENCE                │
├──────────────────────┼──────────────────────┼─────────────────────────────────────┤
│ • Interactive HTTP   │ • 8 Assertion Types  │ • Constant / Ramp / Spike / Soak    │
│ • Path & Query Fuzz  │ • Smart Generator    │ • Live SSE Metrics (RPS/p95/p99)    │
│ • Dynamic Variables  │ • Multi-Surface Fuzz │ • Error vs Concurrency Analytics    │
│ • Environments       │ • Resilience Scoring │ • Breaking Point Detection          │
│ • Chained Extraction │ • Batch Test Runner  │ • Latency Histograms & CSV/JSON Export│
│ • Self-Healing Auth  │ • Automated Schemas  │ • Performance Regression Alerts     │
│ • RFC Cookie Jar     │ • Security Probes    │ • Multi-Format Reporting (JUnit/HTML)│
└──────────────────────┴──────────────────────┴─────────────────────────────────────┘
```

---

## Detailed Feature List

### 1. Workspace & Project Management
- **Instant Project Creation & Isolation**: Create unlimited independent projects with dedicated variable pools, environments, authentication schemes, requests, test suites, and load configurations.
- **Human-Readable Directory Architecture**: Projects live in standard filesystem folders under `projects/<slug>/project.json` for Git tracking and team collaboration.
- **Safe Export & Secret Redaction**: One-click export to portable `.veyra.json` bundles with default credential redaction and optional confirmed inclusion for team migration.
- **Zero-Loss Project Cloning**: Instantly duplicate complex projects with all requests, extraction chains, and configurations intact.
- **Automatic Slug Resolution**: Generates clean, human-friendly project slugs from display names.

### 2. Advanced API Request Builder & Real-Time HTTP Dispatcher
- **All Standard HTTP Verbs**: Full support for `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, and `OPTIONS`.
- **Intelligent URL Route & Path Parameter Parser**: Type `{id}` directly into the URL route (e.g. `/api/v1/users/{id}/orders/{orderId}`) and Veyra automatically creates matching path parameters.
- **Granular Query Parameter Control**: Define query parameters with typed definitions (`string`, `number`, `boolean`, `array`), default values, and per-row enable/disable toggles.
- **5 Comprehensive Request Body Modes**:
  - `JSON` — Formatted JSON editor with syntax validation.
  - `Form URL-Encoded` — Key-value pair builder.
  - `Multipart Form Data` — Text fields and file upload payloads.
  - `Raw` — Arbitrary text payloads with custom `Content-Type` headers.
  - `None` — Empty body for pure query/header dispatches.
- **Hierarchical Header Inheritance**: Request-level headers override project-wide default headers configured in settings.
- **Deep Response Inspector**: Instant inspection of status codes, HTTP status text, response timing breakdown, content length, raw/formatted JSON body, headers, cookie mutations, and execution timelines.
- **Graceful Error Classification**: Precise diagnostics for DNS lookup failures (`ENOTFOUND`), connection refusals (`ECONNREFUSED`), TLS handshake errors, and request timeouts.

### 3. Dynamic Variables, Random Generators & Environments
- **Environment Management**: Create multiple deployment environments (e.g. `Local`, `Development`, `Staging`, `Production`) with environment-specific variable overrides and TLS verification settings.
- **Context-Aware Variable Interpolation**: Use `$VARIABLE_NAME$` syntax anywhere across URL paths, query parameters, header keys/values, and request bodies.
- **10+ Built-In Smart Random Data Generators**:
  - `Integer` (configurable min/max range)
  - `Float` (custom precision)
  - `String` (custom lengths and character sets)
  - `UUID v4`
  - `Email` (deterministic and randomized domain patterns)
  - `Username` (realistic persona combinations)
  - `Boolean`
  - `Date / Timestamp` (ISO, relative, and formatted dates)
  - `Phone Number`
  - `IP Address` (IPv4)
- **Static Value Pools**: Predefine a list of static items randomly sampled or sequenced across dispatches.

### 4. Response Extraction & Request Chaining
- **Automated JSONPath Extractor**: Extract token IDs, session identifiers, user IDs, or dynamic values directly from JSON response bodies.
- **Self-Updating Variable Storage**: Extracted values automatically update project variable pools upon successful execution, enabling seamless multi-step workflows (e.g., Login → Extract Token → Call Protected Route).
- **Inline Extraction Status**: Response viewer surfaces whether extractions succeeded or failed without failing the underlying HTTP call.

### 5. Self-Healing Authentication & Automated Token Recovery
- **Multi-Role Authentication Designations**: Designate any existing request in the project as **Login Request**, **Token Refresh Request**, or **Fallback Authentication**.
- **Flexible Token Injection Locations**: Inject access tokens into `Authorization` headers (e.g. `Bearer $ACCESS_TOKEN$`), custom headers, query parameters, or request body properties.
- **Automatic 401 & Body Keyword Interceptor**: Automatically detects expired sessions via HTTP `401 Unauthorized` or configurable body keyword tokens (e.g. `"TOKEN_EXPIRED"`).
- **Self-Healing Auto-Retry Loop**: Automatically triggers Refresh → Login → Fallback authentication and retries the original failed request once with the new token.

### 6. Stateful Cookie Jar & Real-Time Cookie Inspector
- **RFC 6265 Compliant Cookie Jar**: Automatically captures `Set-Cookie` headers and isolates cookies by domain, path, and secure context.
- **Automated Cookie Replay**: Automatically attaches relevant cookies to subsequent requests dispatched to matching hosts.
- **Cookie Mutation Inspector**: Response pane displays exact cookie additions, updates, expirations, and rejections caused by each request.
- **Cookie Management Interface**: View, manually add, edit, or clear stored cookies per project.

### 7. Multi-Surface Deterministic Offline Smart Test Generator
- **100% Offline & Instant Generation**: Generates comprehensive functional and negative test suites deterministically on the client or server without requiring cloud AI APIs.
- **Multi-Surface Fuzzing & Mutation Engine**:
  - **Path Parameters**: Injects non-existent IDs (`999999999`), negative integers (`-1`), empty route parameters (`""`), directory traversal probes (`../../../etc/passwd`), SQL injection syntax (`1' OR '1'='1`), and 500B buffer overflows.
  - **Query Parameters**: Tests parameter omission, negative boundary numbers (`-1`), SQL injection (`' OR '1'='1' --`), XSS probes, admin privilege injection (`?__admin=true&role=superuser`), and 2KB buffer overflows.
  - **Headers & Cookies**: Tests omitted `Authorization` headers, forged Bearer tokens, expired session cookies, and elevated administrative cookie injection (`role=admin`).
  - **Request Body & Form Fields**: Property removal, empty payload (`{}`), null values, type mismatches (arrays for strings, strings for numbers), and 10KB string buffer overflows.
- **Semantic Field Detection**: Identifies semantic field names (`email`, `username`, `password`, `phone`, `uuid`, `id`, `url`, `date`, `timestamp`, `price`, `quantity`, `booleanFlag`) and generates specialized boundary test cases.
- **Safety Classification Guardrails**: Tests tagged as `safe`, `potentially_destructive`, or `destructive` to prevent accidental destructive executions against production endpoints.

### 8. Built-In Assertion Engine & Automated Test Runner
- **8 Powerful Assertion Types**:
  1. `status_code_equals` — Validates exact HTTP response code (e.g. 200, 201, 400).
  2. `header_equals` — Validates exact header value (with case-sensitive toggle).
  3. `header_contains` — Validates substring presence in headers.
  4. `body_matches_regex` — Full regular expression pattern matching across response body.
  5. `body_jsonpath_equals` — JSONPath extraction and exact value verification.
  6. `body_jsonpath_matches` — JSONPath extraction validated against regex patterns.
  7. `body_json_schema` — Deep validation against JSON Schema definitions.
  8. `response_time_under` — Asserts performance SLA limits in milliseconds.
- **Batch Test Runner**: Select and run any subset of test cases concurrently or in batches.
- **Shared Request Deduplication**: Reuses base request dispatches across baseline test cases while isolating mutated test cases.
- **Post-Execution Resilience Analysis**:
  - **Resilience Score (0–100%)**: Automatically calculated score evaluating how gracefully the API handled positive and negative test cases.
  - **Status Code Distribution Breakdown**: 2xx Success, 4xx Handled Client Errors, 5xx Unhandled Server Errors.
  - **Latency Percentiles**: p50, p95, and p99 response times across the test batch.
  - **Failure Clustering**: Groups failed test assertions by mutation type and provides actionable root-cause insights.

### 9. High-Throughput Stress Testing & Load Patterns
- **Configurable Load Pattern Engine**:
  - **Constant Load** — Holds steady concurrency for a specified duration.
  - **Ramp Load** — Linearly scales concurrency from a starting to an ending concurrency over time.
  - **Spike Load** — Dispatches a baseline concurrency with an intensive surge burst at a designated timestamp.
  - **Soak Testing** — Extended endurance testing to identify memory leaks and slow degradation.
- **High Concurrency Capability**: Supports up to 500 concurrent virtual users (VUs) executed locally.
- **Live Real-Time Streaming via SSE**: Streams live RPS, active concurrency, p50/p95/p99 latency, request count, and error rate to the UI every second.
- **Automated SLA Alert Rules**: Configure `maxErrorRatePercent` and `maxP99LatencyMs` thresholds that automatically flag degrading runs.
- **Latency Distribution Histogram**: Client-side bucketed latency distribution visualization for completed stress runs.

### 10. Comprehensive Stress Error Analytics & Breaking Point Diagnostics
- **Error Rate & Volume Over Time Chart**: Visual timeline of Error Rate (%), Error Count, and Error RPS plotted across elapsed seconds with concurrency steps and SLA threshold lines.
- **Errors vs Concurrency Load (Breaking Point Graph)**: Correlates success and failed request volume against concurrency levels to identify the exact capacity limit.
- **Automated Breaking Point Detection**: Diagnoses the exact concurrency (`VU`) and throughput (`RPS`) where server errors began emerging.
- **4-Way Error Categorization**:
  - `4xx Client Errors` (400, 401, 403, 404, 422, 429)
  - `5xx Server Errors` (500, 502, 503, 504)
  - `Timeout Failures` (`ETIMEDOUT`, request timeouts)
  - `Network Failures` (`ECONNREFUSED`, `ENOTFOUND`, TLS handshake errors)
- **Distinct Root-Cause Error Log & Inspector**: Aggregated table grouping unique error messages, HTTP statuses, frequency, percentage distribution, and sample payloads with category filtering and text search.

### 11. Performance Regression Tracking & Trend Analytics
- **Historical Run Comparison**: Side-by-side comparative inspection of test runs and stress configurations over time.
- **Automated p99 Regression Detection**: Flags stress configurations whose latest p99 latency degraded by more than 10% compared to previous baseline runs.
- **Historical Latency & Throughput Trends**: Interactive charts visualizing performance trajectory across repeated builds.

### 12. Multi-Format Reporting & Export Suite
- **Print-Ready HTML Reports**: High-styled, professional executive summaries with responsive layout, charts, and print stylesheets (supports browser *Print → Save as PDF*).
- **JUnit XML Export**: Standardized JUnit test reports for seamless integration into Jenkins, GitHub Actions, GitLab CI, and CircleCI pipelines.
- **Full JSON Data Export**: Complete raw run dump including every per-request dispatch result, timestamp, and error message.
- **CSV Data Export**: Tabular export ready for spreadsheet analysis in Excel or Google Sheets.
- **Permanent Report Archiving**: Archive reports directly to disk under `reports/<project-slug>/` for long-term historical records.

### 13. Developer Experience & Productivity
- **Debounced Instant Autosave**: Every edit across routes, headers, params, variables, and assertions autosaves immediately without manual save buttons.
- **Global Keyboard Shortcuts**:
  - `Ctrl+Enter` / `Cmd+Enter` — Dispatch active request
  - `?` — Open Keyboard Shortcut & Help documentation
  - Global navigation shortcuts across all primary pages
- **Dark & Light Mode**: Built-in dark and light themes tailored for long engineering sessions.
- **Non-Intrusive Toast System**: Real-time feedback for background saves, deletions, exports, and errors.
- **Responsive Layout**: Collapsible sidebar navigation for seamless use on split-screen setups and laptops.

---

## Technical Specifications

| Component | Technology / Library |
| :--- | :--- |
| **Frontend Framework** | React 18, TypeScript, Vite |
| **Styling & Design System** | TailwindCSS, Custom Glassmorphism Tokens, HSL Accents |
| **Charting & Visualization** | Recharts (Responsive Line, Area, Bar, Composed Charts) |
| **Routing & Navigation** | React Router v6 |
| **State Management** | Zustand |
| **Backend Runtime** | Node.js (>= 18.18), Express |
| **Language & Typing** | TypeScript (Strict Mode) |
| **Schema Validation** | Zod (End-to-End Type Safety) |
| **Persistence (Config)** | Atomic Local Filesystem JSON (`projects/<slug>/`) |
| **Persistence (Analytics)** | SQLite (WAL mode via `better-sqlite3`) |
| **Real-Time Streaming** | Server-Sent Events (SSE) |
| **Test Framework** | Vitest (100% unit and integration test coverage) |

---

## Why Choose Veyra?

1. **Uncompromised Data Privacy**: Keep proprietary APIs, internal auth tokens, and sensitive customer payloads on your local machine.
2. **All-in-One Testing Toolkit**: Replace 3–4 disconnected tools (Postman, k6, Jest/Mocha scripts, and curl) with a single unified platform.
3. **Instant Zero-Config Setup**: One shell command starts both frontend and backend on any platform (Windows, macOS, Linux).
4. **Developer-Centric Performance**: Lightning-fast UI, zero lag, and instant offline fuzz generation.
