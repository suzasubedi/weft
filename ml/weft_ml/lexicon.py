"""Multilingual vocabulary for generating realistic care labels.

Fibre ids match the website (src/data/materials.ts). Names are the forms commonly printed
on EU/US care labels. The first name in each list is the most common form.

This vocabulary is only used to *generate* training data. The trained model never looks
words up here: it has to learn from examples, including OCR-damaged ones.
"""

from __future__ import annotations

LANGS = ("en", "fr", "es", "de", "it", "pt", "nl", "pl", "fi", "sv")

# fibre id -> language -> printed names
FIBRES: dict[str, dict[str, list[str]]] = {
    "cotton": {
        "en": ["cotton"], "fr": ["coton"], "es": ["algodón"], "de": ["Baumwolle"], "it": ["cotone"],
        "pt": ["algodão"], "nl": ["katoen"], "pl": ["bawełna"], "fi": ["puuvilla"], "sv": ["bomull"],
    },
    "organic-cotton": {
        "en": ["organic cotton"], "fr": ["coton biologique", "coton bio"], "es": ["algodón orgánico"],
        "de": ["Bio-Baumwolle"], "it": ["cotone biologico"], "pt": ["algodão orgânico"],
        "nl": ["biologisch katoen"], "pl": ["bawełna organiczna"], "fi": ["luomupuuvilla"],
        "sv": ["ekologisk bomull"],
    },
    "recycled-cotton": {
        "en": ["recycled cotton"], "fr": ["coton recyclé"], "es": ["algodón reciclado"],
        "de": ["recycelte Baumwolle"], "it": ["cotone riciclato"], "pt": ["algodão reciclado"],
        "nl": ["gerecycled katoen"], "pl": ["bawełna z recyklingu"], "fi": ["kierrätetty puuvilla"],
        "sv": ["återvunnen bomull"],
    },
    "polyester": {
        "en": ["polyester"], "fr": ["polyester"], "es": ["poliéster"], "de": ["Polyester"],
        "it": ["poliestere"], "pt": ["poliéster"], "nl": ["polyester"], "pl": ["poliester"],
        "fi": ["polyesteri"], "sv": ["polyester"],
    },
    "recycled-polyester": {
        "en": ["recycled polyester"], "fr": ["polyester recyclé"], "es": ["poliéster reciclado"],
        "de": ["recyceltes Polyester"], "it": ["poliestere riciclato"], "pt": ["poliéster reciclado"],
        "nl": ["gerecycled polyester"], "pl": ["poliester z recyklingu"], "fi": ["kierrätetty polyesteri"],
        "sv": ["återvunnen polyester"],
    },
    "nylon": {
        "en": ["polyamide", "nylon"], "fr": ["polyamide"], "es": ["poliamida"], "de": ["Polyamid"],
        "it": ["poliammide"], "pt": ["poliamida"], "nl": ["polyamide"], "pl": ["poliamid"],
        "fi": ["polyamidi"], "sv": ["polyamid"],
    },
    "recycled-nylon": {
        "en": ["recycled polyamide", "recycled nylon"], "fr": ["polyamide recyclé"],
        "es": ["poliamida reciclada"], "de": ["recyceltes Polyamid"], "it": ["poliammide riciclata"],
        "pt": ["poliamida reciclada"], "nl": ["gerecycled polyamide"], "pl": ["poliamid z recyklingu"],
        "fi": ["kierrätetty polyamidi"], "sv": ["återvunnen polyamid"],
    },
    "elastane": {
        "en": ["elastane", "spandex"], "fr": ["élasthanne"], "es": ["elastano"], "de": ["Elasthan"],
        "it": ["elastan"], "pt": ["elastano"], "nl": ["elastaan"], "pl": ["elastan"],
        "fi": ["elastaani"], "sv": ["elastan"],
    },
    "viscose": {
        "en": ["viscose", "rayon"], "fr": ["viscose"], "es": ["viscosa"], "de": ["Viskose"],
        "it": ["viscosa"], "pt": ["viscose"], "nl": ["viscose"], "pl": ["wiskoza"],
        "fi": ["viskoosi"], "sv": ["viskos"],
    },
    "lyocell": {
        "en": ["lyocell"], "fr": ["lyocell"], "es": ["lyocell", "liocel"], "de": ["Lyocell"],
        "it": ["lyocell"], "pt": ["liocel", "lyocell"], "nl": ["lyocell"], "pl": ["lyocell"],
        "fi": ["lyocell"], "sv": ["lyocell"],
    },
    "modal": {
        "en": ["modal"], "fr": ["modal"], "es": ["modal"], "de": ["Modal"], "it": ["modal"],
        "pt": ["modal"], "nl": ["modal"], "pl": ["modal"], "fi": ["modaali"], "sv": ["modal"],
    },
    "ecovero": {
        "en": ["LENZING™ ECOVERO™ viscose", "ECOVERO™ viscose"], "fr": ["viscose LENZING™ ECOVERO™"],
        "es": ["viscosa LENZING™ ECOVERO™"], "de": ["LENZING™ ECOVERO™ Viskose"],
        "it": ["viscosa LENZING™ ECOVERO™"],
    },
    "linen": {
        "en": ["linen", "flax"], "fr": ["lin"], "es": ["lino"], "de": ["Leinen"], "it": ["lino"],
        "pt": ["linho"], "nl": ["linnen"], "pl": ["len"], "fi": ["pellava"], "sv": ["lin"],
    },
    "organic-linen": {"en": ["organic linen"], "fr": ["lin biologique"], "de": ["Bio-Leinen"], "it": ["lino biologico"]},
    "hemp": {
        "en": ["hemp"], "fr": ["chanvre"], "es": ["cáñamo"], "de": ["Hanf"], "it": ["canapa"],
        "pt": ["cânhamo"], "nl": ["hennep"], "pl": ["konopie"], "fi": ["hamppu"], "sv": ["hampa"],
    },
    "organic-hemp": {"en": ["organic hemp"], "fr": ["chanvre biologique"], "de": ["Bio-Hanf"]},
    "ramie": {"en": ["ramie"], "fr": ["ramie"], "es": ["ramio"], "de": ["Ramie"], "it": ["ramie"]},
    "wool": {
        "en": ["wool", "merino wool"], "fr": ["laine"], "es": ["lana"], "de": ["Wolle"], "it": ["lana"],
        "pt": ["lã"], "nl": ["wol"], "pl": ["wełna"], "fi": ["villa"], "sv": ["ull"],
    },
    "recycled-wool": {
        "en": ["recycled wool"], "fr": ["laine recyclée"], "es": ["lana reciclada"], "de": ["recycelte Wolle"],
        "it": ["lana riciclata"], "pt": ["lã reciclada"], "nl": ["gerecyclede wol"], "pl": ["wełna z recyklingu"],
        "fi": ["kierrätetty villa"], "sv": ["återvunnen ull"],
    },
    "acrylic": {
        "en": ["acrylic"], "fr": ["acrylique"], "es": ["acrílico"], "de": ["Polyacryl"], "it": ["acrilico"],
        "pt": ["acrílico"], "nl": ["acryl"], "pl": ["akryl"], "fi": ["akryyli"], "sv": ["akryl"],
    },
    "silk": {
        "en": ["silk"], "fr": ["soie"], "es": ["seda"], "de": ["Seide"], "it": ["seta"], "pt": ["seda"],
        "nl": ["zijde"], "pl": ["jedwab"], "fi": ["silkki"], "sv": ["siden"],
    },
    "cashmere": {
        "en": ["cashmere"], "fr": ["cachemire"], "es": ["cachemira"], "de": ["Kaschmir"], "it": ["cashmere"],
        "pt": ["caxemira"], "nl": ["kasjmier"], "pl": ["kaszmir"], "fi": ["kashmir"], "sv": ["kashmir"],
    },
    "polyurethane": {
        "en": ["polyurethane"], "fr": ["polyuréthane"], "es": ["poliuretano"], "de": ["Polyurethan"],
        "it": ["poliuretano"], "pt": ["poliuretano"], "nl": ["polyurethaan"], "pl": ["poliuretan"],
        "fi": ["polyuretaani"], "sv": ["polyuretan"],
    },
    "cupro": {"en": ["cupro"], "fr": ["cupro"], "es": ["cupro"], "de": ["Cupro"], "it": ["cupro"]},
    "bamboo-viscose": {
        "en": ["bamboo viscose", "viscose from bamboo"], "fr": ["viscose de bambou"],
        "es": ["viscosa de bambú"], "de": ["Bambusviskose"], "it": ["viscosa di bambù"],
    },
}

# Short fibre codes used on many European labels (e.g. "60% CO 40% PES").
FIBRE_CODES: dict[str, list[str]] = {
    "cotton": ["CO"],
    "polyester": ["PES", "PL"],
    "nylon": ["PA"],
    "elastane": ["EA", "EL"],
    "wool": ["WO"],
    "linen": ["LI"],
    "viscose": ["CV", "VI"],
    "lyocell": ["CLY"],
    "modal": ["CMD"],
    "silk": ["SE"],
    "acrylic": ["PAN"],
    "cashmere": ["WS"],
    "polyurethane": ["PU"],
    "cupro": ["CUP"],
}

# garment part -> language -> printed names ("main" has no printed name)
PARTS: dict[str, dict[str, list[str]]] = {
    "shell": {
        "en": ["shell", "outer", "main fabric"], "fr": ["extérieur", "tissu principal"],
        "es": ["exterior", "tejido principal"], "de": ["Oberstoff", "Außenmaterial"],
        "it": ["esterno", "tessuto principale"], "pt": ["exterior"], "nl": ["bovenstof", "buitenkant"],
        "pl": ["wierzch"], "fi": ["päällinen"], "sv": ["yttertyg"],
    },
    "lining": {
        "en": ["lining"], "fr": ["doublure"], "es": ["forro"], "de": ["Futter"], "it": ["fodera"],
        "pt": ["forro"], "nl": ["voering"], "pl": ["podszewka"], "fi": ["vuori"], "sv": ["foder"],
    },
    "filling": {
        "en": ["filling", "padding"], "fr": ["rembourrage", "garnissage"], "es": ["relleno"],
        "de": ["Füllung", "Wattierung"], "it": ["imbottitura"], "pt": ["enchimento"], "nl": ["vulling"],
        "pl": ["wypełnienie"], "fi": ["täyte"], "sv": ["fyllning"],
    },
    "trim": {
        "en": ["rib", "trim"], "fr": ["bord-côte"], "es": ["puños"], "de": ["Bündchen"], "it": ["bordi"],
        "pt": ["punhos"], "nl": ["boord"], "pl": ["ściągacz"], "fi": ["resori"], "sv": ["mudd"],
    },
}

COUNTRIES = ["BANGLADESH", "CHINA", "TURKEY", "PORTUGAL", "INDIA", "VIETNAM", "CAMBODIA", "PAKISTAN", "MOROCCO", "ITALY"]

MADE_IN: dict[str, str] = {
    "en": "Made in {c}", "fr": "Fabriqué en {c}", "es": "Hecho en {c}", "de": "Hergestellt in {c}",
    "it": "Prodotto in {c}", "pt": "Fabricado em {c}", "nl": "Gemaakt in {c}", "pl": "Wyprodukowano w {c}",
    "fi": "Valmistettu: {c}", "sv": "Tillverkad i {c}",
}

CARE: dict[str, list[str]] = {
    "en": ["Machine wash 30°C", "Do not tumble dry", "Wash inside out", "Iron low heat", "Do not bleach", "Dry clean only"],
    "fr": ["Lavage en machine 30°C", "Ne pas sécher en machine", "Repassage doux", "Ne pas blanchir"],
    "es": ["Lavar a máquina 30°C", "No usar secadora", "Planchar a baja temperatura", "No usar lejía"],
    "de": ["Maschinenwäsche 30°C", "Nicht im Trockner trocknen", "Links waschen", "Nicht bleichen"],
    "it": ["Lavare in lavatrice a 30°C", "Non asciugare in asciugatrice", "Non candeggiare"],
    "pt": ["Lavar à máquina 30°C", "Não secar na máquina"],
    "nl": ["Machinewas 30°C", "Niet in de droger"],
    "pl": ["Prać w pralce 30°C", "Nie suszyć w suszarce"],
    "fi": ["Konepesu 30°C", "Ei rumpukuivausta"],
    "sv": ["Maskintvätt 30°C", "Torktumla ej"],
}

EXTRA_LINES = [
    "RN {rn}", "CA {ca}", "Style {style}", "Art. {style}", "Size {size}", "Taille {size}", "{size}",
    "Exclusive of decoration", "See reverse for care", "Lot {lot}", "{style}/{lot}",
]

SIZES = ["XS", "S", "M", "L", "XL", "XXL", "36", "38", "40", "42", "EUR 40", "US 8", "UK 12"]
