# Run from the ml/ folder. Needs Python 3.10+ and Tesseract (brew install tesseract).

.PHONY: setup site-data data train eval web test all

setup:
	python3 -m venv .venv && . .venv/bin/activate && pip install -e ".[dev]"

site-data:  ## re-export the website's fibre list after changing src/data/materials.ts
	cd .. && npx --yes tsx ml/scripts/export_site_data.ts

data:  ## render, OCR and label the synthetic dataset (about 10-25 minutes)
	python3 -m weft_ml.build_dataset --train 2000 --dev 300 --test 600 --workers 4

train:
	python3 -m weft_ml.train --sweep

eval:
	python3 -m weft_ml.evaluate --split test --input ocr_text --systems rules,reader,reader-norepair,web
	python3 -m weft_ml.evaluate --split test --input clean_text --systems rules,reader,web
	python3 -m weft_ml.review_flag --split test

web:  ## export the model for the website and check the TypeScript port gives identical answers
	python3 -m weft_ml.export_web --parity ../src/ml/fixtures/parity.json --parity-n 150
	python3 -m weft_ml.export_web --parity data/synthetic/parity-all.json
	cd .. && npx --yes tsx ml/scripts/web_parity.ts ml/data/synthetic/parity-all.json

test:
	python3 -m pytest -q

all: data train web eval
