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
DISTRICTS = {
    "dhaka": ("ঢাকা", "Dhaka"), "chattogram": ("চট্টগ্রাম", "Chattogram"),
    "cumilla": ("কুমিল্লা", "Cumilla"), "sylhet": ("সিলেট", "Sylhet"),
    "rajshahi": ("রাজশাহী", "Rajshahi"), "khulna": ("খুলনা", "Khulna"),
    "barishal": ("বরিশাল", "Barishal"), "rangpur": ("রংপুর", "Rangpur"),
    "mymensingh": ("ময়মনসিংহ", "Mymensingh"), "gazipur": ("গাজীপুর", "Gazipur"),
    "narayanganj": ("নারায়ণগঞ্জ", "Narayanganj"), "noakhali": ("নোয়াখালী", "Noakhali"),
    "bogura": ("বগুড়া", "Bogura"), "jashore": ("যশোর", "Jashore"),
    "feni": ("ফেনী", "Feni"), "other": ("অন্যান্য", "Other"),
}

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
            ends = "ের|র|ে|টা|ও|ই" + ("|তে|য়|য়|েতে|কে|দের|গুলো|টাই|েও|েই" if loose else "")
            suffix = f"(?:{ends})?" if re.search(r"[ঀ-৿]", a) else ("(?:s|es)?" if loose else "")
            m = re.search(rf"(?<![a-zঀ-৿]){re.escape(a)}{suffix}(?![a-zঀ-৿])", t)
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
