// Generated from the AI services' own wording (Module 3 weather_service.py,
// Module 2 recommendations.py and module2b_service.py). Keep in step with
// messages/*/aiText.json; regenerate with frontend/scripts/generate-ai-text.py.

export const WEATHER_TEMPLATES = {
  fungalHighToday: "Today's temperature ({temp}°C) and humidity ({humidity}%) both fall in the fungal-conducive range (15-30°C, humidity 85% or higher).",
  fungalHighStreak: "The last {days} days in a row have had conducive conditions (15-30°C, humidity 80% or higher), long enough for fungal pathogens to establish.",
  fungalModerateHumid: "Humidity is {humidity}%, above the 65% threshold that raises fungal risk, though today's temperature/humidity combination isn't in the high-risk range.",
  fungalModerateDays: "{days} of the last 3 days had fungal-conducive conditions (15-30°C, humidity 80% or higher).",
  fungalLow: "Humidity ({humidity}%) is below the 65% risk threshold and no day in the last 3 was fungal-conducive.",
  heatHighTemp: "Current temperature ({temp}°C) exceeds 40°C, the high heat-stress threshold.",
  heatHighStreak: "The last {days} days in a row averaged above 35°C, indicating sustained heat exposure.",
  heatModerateTemp: "Current temperature ({temp}°C) exceeds 35°C, the moderate heat-stress threshold.",
  heatModerateDays: "{days} of the last 3 days averaged above 35°C.",
  heatLow: "Current temperature ({temp}°C) is at or below 35°C and no recent day averaged above that threshold.",
  droughtHigh: "Only {rain}mm of rain fell in the last 7 days, below the 10mm high-drought threshold.",
  droughtHighStreak: "{days} of the last 3 days in a row were dry (under 1mm each), indicating sustained drought.",
  droughtModerate: "{rain}mm of rain fell in the last 7 days, below the 25mm moderate-drought threshold.",
  droughtModerateDry: "All of the last 3 days were dry (under 1mm rain each), even though the 7-day total ({rain}mm) is at or above 25mm.",
  droughtLow: "{rain}mm of rain fell in the last 7 days, at or above the 25mm threshold, with no sustained dry streak.",
} as const;

export const SOIL_FIXED = {
  noProblems: "No nutrient problems detected — your crop looks well fed.",
  caveat: "This advice is based on your answers and soil-meter readings. A soil lab test can add exact nutrient levels if you need them.",
  reliability: "Your farm details are a bit different from usual — for best results, also ask your local agriculture officer.",
  phStrongAcid: "Soil is strongly acidic. This severely limits potassium, nitrogen, phosphorus, calcium, and magnesium — and can raise aluminum/manganese to toxic levels. Fertilizer alone will not fix this; consider liming. A laboratory soil test is recommended to confirm and guide correction.",
  phAcid: "Soil is acidic. Phosphorus is starting to lock up, and aluminum/manganese levels are rising. Worth monitoring.",
  phGood: "pH is in a good range — most nutrients, including phosphorus and micronutrients like zinc and iron, are readily available to your plant.",
  phSlightlyHigh: "pH is slightly high. Micronutrients (zinc, iron, manganese) are starting to become less available.",
  phAlkaline: "Soil is alkaline. Iron, manganese, and zinc availability is dropping — this can cause yellowing even if fertilizer was applied. Phosphorus is also starting to lock with calcium.",
  phStrongAlkaline: "Soil is strongly alkaline. Zinc, iron, manganese, and copper are likely severely locked up, and phosphorus is bound with calcium. This is a common issue in alkaline/calcareous soils and is a frequent cause of zinc deficiency regardless of fertilizer history. A laboratory soil test is recommended to confirm and guide correction.",
} as const;

export const SOIL_HEADLINES = {
  needsFirstOne: "{names} needs attention first.",
  needsFirstMany: "{names} need attention first.",
  keepEye: "Keep an eye on {names}.",
  mayNeed: "{names} may need attention.",
} as const;

export const WHY_PHRASES = {
  yellowOld: "yellowing on your older leaves",
  purpleTint: "the purple/reddish tint on leaves",
  scorchedEdges: "the brown, scorched leaf edges",
  veinsOld: "yellowing between the veins of older leaves",
  veinsYoung: "yellowing between the veins of young leaves",
  curling: "the curling/brittle leaves",
  sandy: "sandy soil (nutrients wash out faster)",
  salineZinc: "salt-affected soil (locks up zinc so roots can't take it in)",
  salinePhosphorus: "salt-affected soil (phosphorus binds with calcium and becomes unavailable)",
  salineMagnesium: "salt-affected soil (competes with magnesium uptake)",
  salineOther: "salt-affected soil (makes nutrient uptake harder)",
  noFertilizer: "no fertilizer applied",
  longSinceFertilizer: "it's been a long time since fertilizer",
  notEnoughWater: "not enough water",
  overallPattern: "based on the overall pattern of your answers",
} as const;
