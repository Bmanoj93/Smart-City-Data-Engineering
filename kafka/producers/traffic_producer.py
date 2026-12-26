
import json
from kafka import KafkaProducer

# Connect Python to Kafka
producer = KafkaProducer(
    bootstrap_servers="localhost:9092",
    value_serializer=lambda v: json.dumps(v).encode("utf-8")
)

# Read traffic data
file_path = "data/raw/traffic/traffic_data.json"

with open(file_path, "r") as file:

    for line in file:
        traffic_record = json.loads(line)

        # Send traffic record to Kafka
        producer.send("traffic_data", traffic_record)

        print("Traffic data sent:", traffic_record)

producer.flush()
producer.close()

print("Traffic Producer completed!")
