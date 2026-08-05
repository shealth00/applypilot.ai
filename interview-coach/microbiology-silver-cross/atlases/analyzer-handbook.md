# Analyzer Handbook (Complex Hospital Micro)

## Blood culture: BACTEC / BacT/ALERT / VersaTREK
- **Does:** Continuously incubates/monitors blood culture bottles for growth signals
- **Works by:** Detecting metabolic/gas/pressure changes associated with growth
- **QC/Maintenance:** Temp checks, cleaning, bottle inventory/expiration, system diagnostics
- **Common errors:** Improper load, under/overfill, delayed entry, sensor/bottle problems
- **Troubleshoot:** Verify seating/scan; investigate fill volumes; Gram stain all positives; trend contamination/false-positive rates
- **Limitation:** Not all organisms flag equally; antibiotics may delay detection

## MALDI-TOF (Bruker / VITEK MS)
- **Does:** Rapid organism identification
- **Works by:** Protein mass spectrum fingerprint vs database
- **QC:** Calibrant/control organism and acceptable scores
- **Errors:** Low confidence, mis-spotting, mixed colonies
- **Troubleshoot:** Re-spot, on-plate extraction, alternate method
- **Limitation:** Closely related taxa; no susceptibility result

## VITEK 2 / MicroScan / Phoenix
- **Does:** Biochemical/ID and MIC susceptibility
- **Works by:** Growth/biochemical reactions + microdilution-style AST
- **QC:** ATCC organisms; do not release if out
- **Errors:** Wrong card, bad inoculum, impure isolate, instrument flags
- **Troubleshoot:** Purity check, repeat suspension, confirmatory tests
- **Limitation:** Panel coverage gaps; some resistance needs extra testing

## BioFire FilmArray / Torch
- **Does:** Multiplex PCR syndromic panels (RPP, BCID, GI, ME, etc.)
- **Works by:** Nested multiplex PCR + detection in pouch
- **QC:** Internal controls; external controls per schedule
- **Errors:** Invalid, pouch leak, incorrect volume, inhibition
- **Troubleshoot:** Repeat algorithm; inspect technique; contamination control
- **Limitation:** Detects nucleic acid; not AST; panel-limited targets

## GeneXpert / Aptima (STI and other NAAT)
- **Does:** Targeted molecular detection (CT/NG/TV/etc.)
- **Works by:** Cartridge/NAAT chemistry
- **QC:** Internal controls + scheduled external QC
- **Errors:** Invalid, clotting/mucoid specimen issues, labeling
- **Troubleshoot:** Repeat; verify specimen type; clean workspace
- **Limitation:** Assay-specific; collection device dependent
