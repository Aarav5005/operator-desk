# Operator Desk

Windows desktop pilot for supervised manufacturing data entry. Import documents, teach field mappings in the practice ERP, review exceptions and rehearse purchase bills. The browser extension works through an authorized tab. A local vision reader can prepare practice drafts without an ERP API.

## Run from source

1. Use Windows x64, Node.js and npm. From the checkout root run `npx --yes electron@41.3.0 Phase5`. For an isolated desktop test append `--fixture`. Use fictional records first.
2. See [the walkthrough](../Phase5/START-HERE.md) for the packaged app and optional connections. For browser lessons load `Phase5/extension` unpacked in Chrome or Edge.
3. Run `node Phase5/vision-check.cjs` for draft checks. With Python 3.11+ and PyMuPDF installed, run `python -m unittest discover -s Vision -p test_checks.py` for invoice validation.

## Optional local bill review

The [reader](../Vision/README.md) requires Python on PATH, PyMuPDF, the Windows llama.cpp CLI with vision support and its libraries in `Phase3/LocalModel`, and the extracted Electron 41.3.0 Windows runtime in `Phase5/runtime`. Run `python fetch.py` from Vision to download the checksum-verified Qwen weights. The Asports Zone rehearsal also needs a separately authorized local checkout in `%USERPROFILE%/asports-billing`. See [the practice launcher](../BillingTrial/main.cjs) for the required renderer files.

Choose Local bills and then Read a bill PDF. Review identity, totals, freight, taxes and rounding. This is a supervised pilot. Draft checks do not establish that every field is correct. No live posting is enabled by the billing trial.

Private sessions, documents, older prototypes, client plans, downloaded runtimes, model weights and installers are excluded. Keep connection secrets and company records outside Git. Third-party library notices are in the corresponding lib and icons folders.
