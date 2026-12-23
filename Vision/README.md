# Local vision billing trial

Run **Read supplier bill.cmd** and select a PDF. This Windows test needs Python 3.11 or newer with PyMuPDF, the two checksum-verified weights here, the bundled llama.cpp runtime, and the Asports Zone practice renderer. For unattended checks run `python test_pdf.py --check "path-to-bill.pdf"` from this folder. Use `python fetch.py` here only to restore missing weights.

Qwen3-VL-2B-Instruct receives a page image and embedded text. It has no browser or payment access. The Python checks compare predictions with source text and table cells. Image-only pages lack independent text evidence and are held. The form adapter uses Asports Zone field names and GST-inclusive unit rates. The older supplier parser is bypassed. The trial has no database bridge and cannot post transactions.

Review the local sessions directory as confidential. Each PDF hash identifies its folder. vision.json holds raw predictions, draft.json holds checked values in paise, and draft.json.result.json records the isolated form readback. Rerunning the same file replaces results. Field readback only verifies that proposed values reached the controls. A matching total alone does not establish seller identity, correct tax treatment, or completeness. Review each draft. No continuous monitoring, training or live entry is enabled by this launcher.
