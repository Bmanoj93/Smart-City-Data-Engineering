import os
import requests
import json

from datetime import datetime, timezone

url = "https://api.open-meteo.com/v1/forecast"

params = {
    "latitude": 17.3850,
    "longitude": 78.4867,
    "current": "temperature_2m,relative_humidity_2m,wind_speed_10m"
}

response = requests.get(url, params=params, timeout=30)

if response.status_code == 200:

    data = response.json()
    current = data["current"]

    weather_record = {
        "city": "Hyderabad",
        "latitude": 17.3850,
        "longitude": 78.4867,
        "temperature": current["temperature_2m"],
        "humidity": current["relative_humidity_2m"],
        "wind_speed": current["wind_speed_10m"],
        "weather_timestamp": current["time"],
        "ingestion_timestamp": datetime.now(timezone.utc).isoformat()
    }

    print(json.dumps(weather_record, indent=4))
    os.makedirs("data/raw/weather", exist_ok=True)

    with open("data/raw/weather/weather_data.json", "a") as file:
        file.write(json.dumps(weather_record) + "\n")

    print("Weather data saved successfully!")

else:
    print("API request failed:", response.status_code)
