# Visual Workflow Library

Use these diagrams to rehearse out loud. (Render in any Markdown Mermaid viewer.)

## 1) Master lab workflow

```mermaid
flowchart TD
  A[Specimen arrives] --> B[Accession]
  B --> C[Verify identifiers and integrity]
  C --> D{Accept?}
  D -->|No| E[Reject and document]
  D -->|Yes| F[Order verification]
  F --> G[Select media or molecular assay]
  G --> H[Plate / load analyzer]
  H --> I[Incubate / run]
  I --> J[Read results / plates]
  J --> K[Gram stain as needed]
  K --> L[Identification]
  L --> M[AST if indicated]
  M --> N[Review QC and plausibility]
  N --> O{Critical?}
  O -->|Yes| P[Notify and document]
  O -->|No| Q[Report]
  P --> Q
  Q --> R[Finalize]
```

## 2) Positive blood culture

```mermaid
flowchart TD
  A[Instrument flag positive] --> B[Remove bottle with PPE]
  B --> C[Prepare thin broth smear]
  C --> D[Fix and Gram stain]
  D --> E[Interpret morphology]
  E --> F[Critical value call + log]
  F --> G[Subculture to guided media]
  G --> H[Incubate]
  H --> I[MALDI / ID]
  I --> J[AST if indicated]
  J --> K[Prelim and final reports]
```

## 3) Gram stain decision

```mermaid
flowchart TD
  A[Read oil immersion fields] --> B{Organisms seen?}
  B -->|No| C[Report no organisms if adequate smear]
  B -->|Yes| D{Yeast?}
  D -->|Yes| E[Report budding yeast STAT if blood/CSF policy]
  D -->|No| F{Gram reaction}
  F -->|Positive| G{Cocci or rods}
  F -->|Negative| H{Cocci or rods}
  G --> I[Describe arrangement]
  H --> I
  I --> J[Call if critical site]
```

## 4) Urine culture

```mermaid
flowchart TD
  A[Mix urine] --> B[Calibrated loop plate BAP + MAC]
  B --> C[Incubate overnight]
  C --> D[Count colonies to CFU/mL]
  D --> E{Pure significant growth?}
  E -->|Yes| F[ID +/- AST]
  E -->|Mixed no predominance| G[Contamination comment / recollect]
  E -->|No growth| H[Report no growth]
```

## 5) Respiratory culture

```mermaid
flowchart TD
  A[Sputum received] --> B[Gram stain quality check]
  B --> C{Acceptable?}
  C -->|No| D[Reject or limitation comment]
  C -->|Yes| E[Plate BAP CHOC MAC]
  E --> F[CO2 incubation]
  F --> G[Read predominant pathogens]
  G --> H[ID +/- AST]
```

## 6) Wound culture

```mermaid
flowchart TD
  A[Tissue aspirate or swab] --> B[Evaluate transport]
  B --> C[Gram stain]
  C --> D[Aerobic plates]
  B --> E{Anaerobes ordered and transport OK?}
  E -->|Yes| F[Anaerobic media chamber/jar]
  E -->|No| G[Document limitation]
  D --> H[Correlate growth with Gram and site]
  F --> H
  H --> I[ID +/- AST / escalate severe infections]
```

## 7) Molecular RPP / STI

```mermaid
flowchart TD
  A[Verify order and specimen type] --> B[Prepare pouch or cartridge]
  B --> C[Load exact volume]
  C --> D[Run assay]
  D --> E{Valid?}
  E -->|No| F[Repeat / investigate invalid]
  E -->|Yes| G[Report detected targets]
  G --> H[Correlate with culture if both ordered]
```

## 8) Daily shift swimlane

```mermaid
flowchart LR
  subgraph Morning
  M1[Review BC positives] --> M2[STAT sterile sites]
  M2 --> M3[Routine plate reads]
  M3 --> M4[ID and AST setup]
  end
  subgraph Continuous
  C1[New specimens] --> C2[QC and analyzers]
  C2 --> C3[Critical calls]
  end
  subgraph End of shift
  E1[Finalize reports] --> E2[Handoff pending work]
  end
```
