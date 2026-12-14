import json
import paho.mqtt.client as mqtt
import psycopg2

# Gunakan kredensial MQTT yang sama persis dengan simulator kamu
BROKER = "81babf7142be4b9b9fde1732e046886c.s1.eu.hivemq.cloud"
PORT = 8883
USERNAME = "ghWebsite"
PASSWORD = "gh123456"
TOPIC = "greenhouse/sensors"

# Konfigurasi Database PostgreSQL kamu
DB_CONFIG = {
    "dbname": "db_greeners",    # Ganti dengan nama database kamu
    "user": "postgres",                # Ganti dengan username database kamu
    "password": "admin123",# Ganti dengan password database kamu
    "host": "localhost",
    "port": "5432"
}

def on_connect(client, userdata, flags, reason_code, properties=None):
    print(f"MQTT terhubung, reason_code={reason_code}")
    result, _ = client.subscribe(TOPIC)
    print(f"Subscribe ke {TOPIC}: result={result}")

def on_message(client, userdata, msg):
    try:
        # Tangkap data JSON dari MQTT
        payload_str = msg.payload.decode("utf-8")
        data = json.loads(payload_str)
        print(f"Data ditangkap dari MQTT: {data}")

        # Masukkan ke Database PostgreSQL
        connection = psycopg2.connect(**DB_CONFIG)
        cursor = connection.cursor()

        query = """
            INSERT INTO sensor_greenhouse (water_level, ph, turbidity, temperature, humidity, tds) 
            VALUES (%s, %s, %s, %s, %s, %s)
        """
        values = (
            data.get("water_level"),
            data.get("ph"),
            data.get("turbidity"),
            data.get("temperature"),
            data.get("humidity"),
            data.get("tds")
        )

        cursor.execute(query, values)
        connection.commit()
        print("-> BERHASIL DISIMPAN KE DATABASE POSTGRESQL!")

    except Exception as error:
        print("Gagal menyimpan ke database:", error)
        
    finally:
        if 'connection' in locals() and connection:
            cursor.close()
            connection.close()

# Konfigurasi Client MQTT sebagai Penerima (Subscriber)
client = mqtt.Client(client_id="greenrss-db-subscriber")
client.username_pw_set(USERNAME, PASSWORD)
client.tls_set()

client.on_connect = on_connect
client.on_message = on_message

print("Menghubungkan ke MQTT Broker untuk mulai menarik data ke database...")
client.connect(BROKER, PORT)

# Program akan terus berjalan mendengarkan data masuk
client.loop_forever()