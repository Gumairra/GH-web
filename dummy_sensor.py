import time
import json
from pathlib import Path
import paho.mqtt.client as mqtt

# Konfigurasi sesuai data HiveMQ Cloud kamu
BROKER = "81babf7142be4b9b9fde1732e046886c.s1.eu.hivemq.cloud"
PORT = 8883
USERNAME = "ghWebsite"
PASSWORD = "gh123456"
TOPIC = "greenhouse/sensors"
DATA_FILE = Path(__file__).with_name("dummy_sensor_data.json")

with DATA_FILE.open(encoding="utf-8") as file:
    DATA_DUMMY = json.load(file)

if not DATA_DUMMY:
    raise ValueError(f"File data dummy kosong: {DATA_FILE}")

client = mqtt.Client(client_id="greenrss-backend-simulator")
client.username_pw_set(USERNAME, PASSWORD)
client.tls_set() # Wajib untuk port 8883 (koneksi aman)

print("Menghubungkan ke MQTT Broker...")
client.connect(BROKER, PORT)
client.loop_start()

print("Simulator data dummy berjalan. Mengirim data ke MQTT...")

try:
    index = 0
    while True:
        record = DATA_DUMMY[index % len(DATA_DUMMY)]
        index += 1
        data_dummy = {
            "phAir": record.get("ph_air"),
            "turbidity": record.get("ppm"),
            "suhuUdara": record.get("suhu_udara"),
            "kelembapan": record.get("humidity"),
            "tds": record.get("tds"),
            "suhuAir": record.get("suhu_air"),
            "waterLevelPercent": record.get("water_level_percent"),
            "waterLevelHeight": record.get("water_level_height"),
        }

        payload = json.dumps(data_dummy)
        client.publish(TOPIC, payload)
        print(f"Data {index} terkirim ke {TOPIC}: {payload}")
        time.sleep(3)
        
except KeyboardInterrupt:
    print("Simulator dihentikan.")
    client.loop_stop()
    client.disconnect()