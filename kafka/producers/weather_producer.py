
# import json
# import time
# import requests
# from datetime import datetime, timezone
# from kafka import KafkaProducer

# # Hyderabad coordinates
# LATITUDE = 17.3850
# LONGITUDE = 78.4867

# # Open-Meteo API
# API_URL = "https://api.open-meteo.com/v1/forecast"

# params = {
#     "latitude": LATITUDE,
#     "longitude": LONGITUDE,
#     "current": "temperature_2m,relative_humidity_2m,wind_speed_10m"
# }

# # Connect to Kafka
# producer = KafkaProducer(
#     bootstrap_servers="localhost:9092",
#     value_serializer=lambda v: json.dumps(v).encode("utf-8")
# )

# print("Live Weather Producer Started...")

# try:
#     while True:

#         # Fetch live weather data
#         response = requests.get(
#             API_URL,
#             params=params,
#             timeout=30
#         )

#         response.raise_for_status()
#         data = response.json()

#         current = data["current"]

#         weather_record = {
#             "city": "Hyderabad",
#             "temperature": current["temperature_2m"],
#             "humidity": current["relative_humidity_2m"],
#             "wind_speed": current["wind_speed_10m"],
#             "weather_time": current["time"],
#             "ingestion_time": datetime.now(timezone.utc).isoformat()
#         }

#         # Send to Kafka
#         producer.send("weather_data", weather_record)
#         producer.flush()

#         print("Weather data sent:", weather_record)

#         # Fetch again after 15 minutes
#         time.sleep(900)

# except KeyboardInterrupt:
#     print("Weather producer stopped.")

# except requests.RequestException as error:
#     print("Weather API error:", error)

# finally:
#     producer.close()


import json
import os
from kafka import KafkaProducer
from dotenv import load_dotenv

load_dotenv()

producer = KafkaProducer(
    bootstrap_servers=os.getenv("KAFKA_BOOTSTRAP_SERVERS"),
    security_protocol=os.getenv("KAFKA_SECURITY_PROTOCOL"),
    sasl_mechanism=os.getenv("KAFKA_SASL_MECHANISM"),
    sasl_plain_username=os.getenv("KAFKA_SASL_USERNAME"),
    sasl_plain_password=os.getenv("KAFKA_SASL_PASSWORD"),
    ssl_cafile="certs/ca.pem",
    value_serializer=lambda v: json.dumps(v).encode("utf-8")
)

file_path = "data/raw/weather/weather_data.json"

with open(file_path, "r") as file:
    for line in file:
        weather_record = json.loads(line)
        producer.send("weather_data", weather_record)
        print("Weather data sent:", weather_record)

producer.flush()
producer.close()

print("Weather Producer completed!")
