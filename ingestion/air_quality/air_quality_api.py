

import requests
import os
import json
import time
from datetime import datetime, timezone
from dotenv import load_dotenv
from kafka import KafkaProducer

load_dotenv()

API_KEY = os.getenv("OPENAQ_API_KEY")

LOCATION_ID = 8557

URL = f"https://api.openaq.org/v3/locations/{LOCATION_ID}/latest"

headers = {
    "X-API-Key": API_KEY
}

params = {
    "limit": 100
}

producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    value_serializer=lambda v: json.dumps(v).encode("utf-8")
)

print("Live Air Quality Producer Started...")

try:
    while True:

        response = requests.get(
            URL,
            headers=headers,
            params=params,
            timeout=30
        )

        response.raise_for_status()

        data = response.json()

        records = data.get("results", [])

        if not records:
            print("No new air quality measurements found.")

        for item in records:

            air_quality_record = {
                "location_id": item.get("locationsId"),
                "sensor_id": item.get("sensorsId"),
                "value": item.get("value"),
                "measurement_time": item.get("datetime", {}).get("utc"),
                "ingestion_time": datetime.now(timezone.utc).isoformat()
            }

            producer.send("air_quality_data", air_quality_record)

            print("Air quality data sent:", air_quality_record)

        producer.flush()

        print("Waiting 15 minutes for next API fetch...")
        time.sleep(900)

except KeyboardInterrupt:
    print("Air Quality Producer stopped.")

except requests.RequestException as error:
    print("OpenAQ API error:", error)

finally:
    producer.close()
