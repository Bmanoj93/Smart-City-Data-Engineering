
# import json
# from kafka import KafkaProducer

# # Connect to Kafka
# producer = KafkaProducer(
#     bootstrap_servers="localhost:9092",
#     value_serializer=lambda v: json.dumps(v).encode("utf-8")
# )

# # Read air quality data
# file_path = "data/raw/air_quality/air_quality_data.json"

# with open(file_path, "r") as file:

#     for line in file:
#         air_quality_record = json.loads(line)

#         # Send record to Kafka
#         producer.send("air_quality_data", air_quality_record)

#         print("Air quality data sent:", air_quality_record)

# producer.flush()
# producer.close()

# print("Air Quality Producer completed!")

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

file_path = "data/raw/air_quality/air_quality_data.json"

with open(file_path, "r") as file:
    for line in file:
        air_quality_record = json.loads(line)
        producer.send("air_quality_data", air_quality_record)
        print("Air quality data sent:", air_quality_record)

producer.flush()
producer.close()

print("Air Quality Producer completed!")
