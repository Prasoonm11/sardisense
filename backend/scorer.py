def calculate_score(temp_c: float, visibility_m: float, aqi: float) -> dict:
    score = 100

    if visibility_m < 200:
        score -= 35
    elif visibility_m < 500:
        score -= 25
    elif visibility_m < 1000:
        score -= 15
    elif visibility_m < 2500:
        score -= 5

    if aqi > 300:
        score -= 40
    elif aqi > 200:
        score -= 30
    elif aqi > 100:
        score -= 15
    elif aqi > 50:
        score -= 5

    if temp_c < 5:
        score -= 25
    elif temp_c < 10:
        score -= 15
    elif temp_c < 15:
        score -= 8

    score = max(0, min(100, int(score)))

    if score >= 80:
        risk_level = "Good"
        commute = "Normal visibility. Safe for morning travel."
    elif score >= 55:
        risk_level = "Moderate"
        commute = "Light fog or haze expected. Use low-beam headlights early."
    elif score >= 30:
        risk_level = "Poor"
        commute = "Heavy fog or haze. Delay non-essential early travel until after 9:00 AM."
    else:
        risk_level = "Severe"
        commute = "Hazardous visibility and air quality. Avoid early outdoor commuting."

    if temp_c < 8:
        clothing = "Thermal base layer, heavy wool sweater, windproof jacket, gloves, and cap."
    elif temp_c < 14:
        clothing = "Light thermal or full-sleeve layer with a warm jacket and scarf."
    elif temp_c < 18:
        clothing = "Sweater or light jacket over breathable cotton."
    else:
        clothing = "Light full-sleeve shirt or thin pullover."

    if aqi > 250:
        health = "Wear an N95 mask outdoors and avoid morning jogging or heavy exercise."
    elif aqi > 150:
        health = "Use a mask during outdoor commutes. Sensitive groups should stay indoors."
    else:
        health = "Air quality is manageable. Stay hydrated in dry winter air."

    return {
        "comfort_score": score,
        "risk_level": risk_level,
        "brief": {
            "commute": commute,
            "clothing": clothing,
            "health": health,
        },
    }
