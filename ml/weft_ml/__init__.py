"""Weft ML: reading clothing care labels with a trained model.

Pipeline: label photo -> OCR text -> token tagger -> fibre/part normaliser -> assembler
-> structured composition, scored with the same rules as the website.
"""

__version__ = "0.2.0"
