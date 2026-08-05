# Module 3 — Analyzers for a Complex Hospital Microbiology Lab

This is often the highest-scoring interview section.

For **each analyzer**, be ready with:

1. What it does  
2. How it detects / identifies  
3. How you load / unload  
4. QC  
5. Common errors / flags  
6. Limitations  
7. What you do when it fails  

---

## A. Blood culture systems

### Instruments to know by name

- **BD BACTEC FX / FX40**
- **bioMérieux BacT/ALERT Virtuo** (and older 3D)
- **Thermo VersaTREK**

### Principle (shared talking point)

Continuous incubation and monitoring of inoculated bottles. Microbial metabolism produces gas / pressure / CO₂-related signal changes; software flags **positive** when threshold criteria are met.

### Workflow competency

1. Verify bottle type (aerobic / anaerobic / pediatric) and patient label
2. Inspect bottle integrity / expiration
3. Scan / load into instrument
4. Confirm bottle is seated and accepted by system
5. Monitor pending / positive / negative-final status
6. On positive: remove promptly → Gram stain → callback → subculture

### False positives — causes

- Overfilled bottles
- High WBC burden / hyperleukocytosis artifacts (system-dependent)
- Improper loading / sensor issues
- Delayed entry with already growing organisms (protocol dependent)

### False negatives — causes

- Underfilled bottles (especially important)
- Prior antibiotics
- Fastidious organisms / some fungi / mycobacteria (may need special bottles or prolonged incubation)
- Instrument malfunction / bottle not properly seated

### Maintenance / QC talking points

- Temperature verification
- Bottle inventory / expiration control
- Calibration / system checks per manufacturer
- Investigate unusual positivity rates / contamination rates
- Clean spills per SOP; never ignore bottle leakage alarms

### Interview sound bite

> “When a bottle flags positive, I treat it as STAT: remove the bottle, prepare a Gram stain from the broth before or concurrent with subculture, interpret morphology, notify the provider as a critical value, document the call, then subculture to appropriate media based on the Gram stain and incubate.”

---

## B. Identification — MALDI-TOF MS

### Platforms

- **Bruker Biotyper**
- **VITEK MS** (bioMérieux)

### Principle

Protein fingerprinting of ionized proteins from a colony (or validated direct methods). Spectrum matched to a database → organism ID with score/confidence.

### Workflow

1. Select isolated colony (pure)
2. Spot on target / plate
3. Add matrix (and formic acid overlay if indicated for extraction protocol)
4. Acquire spectrum
5. Review score / confidence and organism name
6. Correlate with Gram stain / colony morphology / site
7. If low confidence → re-spot, extract, or use alternate ID method

### Advantages

- Rapid
- Broad organism coverage
- Cost-effective per ID vs many biochemical panels

### Limitations

- Needs sufficient biomass / pure colony (usually)
- Closely related species may not separate (database/method dependent)
- Some organisms need extraction
- Does not replace AST
- Shigella / E. coli and other pairs may need additional testing depending on system/SOP

### QC

- Calibrant / control organism per SOP (often daily or per run)
- Acceptable score thresholds defined in procedure

---

## C. Automated identification & AST

### Platforms

- **VITEK 2**
- **Beckman MicroScan**
- **BD Phoenix**

### What they do

- Biochemical / growth-based ID panels (system dependent)
- Broth microdilution-style **MIC** AST cards/panels
- Expert rules for resistance phenotypes (ESBL, MRSA indicators, etc. — verify locally)

### Competencies

- Pick pure colonies of correct age/density
- Correct card/panel for organism group
- Proper suspension turbidity (McFarland)
- Load within time limits
- Review flags, expert rules, and improbable results
- Do not release if QC fails

### Key clinical flags to discuss

- **MRSA**
- **VRE**
- **ESBL**
- **CRE / carbapenem resistance**
- **Inducible clindamycin resistance (D-test)** when applicable

### Limitations

- Not all organisms have validated panels
- Some resistance mechanisms need confirmatory / molecular tests
- Mixed cultures invalidate results — purity check first

---

## D. Multiplex PCR / syndromic panels

### Platforms

- **BioFire FilmArray / Torch** (RPP, Blood Culture ID, Pneumonia, GI, Meningitis/Encephalitis panels — know which your hospital runs)
- **Cepheid GeneXpert**
- **Hologic Aptima** (STI / women’s health molecular)

### Shared workflow

1. Verify order and specimen type acceptability
2. Prepare pouch/cartridge per insert (exact volumes matter)
3. Load sample; avoid bubbles / cross-contamination
4. Run assay
5. Interpret: detected / not detected / invalid / error
6. Invalid → repeat per SOP; investigate inhibition / loading error
7. Correlate with culture when both ordered

### RPP (respiratory pathogen panel) — organisms to be able to name

Typical inclusions (panel-dependent):

- Influenza A/B
- RSV
- SARS-CoV-2 (if included)
- Parainfluenza
- Human metapneumovirus
- Adenovirus
- Rhinovirus/enterovirus
- *Bordetella pertussis* / parapertussis (panel-dependent)
- Atypical bacteria (*Mycoplasma pneumoniae*, *Chlamydia pneumoniae*) on some panels

### STI molecular — organisms

- *Chlamydia trachomatis* (CT)
- *Neisseria gonorrhoeae* (NG)
- *Trichomonas vaginalis*
- *Mycoplasma genitalium* (assay-dependent)
- HSV (assay-dependent)

### QC

- External controls per schedule
- Internal controls in cartridge/pouch
- Proficiency testing
- Never open used pouches casually — amplicon contamination risk

---

## E. Total lab automation & urine pre-screen (name-drop ready)

### Copan WASPLab / BD Kiestra
- Automated plating, incubation, and **digital plate imaging**
- Techs often read colonies on-screen and select isolates for workup
- Interview angle: improves standardization/throughput; still requires human judgment for significance, mixed cultures, and hemolysis interpretation

### Sysmex UF-5000 / UF-1000i / Iris iQ200
- Urine particle/flow pre-screen used by some labs to reduce unnecessary cultures
- Interview angle: triage tool — does not replace culture when screen positive / clinically indicated per SOP

## F. Analyzer interview matrix (memorize)

| Analyzer class | Example | Detects / reports | Top failure mode | Your next step |
|----------------|---------|-------------------|------------------|----------------|
| Blood culture | BACTEC / Virtuo | Growth signal | False pos/neg, load errors | Gram stain pathway; investigate fills/antibiotics |
| MALDI | Bruker / VITEK MS | Species ID | Low score / mixed spot | Re-spot/extract; correlate morphology |
| AST | VITEK 2 / MicroScan / Phoenix | MICs / SIR | QC fail / purity fail | Hold results; repeat; notify lead |
| Syndromic PCR | BioFire | Multiplex pathogens | Invalid / inhibition | Repeat; check specimen; document |
| STI PCR | GeneXpert / Aptima | CT/NG/TV/etc. | Invalid / contamination | Repeat; clean workspace; controls |
| Automation | WASPLab / Kiestra | Digitized culture workflow | Imaging/robotic flags | Fallback manual process; escalate service |
| Urine screen | Sysmex UF / Iris | Pre-culture triage | False screen results | Follow reflex culture rules exactly |

---

## Practice drill

For each analyzer, give a 45-second answer:

“What it is → how it works → QC → one failure → what I do.”
