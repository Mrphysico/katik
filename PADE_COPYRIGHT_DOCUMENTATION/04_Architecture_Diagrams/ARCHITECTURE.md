# Architecture & Data Flow Diagrams (`04_Architecture_Diagrams`)

PADE also renders an interactive in-app **Architecture** page (`/architecture`, `renderArchitecturePage()` in `js/ui.js`) showing its 9-stage pipeline with hand-authored inline SVGs.

## 1. End-to-End 9-Stage Functional Workflow

```mermaid
flowchart LR
    S1["1. Product Info<br/>(12 identity fields)"] --> S2["2. Constituents<br/>(2+ Drug/Bio/Device)"]
    S2 --> S3["3. AW-PMOA Engine<br/>(P vs R separation + Weights)"]
    S3 --> S4["4. Evidence Layer<br/>(SHA-256 + 12 metadata + Traceability)"]
    S4 --> S5["5. PA-ITD Modules<br/>(M0-M6 Checklists)"]
    S5 --> S6["6. Conceptual Indices<br/>(RCI, PCI, PMOA-CI)"]
    S6 --> S7["7. Adaptive Assessment<br/>(Dashboard + Snapshots + View Calc)"]
    S7 --> S8["8. Digital Twin<br/>(Acquisition, Harmonization, Risks, 3 Scenarios)"]
    S8 --> S9["9. Integrated Report<br/>(10-Page PDF + Traceability PDF + SHA-256)"]
```

## 2. Layered System & Security Architecture (Client + Supabase RLS)

```mermaid
flowchart TB
    subgraph Client ["Browser Client (Vite + ES Modules)"]
        UI["UI Controllers<br/>(js/main.js, js/ui.js, js/modules.js, js/twin.js)"]
        CALC["Pure Formula Engine<br/>(js/calculations.js — METHODOLOGY_VERSION 1.0)"]
        HASH["Web Crypto SHA-256 & jsPDF<br/>(js/evidence.js, js/report.js)"]
        STATE["Reactive State & Validation<br/>(js/state.js, js/config.js)"]
        AUTH["Auth & Role Controls<br/>(js/auth.js, src/js/supabaseClient.js)"]
        STOR["Persistence & Export Layer<br/>(js/storage.js)"]

        UI --> STATE
        UI --> CALC
        UI --> HASH
        UI --> AUTH
        UI --> STOR
        STOR --> CALC
        HASH --> CALC
    end

    subgraph Cloud ["Supabase Cloud Backend (RLS Enforced)"]
        SBAUTH["Supabase Auth<br/>(Email Verification, Recovery, JWT Session)"]
        PG["PostgreSQL Database<br/>(profiles, projects, constituents, criterion_scores,<br/>weight_configs, evidence, module_status,<br/>risks, scenarios, assessments, reports, audit_log)"]
        RLS["Row-Level Security Policies<br/>(owner_id = auth.uid() or owns_project(project_id)<br/>+ SECURITY DEFINER public.is_admin())"]
        BUCKET["Private Storage Bucket: 'evidence'<br/>(Path: {auth.uid()}/{projectId}/{module}/{file}.pdf)"]

        SBAUTH --> RLS
        RLS --> PG
        RLS --> BUCKET
    end

    AUTH <--> SBAUTH
    STOR <--> PG
    STOR <--> BUCKET
```

## 3. Single Source of Truth Calculation Flow

```mermaid
flowchart TD
    IN["Inputs: state.product, state.constituents, state.weightConfig, state.evidenceItems, state.risks"] --> COMP["computeAllResults(state) in js/calculations.js"]
    COMP --> DASH["Dashboard 10 Indicators & Matrix"]
    COMP --> MODAL["View Calculation Drawers (Formula, Inputs, Weights, Missing Data, Version)"]
    COMP --> TWIN["Digital Twin Data Acquisition, Harmonization & 3 Scenarios"]
    COMP --> PDF["10-Page Assessment & Evidence Traceability PDFs"]
    COMP --> DB["Supabase assessments.computed_results & JSON/CSV Exports"]
```
