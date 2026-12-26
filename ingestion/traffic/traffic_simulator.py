
import json
import os
import random
import time
from datetime import datetime, timezone

# Traffic monitoring locations
locations = [
    "Hitech City",
    "Madhapur",
    "Gachibowli",
    "Kukatpally",
    "Ameerpet"
]

os.makedirs("data/raw/traffic", exist_ok=True)

for i in range(10):

    location = random.choice(locations)

    vehicle_count = random.randint(50, 500)
    average_speed = random.randint(10, 80)

    if vehicle_count > 350:
        congestion = "High"
    elif vehicle_count > 200:
        congestion = "Medium"
    else:
        congestion = "Low"

    traffic_record = {
        "city": "Hyderabad",
        "location": location,
        "vehicle_count": vehicle_count,
        "average_speed": average_speed,
        "congestion_level": congestion,
        "event_timestamp": datetime.now(timezone.utc).isoformat()
    }

    with open("data/raw/traffic/traffic_data.json", "a") as file:
        file.write(json.dumps(traffic_record) + "\n")

    print(traffic_record)

    time.sleep(2)

print("Traffic data generated successfully!")
