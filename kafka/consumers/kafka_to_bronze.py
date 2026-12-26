
import json
from kafka import KafkaConsumer
from pathlib import Path
from datetime import datetime, timezone

consumer = KafkaConsumer(
    "traffic_data",
    "weather_data",
    "air_quality_data",
    bootstrap_servers="localhost:9092",
    group_id="smartcity-bronze-consumer",
    auto_offset_reset="earliest",
    enable_auto_commit=True,
    value_deserializer=lambda v: json.loads(v.decode("utf-8"))
)

output_dir = Path("data/processed")
output_dir.mkdir(parents=True, exist_ok=True)

output_file = output_dir / "smartcity_events.jsonl"

print("Kafka to Bronze ingestion started...")

try:
    for message in consumer:

        record = {
            "source": message.topic,
            "raw_json": json.dumps(message.value),
            "kafka_partition": message.partition,
            "kafka_offset": message.offset,
            "ingestion_time": datetime.now(timezone.utc).isoformat()
        }

        with open(output_file, "a", encoding="utf-8") as file:
            file.write(json.dumps(record) + "\n")

        print("Saved:", message.topic, "| Offset:", message.offset)

except KeyboardInterrupt:
    print("Stopping Kafka ingestion...")

finally:
    consumer.close()
