
import json
from kafka import KafkaConsumer

# Connect Python to Kafka
consumer = KafkaConsumer(
    "traffic_data",
    bootstrap_servers="localhost:9092",
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    value_deserializer=lambda v: json.loads(v.decode("utf-8"))
)

print("Waiting for traffic messages...")

# Receive traffic records
for message in consumer:
    traffic_record = message.value

    print("Received traffic data:", traffic_record)
