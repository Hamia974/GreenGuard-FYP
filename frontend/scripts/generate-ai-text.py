"""Regenerate frontend/messages/{en,ur}/aiText.json and frontend/lib/i18n/ai-text-source.ts.

The English sentences come from the AI services' own code (Module 3's weather_service.py,
Module 2's recommendations.py and module2b_service.py), so the frontend recognises exactly
what they send. Run from anywhere:  python frontend/scripts/generate-ai-text.py
Change the Urdu below, or add a template here when a service's wording changes.
"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ai" / "Stress_Module"))
from api import recommendations as r, module2b_service as b  # noqa: E402

# --- Weather (Module 3): templates copied from weather_service.py, numbers as {placeholders}
WEATHER = {
 "fungalHighToday": ("Today's temperature ({temp}°C) and humidity ({humidity}%) both fall in the fungal-conducive range (15-30°C, humidity 85% or higher).",
   "آج کا درجہ حرارت ({temp}°C) اور نمی ({humidity}%) دونوں پھپھوندی کے لیے موزوں حد (15 سے 30°C، نمی 85% یا زیادہ) میں ہیں۔"),
 "fungalHighStreak": ("The last {days} days in a row have had conducive conditions (15-30°C, humidity 80% or higher), long enough for fungal pathogens to establish.",
   "پچھلے {days} دن لگاتار پھپھوندی کے لیے موزوں حالات (15 سے 30°C، نمی 80% یا زیادہ) رہے، جو پھپھوندی کی بیماری پھیلنے کے لیے کافی ہیں۔"),
 "fungalModerateHumid": ("Humidity is {humidity}%, above the 65% threshold that raises fungal risk, though today's temperature/humidity combination isn't in the high-risk range.",
   "نمی {humidity}% ہے، جو 65% کی اس حد سے زیادہ ہے جس سے پھپھوندی کا خطرہ بڑھتا ہے، اگرچہ آج کا درجہ حرارت اور نمی مل کر زیادہ خطرے کی حد میں نہیں ہیں۔"),
 "fungalModerateDays": ("{days} of the last 3 days had fungal-conducive conditions (15-30°C, humidity 80% or higher).",
   "پچھلے 3 دنوں میں سے {days} دن پھپھوندی کے لیے موزوں حالات (15 سے 30°C، نمی 80% یا زیادہ) رہے۔"),
 "fungalLow": ("Humidity ({humidity}%) is below the 65% risk threshold and no day in the last 3 was fungal-conducive.",
   "نمی ({humidity}%) خطرے کی 65% حد سے کم ہے اور پچھلے 3 دنوں میں کوئی دن پھپھوندی کے لیے موزوں نہیں تھا۔"),
 "heatHighTemp": ("Current temperature ({temp}°C) exceeds 40°C, the high heat-stress threshold.",
   "موجودہ درجہ حرارت ({temp}°C) 40°C سے زیادہ ہے، جو گرمی کے شدید دباؤ کی حد ہے۔"),
 "heatHighStreak": ("The last {days} days in a row averaged above 35°C, indicating sustained heat exposure.",
   "پچھلے {days} دن لگاتار اوسط درجہ حرارت 35°C سے زیادہ رہا، یعنی فصل مسلسل گرمی میں ہے۔"),
 "heatModerateTemp": ("Current temperature ({temp}°C) exceeds 35°C, the moderate heat-stress threshold.",
   "موجودہ درجہ حرارت ({temp}°C) 35°C سے زیادہ ہے، جو گرمی کے درمیانے دباؤ کی حد ہے۔"),
 "heatModerateDays": ("{days} of the last 3 days averaged above 35°C.",
   "پچھلے 3 دنوں میں سے {days} دن اوسط درجہ حرارت 35°C سے زیادہ رہا۔"),
 "heatLow": ("Current temperature ({temp}°C) is at or below 35°C and no recent day averaged above that threshold.",
   "موجودہ درجہ حرارت ({temp}°C) 35°C یا اس سے کم ہے اور حال میں کسی دن کا اوسط اس حد سے زیادہ نہیں رہا۔"),
 "droughtHigh": ("Only {rain}mm of rain fell in the last 7 days, below the 10mm high-drought threshold.",
   "پچھلے 7 دنوں میں صرف {rain} ملی میٹر بارش ہوئی، جو خشک سالی کی 10 ملی میٹر والی شدید حد سے کم ہے۔"),
 "droughtHighStreak": ("{days} of the last 3 days in a row were dry (under 1mm each), indicating sustained drought.",
   "پچھلے 3 دنوں میں سے {days} دن لگاتار خشک رہے (ہر دن 1 ملی میٹر سے کم بارش)، یعنی مسلسل خشکی ہے۔"),
 "droughtModerate": ("{rain}mm of rain fell in the last 7 days, below the 25mm moderate-drought threshold.",
   "پچھلے 7 دنوں میں {rain} ملی میٹر بارش ہوئی، جو خشک سالی کی 25 ملی میٹر والی درمیانی حد سے کم ہے۔"),
 "droughtModerateDry": ("All of the last 3 days were dry (under 1mm rain each), even though the 7-day total ({rain}mm) is at or above 25mm.",
   "پچھلے تینوں دن خشک رہے (ہر دن 1 ملی میٹر سے کم بارش)، اگرچہ 7 دن کی کل بارش ({rain} ملی میٹر) 25 ملی میٹر یا اس سے زیادہ ہے۔"),
 "droughtLow": ("{rain}mm of rain fell in the last 7 days, at or above the 25mm threshold, with no sustained dry streak.",
   "پچھلے 7 دنوں میں {rain} ملی میٹر بارش ہوئی، جو 25 ملی میٹر کی حد کے برابر یا زیادہ ہے، اور کوئی لمبا خشک وقفہ نہیں رہا۔"),
}

# --- Soil (Module 2): fixed sentences taken from the service itself
ph = {k: b._ph_lockout(v)[1] for k, v in
      [("phStrongAcid", 4.5), ("phAcid", 5.2), ("phGood", 6.5), ("phSlightlyHigh", 7.2), ("phAlkaline", 7.8), ("phStrongAlkaline", 8.5)]}
notes = r.build_recommendation_notes({}, {t: {"level": "low", "confidence": 0.9} for t in r.RISK_TARGETS} | {"input_typicality": {"flag": "unusual"}})
FIXED_EN = {"noProblems": r._headline([]), "caveat": notes["caveat"], "reliability": notes["reliability_note"], **ph}
FIXED_UR = {
 "noProblems": "غذائی اجزاء کا کوئی مسئلہ نہیں ملا — آپ کی فصل کو خوراک پوری مل رہی ہے۔",
 "caveat": "یہ مشورہ آپ کے جوابات اور سوائل میٹر کی ریڈنگز پر مبنی ہے۔ اگر آپ کو غذائی اجزاء کی بالکل درست مقدار چاہیے تو مٹی کا لیبارٹری ٹیسٹ کروا لیں۔",
 "reliability": "آپ کے فارم کی تفصیلات عام سے کچھ مختلف ہیں — بہتر نتیجے کے لیے اپنے مقامی زراعت افسر سے بھی مشورہ کریں۔",
 "phStrongAcid": "مٹی بہت زیادہ تیزابی ہے۔ اس سے پوٹاشیم، نائٹروجن، فاسفورس، کیلشیم اور میگنیشیم بہت کم ملتے ہیں — اور ایلومینیم/مینگنیز زہریلی حد تک بڑھ سکتے ہیں۔ صرف کھاد سے یہ ٹھیک نہیں ہوگا؛ چونا ڈالنے پر غور کریں۔ تصدیق اور درستی کے لیے مٹی کا لیبارٹری ٹیسٹ کروانا بہتر ہے۔",
 "phAcid": "مٹی تیزابی ہے۔ فاسفورس جکڑا جانے لگا ہے، اور ایلومینیم/مینگنیز کی مقدار بڑھ رہی ہے۔ اس پر نظر رکھیں۔",
 "phGood": "pH اچھی حد میں ہے — زیادہ تر غذائی اجزاء، بشمول فاسفورس اور زنک اور آئرن جیسے چھوٹے اجزاء، پودے کو آسانی سے مل رہے ہیں۔",
 "phSlightlyHigh": "pH تھوڑا زیادہ ہے۔ چھوٹے غذائی اجزاء (زنک، آئرن، مینگنیز) کم ملنے لگے ہیں۔",
 "phAlkaline": "مٹی کھاری (الکلائن) ہے۔ آئرن، مینگنیز اور زنک کم مل رہے ہیں — اس سے کھاد ڈالنے کے باوجود پتے پیلے ہو سکتے ہیں۔ فاسفورس بھی کیلشیم سے جڑنے لگا ہے۔",
 "phStrongAlkaline": "مٹی بہت زیادہ کھاری (الکلائن) ہے۔ زنک، آئرن، مینگنیز اور تانبا غالباً بری طرح جکڑے ہوئے ہیں، اور فاسفورس کیلشیم سے جڑا ہوا ہے۔ کھاری اور چونے والی مٹی میں یہ عام مسئلہ ہے، اور کھاد جتنی بھی ڈالی ہو، زنک کی کمی کی ایک بڑی وجہ یہی ہوتی ہے۔ تصدیق اور درستی کے لیے مٹی کا لیبارٹری ٹیسٹ کروانا بہتر ہے۔",
}
HEADLINE = {  # {names} = nutrient list
 "needsFirstOne": ("{names} needs attention first.", "سب سے پہلے {names} پر توجہ دیں۔"),
 "needsFirstMany": ("{names} need attention first.", "سب سے پہلے {names} پر توجہ دیں۔"),
 "keepEye": ("Keep an eye on {names}.", "{names} پر نظر رکھیں۔"),
 "mayNeed": ("{names} may need attention.", "{names} پر توجہ کی ضرورت ہو سکتی ہے۔"),
}
why_en = {
 "yellowOld": r.DOMINANT_SYMPTOM["nitrogen_risk"][1], "purpleTint": r.DOMINANT_SYMPTOM["phosphorus_risk"][1],
 "scorchedEdges": r.DOMINANT_SYMPTOM["potassium_risk"][1], "veinsOld": r.DOMINANT_SYMPTOM["magnesium_risk"][1],
 "veinsYoung": r.DOMINANT_SYMPTOM["zinc_risk"][1], "curling": r.DOMINANT_SYMPTOM["boron_risk"][1],
 "sandy": "sandy soil (nutrients wash out faster)",
 "salineZinc": r.SALINE_REASON["zinc_risk"], "salinePhosphorus": r.SALINE_REASON["phosphorus_risk"],
 "salineMagnesium": r.SALINE_REASON["magnesium_risk"], "salineOther": r.SALINE_REASON_DEFAULT,
 "noFertilizer": "no fertilizer applied", "longSinceFertilizer": "it's been a long time since fertilizer",
 "notEnoughWater": "not enough water", "overallPattern": "based on the overall pattern of your answers",
}
# make sure the literal ones really are in the service
src = (ROOT / "ai/Stress_Module/api/recommendations.py").read_text(encoding="utf-8")
for k in ("sandy", "noFertilizer", "longSinceFertilizer", "notEnoughWater", "overallPattern"):
    assert f'"{why_en[k]}"' in src, k
why_ur = {
 "yellowOld": "پرانے پتوں کا پیلا پن", "purpleTint": "پتوں پر جامنی یا سرخی مائل رنگت",
 "scorchedEdges": "پتوں کے بھورے، جھلسے ہوئے کنارے", "veinsOld": "پرانے پتوں کی رگوں کے بیچ پیلا پن",
 "veinsYoung": "نئے پتوں کی رگوں کے بیچ پیلا پن", "curling": "مڑے ہوئے اور بھربھرے پتے",
 "sandy": "ریتلی مٹی (غذائی اجزاء جلدی بہہ جاتے ہیں)",
 "salineZinc": "نمک زدہ مٹی (زنک کو جکڑ لیتی ہے، جڑیں اسے نہیں لے پاتیں)",
 "salinePhosphorus": "نمک زدہ مٹی (فاسفورس کیلشیم سے جڑ کر پودے کو نہیں ملتا)",
 "salineMagnesium": "نمک زدہ مٹی (میگنیشیم کے جذب میں رکاوٹ بنتی ہے)",
 "salineOther": "نمک زدہ مٹی (غذائی اجزاء کا جذب مشکل بناتی ہے)",
 "noFertilizer": "کوئی کھاد نہیں ڈالی گئی", "longSinceFertilizer": "کھاد ڈالے کافی عرصہ ہو گیا ہے",
 "notEnoughWater": "پانی کافی نہیں", "overallPattern": "آپ کے جوابات کے مجموعی انداز کی بنیاد پر",
}
NUTRIENTS_UR = {"Nitrogen": "نائٹروجن", "Phosphorus": "فاسفورس", "Potassium": "پوٹاشیم", "Magnesium": "میگنیشیم", "Zinc": "زنک", "Boron": "بوران"}

def messages(lang):
    i = 0 if lang == "en" else 1
    return {
      "weather": {k: v[i] for k, v in WEATHER.items()},
      "soil": {**({k: v for k, v in FIXED_EN.items()} if lang == "en" else FIXED_UR),
               **{k: v[i] for k, v in HEADLINE.items()}},
      "why": why_en if lang == "en" else why_ur,
      "nutrients": {n: (n if lang == "en" else u) for n, u in NUTRIENTS_UR.items()},
      "listSeparator": ", " if lang == "en" else "، ",
      "and": " and " if lang == "en" else " اور ",
    }
assert set(FIXED_UR) == set(FIXED_EN)
for lang in ("en", "ur"):
    p = ROOT / f"frontend/messages/{lang}/aiText.json"
    p.write_bytes((json.dumps(messages(lang), ensure_ascii=False, indent=2) + "\r\n").replace("\n", "\r\n").replace("\r\r\n", "\r\n").encode("utf-8"))

# TS table of the English source text
def ts_obj(d): return "{\r\n" + "".join(f"  {k}: {json.dumps(v, ensure_ascii=False)},\r\n" for k, v in d.items()) + "}"
ts = ("// Generated from the AI services' own wording (Module 3 weather_service.py,\r\n"
      "// Module 2 recommendations.py and module2b_service.py). Keep in step with\r\n"
      "// messages/*/aiText.json; regenerate with frontend/scripts/generate-ai-text.py.\r\n\r\n"
      f"export const WEATHER_TEMPLATES = {ts_obj({k: v[0] for k, v in WEATHER.items()})} as const;\r\n\r\n"
      f"export const SOIL_FIXED = {ts_obj(FIXED_EN)} as const;\r\n\r\n"
      f"export const SOIL_HEADLINES = {ts_obj({k: v[0] for k, v in HEADLINE.items()})} as const;\r\n\r\n"
      f"export const WHY_PHRASES = {ts_obj(why_en)} as const;\r\n")
(ROOT / "frontend/lib/i18n/ai-text-source.ts").write_bytes(ts.encode("utf-8"))
print("written", len(WEATHER), len(FIXED_EN), len(HEADLINE), len(why_en))
