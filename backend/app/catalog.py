"""Question bank and reference data for the demo."""

from __future__ import annotations

import re

from .normalize import nfc

PRODUCTS = {
    "rice": ("চাল", "Rice", ["চাল", "চাউল", "rice", "chal", "chaul", "মিনিকেট", "miniket"]),
    "lentil": ("ডাল", "Lentils", ["ডাল", "মসুর", "dal", "daal", "lentil", "lentils"]),
    "oil": ("তেল", "Cooking oil", ["তেল", "সয়াবিন", "oil", "tel"]),
    "sugar": ("চিনি", "Sugar", ["চিনি", "sugar", "chini"]),
    "flour": ("আটা", "Flour", ["আটা", "ময়দা", "flour", "ata", "atta"]),
    "salt": ("লবণ", "Salt", ["লবণ", "লবন", "salt", "lobon"]),
    "onion": ("পেঁয়াজ", "Onion", ["পেঁয়াজ", "পিঁয়াজ", "onion", "peyaj", "piyaj"]),
    "potato": ("আলু", "Potato", ["আলু", "potato", "alu"]),
    "egg": ("ডিম", "Eggs", ["ডিম", "egg", "eggs", "dim"]),
    "milk": ("দুধ", "Milk", ["দুধ", "milk", "dudh"]),
    "biscuit": ("বিস্কুট", "Biscuits", ["বিস্কুট", "biscuit", "biscuits", "biskut"]),
    "tea": ("চা", "Tea", ["চা", "চাপাতা", "tea", "cha"]),
    "soap": ("সাবান", "Soap", ["সাবান", "soap", "shaban"]),
}
UNITS = {"oil": ("লিটার", "litre"), "milk": ("লিটার", "litre"), "egg": ("হালি (৪টা)", "hali (4)"),
         "biscuit": ("প্যাকেট", "packet"), "soap": ("পিস", "piece")}
UNIT_ALIASES = {
    "kg": ["কেজি", "kg", "kilo", "কিলো", "keji"], "litre": ["লিটার", "litre", "liter"],
    "hali (4)": ["হালি", "hali"], "packet": ["প্যাকেট", "packet"], "piece": ["পিস", "piece", "pis"],
    "dozen": ["ডজন", "dozen"], "sack": ["বস্তা", "bosta", "sack"],
}
SHOP_TYPES = {
    "grocery": ("মুদি দোকান", "Grocery", ["মুদি", "grocery", "mudi", "মুদির"]),
    "pharmacy": ("ফার্মেসি", "Pharmacy", ["ফার্মেসি", "ফার্মেসী", "ঔষধ", "ওষুধ", "pharmacy", "oshudh"]),
    "tea_stall": ("চায়ের দোকান", "Tea stall", ["চায়ের", "tea", "chayer", "cha"]),
    "clothing": ("কাপড়ের দোকান", "Clothing", ["কাপড়", "কাপড়ের", "clothing", "clothes", "kapor"]),
    "vegetable": ("সবজির দোকান", "Vegetables", ["সবজি", "সবজির", "vegetable", "shobji", "sobji"]),
    "electronics": ("ইলেকট্রনিক্স", "Electronics", ["ইলেকট্রনিক্স", "মোবাইল", "electronics", "mobile"]),
    "stationery": ("স্টেশনারি", "Stationery", ["স্টেশনারি", "লাইব্রেরি", "বইয়ের", "stationery", "library"]),
}
PAYMENTS = {
    "cash": ("নগদ টাকা", "Cash", ["নগদ টাকা", "ক্যাশ", "cash", "nogod taka"]),
    "bkash": ("বিকাশ", "bKash", ["বিকাশ", "bkash", "bikash"]),
    "nagad": ("নগদ (MFS)", "Nagad", ["নগদ", "nagad", "nogod"]),
    "rocket": ("রকেট", "Rocket", ["রকেট", "rocket"]),
    "bank": ("ব্যাংক", "Bank transfer", ["ব্যাংক", "bank"]),
    "card": ("কার্ড", "Card", ["কার্ড", "card"]),
}
CHALLENGES = {
    "price_rise": ("দাম বৃদ্ধি", "Rising prices", ["দাম", "price", "prices", "dam", "মূল্য"]),
    "competition": ("প্রতিযোগিতা", "Competition", ["প্রতিযোগিতা", "competition", "protijogita"]),
    "shortage": ("সরবরাহ ঘাটতি", "Supply shortage", ["সাপ্লাই", "সরবরাহ", "ঘাটতি", "supply", "shortage"]),
    "credit": ("বাকি", "Customer credit", ["বাকি", "বাকী", "credit", "baki"]),
    "rent": ("ভাড়া", "Rent", ["ভাড়া", "rent", "vara", "bhara"]),
    "transport": ("পরিবহন", "Transport", ["পরিবহন", "গাড়ি", "transport", "transportation"]),
    "tax": ("কর", "Tax", ["ভ্যাট", "ট্যাক্স", "tax", "vat"]),
    "low_demand": ("কম চাহিদা", "Low demand", ["কাস্টমার কম", "বিক্রি কম", "low sales", "fewer customers", "customer kom"]),
}
# 64 districts, grouped by division. Keys of the first 15 are kept as they were, so stored interviews still match.
DIVISIONS = {
    "dhaka": ("ঢাকা বিভাগ", "Dhaka division"),
    "chattogram": ("চট্টগ্রাম বিভাগ", "Chattogram division"),
    "rajshahi": ("রাজশাহী বিভাগ", "Rajshahi division"),
    "khulna": ("খুলনা বিভাগ", "Khulna division"),
    "barishal": ("বরিশাল বিভাগ", "Barishal division"),
    "sylhet": ("সিলেট বিভাগ", "Sylhet division"),
    "rangpur": ("রংপুর বিভাগ", "Rangpur division"),
    "mymensingh": ("ময়মনসিংহ বিভাগ", "Mymensingh division"),
}
DISTRICTS = {
    "dhaka": ("ঢাকা", "Dhaka"),
    "gazipur": ("গাজীপুর", "Gazipur"),
    "narayanganj": ("নারায়ণগঞ্জ", "Narayanganj"),
    "narsingdi": ("নরসিংদী", "Narsingdi"),
    "munshiganj": ("মুন্সীগঞ্জ", "Munshiganj"),
    "manikganj": ("মানিকগঞ্জ", "Manikganj"),
    "tangail": ("টাঙ্গাইল", "Tangail"),
    "kishoreganj": ("কিশোরগঞ্জ", "Kishoreganj"),
    "faridpur": ("ফরিদপুর", "Faridpur"),
    "madaripur": ("মাদারীপুর", "Madaripur"),
    "shariatpur": ("শরীয়তপুর", "Shariatpur"),
    "rajbari": ("রাজবাড়ী", "Rajbari"),
    "gopalganj": ("গোপালগঞ্জ", "Gopalganj"),
    "chattogram": ("চট্টগ্রাম", "Chattogram"),
    "coxsbazar": ("কক্সবাজার", "Cox's Bazar"),
    "cumilla": ("কুমিল্লা", "Cumilla"),
    "feni": ("ফেনী", "Feni"),
    "noakhali": ("নোয়াখালী", "Noakhali"),
    "lakshmipur": ("লক্ষ্মীপুর", "Lakshmipur"),
    "chandpur": ("চাঁদপুর", "Chandpur"),
    "brahmanbaria": ("ব্রাহ্মণবাড়িয়া", "Brahmanbaria"),
    "khagrachhari": ("খাগড়াছড়ি", "Khagrachhari"),
    "rangamati": ("রাঙ্গামাটি", "Rangamati"),
    "bandarban": ("বান্দরবান", "Bandarban"),
    "rajshahi": ("রাজশাহী", "Rajshahi"),
    "bogura": ("বগুড়া", "Bogura"),
    "joypurhat": ("জয়পুরহাট", "Joypurhat"),
    "naogaon": ("নওগাঁ", "Naogaon"),
    "natore": ("নাটোর", "Natore"),
    "chapainawabganj": ("চাঁপাইনবাবগঞ্জ", "Chapainawabganj"),
    "pabna": ("পাবনা", "Pabna"),
    "sirajganj": ("সিরাজগঞ্জ", "Sirajganj"),
    "khulna": ("খুলনা", "Khulna"),
    "bagerhat": ("বাগেরহাট", "Bagerhat"),
    "satkhira": ("সাতক্ষীরা", "Satkhira"),
    "jashore": ("যশোর", "Jashore"),
    "jhenaidah": ("ঝিনাইদহ", "Jhenaidah"),
    "magura": ("মাগুরা", "Magura"),
    "narail": ("নড়াইল", "Narail"),
    "kushtia": ("কুষ্টিয়া", "Kushtia"),
    "chuadanga": ("চুয়াডাঙ্গা", "Chuadanga"),
    "meherpur": ("মেহেরপুর", "Meherpur"),
    "barishal": ("বরিশাল", "Barishal"),
    "barguna": ("বরগুনা", "Barguna"),
    "bhola": ("ভোলা", "Bhola"),
    "jhalokati": ("ঝালকাঠি", "Jhalokati"),
    "patuakhali": ("পটুয়াখালী", "Patuakhali"),
    "pirojpur": ("পিরোজপুর", "Pirojpur"),
    "sylhet": ("সিলেট", "Sylhet"),
    "moulvibazar": ("মৌলভীবাজার", "Moulvibazar"),
    "habiganj": ("হবিগঞ্জ", "Habiganj"),
    "sunamganj": ("সুনামগঞ্জ", "Sunamganj"),
    "rangpur": ("রংপুর", "Rangpur"),
    "dinajpur": ("দিনাজপুর", "Dinajpur"),
    "gaibandha": ("গাইবান্ধা", "Gaibandha"),
    "kurigram": ("কুড়িগ্রাম", "Kurigram"),
    "lalmonirhat": ("লালমনিরহাট", "Lalmonirhat"),
    "nilphamari": ("নীলফামারী", "Nilphamari"),
    "panchagarh": ("পঞ্চগড়", "Panchagarh"),
    "thakurgaon": ("ঠাকুরগাঁও", "Thakurgaon"),
    "mymensingh": ("ময়মনসিংহ", "Mymensingh"),
    "jamalpur": ("জামালপুর", "Jamalpur"),
    "netrokona": ("নেত্রকোণা", "Netrokona"),
    "sherpur": ("শেরপুর", "Sherpur"),
    "other": ("অন্যান্য", "Other"),
}
DIVISION_OF = {"dhaka": "dhaka", "gazipur": "dhaka", "narayanganj": "dhaka", "narsingdi": "dhaka", "munshiganj": "dhaka", "manikganj": "dhaka", "tangail": "dhaka", "kishoreganj": "dhaka", "faridpur": "dhaka", "madaripur": "dhaka", "shariatpur": "dhaka", "rajbari": "dhaka", "gopalganj": "dhaka", "chattogram": "chattogram", "coxsbazar": "chattogram", "cumilla": "chattogram", "feni": "chattogram", "noakhali": "chattogram", "lakshmipur": "chattogram", "chandpur": "chattogram", "brahmanbaria": "chattogram", "khagrachhari": "chattogram", "rangamati": "chattogram", "bandarban": "chattogram", "rajshahi": "rajshahi", "bogura": "rajshahi", "joypurhat": "rajshahi", "naogaon": "rajshahi", "natore": "rajshahi", "chapainawabganj": "rajshahi", "pabna": "rajshahi", "sirajganj": "rajshahi", "khulna": "khulna", "bagerhat": "khulna", "satkhira": "khulna", "jashore": "khulna", "jhenaidah": "khulna", "magura": "khulna", "narail": "khulna", "kushtia": "khulna", "chuadanga": "khulna", "meherpur": "khulna", "barishal": "barishal", "barguna": "barishal", "bhola": "barishal", "jhalokati": "barishal", "patuakhali": "barishal", "pirojpur": "barishal", "sylhet": "sylhet", "moulvibazar": "sylhet", "habiganj": "sylhet", "sunamganj": "sylhet", "rangpur": "rangpur", "dinajpur": "rangpur", "gaibandha": "rangpur", "kurigram": "rangpur", "lalmonirhat": "rangpur", "nilphamari": "rangpur", "panchagarh": "rangpur", "thakurgaon": "rangpur", "mymensingh": "mymensingh", "jamalpur": "mymensingh", "netrokona": "mymensingh", "sherpur": "mymensingh"}

# key, kind, bn, en
BASE_SLOTS = [
    ("shop_type", "shop_type", "আপনার দোকানটি কী ধরনের?", "What type of shop do you have?"),
    ("years_in_business", "number", "কত বছর ধরে এই দোকান চালাচ্ছেন?", "How many years have you run this shop?"),
    ("daily_customers", "range", "প্রতিদিন আনুমানিক কতজন কাস্টমার আসে?", "About how many customers come each day?"),
    ("daily_sales", "money", "দিনে মোটামুটি কত টাকার বিক্রি হয়?", "Roughly how much do you sell in a day, in taka?"),
    ("top_products", "products", "আপনার দোকানে কোন পণ্যগুলো সবচেয়ে বেশি বিক্রি হয়?", "Which products sell the most in your shop?"),
]
END_SLOTS = [
    ("rising_products", "products", "ইদানীং কোন পণ্যের চাহিদা বাড়ছে?", "Which products are seeing more demand lately?"),
    ("scarce_products", "products", "কোন পণ্য সহজে পাওয়া যাচ্ছে না?", "Which products are hard to get right now?"),
    ("payment_methods", "payments", "কাস্টমাররা কীভাবে টাকা দেন? নগদ, বিকাশ, নাকি অন্য কিছু?", "How do customers pay? Cash, bKash or something else?"),
    ("gives_credit", "yesno", "আপনি কি কাস্টমারদের বাকিতে পণ্য দেন?", "Do you sell to customers on credit?"),
    ("challenges", "challenges", "ব্যবসায় এখন আপনার সবচেয়ে বড় সমস্যা কী?", "What is your biggest business challenge right now?"),
]
MAX_PRODUCTS = 3


def match(catalog: dict, text: str, loose: bool = False) -> list[str]:
    """Whole-word alias match. Bangla case endings (চালের, চিনিও) are allowed; loose also allows বাসায়, লাইব্রেরিতে."""
    t = nfc(text).lower()
    found = []
    for key, (_, _, aliases) in catalog.items():
        for a in aliases:
            a = nfc(a).lower()
            bangla = bool(re.search(r"[ঀ-৿]", a))
            ends = "ের|র|ে|টা|ও|ই" + ("|তে|য়|য়|েতে|কে|দের|গুলো|টাই|েও|েই" if loose else "")
            suffix = (f"(?:{ends})?" + ("(?:ই|ও)?" if loose else "")) if bangla else ("(?:s|es)?" if loose else "")
            # Loose: a choice written with its ending (বাসায়) also matches the same word with another ending (বাসাতেই).
            bases = [a]
            if loose and bangla:
                stem = re.sub(rf"(?:{ends})$", "", a)
                if stem != a and len(stem) >= 3:
                    bases.append(stem)
            m = next((m for b in bases if (m := re.search(rf"(?<![a-zঀ-৿]){re.escape(b)}{suffix}(?![a-zঀ-৿])", t))), None)
            if m:
                found.append((m.start(), key))
                break
    found = [k for _, k in sorted(found)]
    # "নগদ টাকা" is cash, not the Nagad wallet, unless "নগদ" appears again.
    if catalog is PAYMENTS and "nagad" in found:
        rest = re.sub("নগদ টাকা|nogod taka", "", t)
        if not re.search("নগদ|nagad|nogod", rest):
            found.remove("nagad")
    return found


def unit_for(product: str) -> tuple[str, str]:
    return UNITS.get(product, ("কেজি", "kg"))


def find_unit(text: str) -> str | None:
    t = nfc(text).lower()
    for unit, aliases in UNIT_ALIASES.items():
        if any(re.search(rf"(?<![a-z]){re.escape(nfc(a))}", t) for a in aliases):
            return unit
    return None


GENITIVE = {"rice": "চালের", "lentil": "ডালের", "oil": "তেলের", "sugar": "চিনির", "flour": "আটার", "salt": "লবণের",
            "onion": "পেঁয়াজের", "potato": "আলুর", "egg": "ডিমের", "milk": "দুধের", "biscuit": "বিস্কুটের",
            "tea": "চায়ের", "soap": "সাবানের"}


def slots_for(values: dict[str, dict | None]) -> list[tuple[str, str, str, str]]:
    """Ordered slots for this interview; product slots depend on earlier answers."""
    slots = list(BASE_SLOTS)
    for p in ((values.get("top_products") or {}).get("items") or [])[:MAX_PRODUCTS]:
        bn, en, _ = PRODUCTS[p]
        ubn, uen = unit_for(p)
        ubn = ubn.split(" (")[0]
        slots.append((f"{p}.variety", "text", f"{GENITIVE[p]} মধ্যে কোন ধরন বা ব্র্যান্ড সবচেয়ে বেশি চলে?",
                      f"Which type or brand of {en.lower()} sells the most?"))
        v = ((values.get(f"{p}.variety") or {}).get("text") or "").strip()
        # Bangla questions are fixed sentences, so a recorded voice can say them.
        nen = f"{v} {en.lower()}" if v and len(v) <= 30 else en.lower()
        slots.append((f"{p}.selling", "price", f"{bn} এখন প্রতি {ubn} কত টাকায় বিক্রি করছেন?",
                      f"What is your selling price for {nen} per {uen}?"))
        slots.append((f"{p}.purchase", "price", f"আর {bn} প্রতি {ubn} কত টাকায় কিনছেন?",
                      f"And what do you pay for {nen} per {uen}?"))
    return slots + END_SLOTS
