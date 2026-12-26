import json
from kafka import KafkaConsumer

consumer = KafkaConsumer(
    "air_quality_data",
    bootstrap_servers="localhost:9092",
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    value_deserializer=lambda v: json.loads(v.decode("utf-8"))
)

print("Waiting for air quality messages...")

for message in consumer:
    air_quality_record = message.value
    print("Received air quality data:", air_quality_record)