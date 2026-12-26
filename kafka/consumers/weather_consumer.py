
import json
from kafka import KafkaConsumer

consumer = KafkaConsumer(
    "weather_data",
    bootstrap_servers="localhost:9092",
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    value_deserializer=lambda v: json.loads(v.decode("utf-8"))
)

print("Waiting for weather messages...")

for message in consumer:
    weather_record = message.value
    print("Received weather data:", weather_record)
