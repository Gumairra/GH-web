const fs = require("fs");

const totalRecords = 2000;
const filePath = "dummy_sensor_data.json";
const records = JSON.parse(fs.readFileSync(filePath, "utf8"));
const dhtLayout = [
    { esp_name: "ESP_01", temperatureOffset: -1.2, humidityOffset: 3.6 },
    { esp_name: "ESP_02", temperatureOffset: -0.3, humidityOffset: 1.2 },
    { esp_name: "ESP_03", temperatureOffset: 0.5, humidityOffset: -1.4 },
    { esp_name: "ESP_04", temperatureOffset: 1.1, humidityOffset: -3.4 },
];

function createDhtReadings(record, index) {
    return dhtLayout.map(({ esp_name, temperatureOffset, humidityOffset }, sensorIndex) => {
        const temperatureVariation = Math.sin((index + sensorIndex * 11) / 17) * 0.25;
        const humidityVariation = Math.cos((index + sensorIndex * 7) / 19) * 1.2;

        return {
            esp_name,
            suhu_udara: Number(
                (record.suhu_udara + temperatureOffset + temperatureVariation).toFixed(1)
            ),
            humidity: Number(
                Math.max(
                    35,
                    Math.min(
                        95,
                        record.humidity + humidityOffset + humidityVariation
                    )
                ).toFixed(1)
            ),
        };
    });
}

for (let index = records.length; index < totalRecords; index += 1) {
    const generatedIndex = index - records.length;
    const dailyPhase = (generatedIndex % 96) / 96;
    const daylight = Math.sin(dailyPhase * Math.PI * 2 - Math.PI / 2);
    const waterLevel = 35 + ((generatedIndex * 7) % 45) - (generatedIndex % 24) * 0.35;
    const boundedWaterLevel = Math.max(8, Math.min(92, waterLevel));

    records.push({
        ph_air: Number((6.45 + daylight * 0.22 + ((generatedIndex % 9) - 4) * 0.025).toFixed(2)),
        suhu_udara: Number((28 + daylight * 3.2 + ((generatedIndex % 7) - 3) * 0.2).toFixed(1)),
        suhu_air: Number((24.7 + daylight * 1.1 + ((generatedIndex % 5) - 2) * 0.1).toFixed(1)),
        humidity: Number((72 - daylight * 8 + ((generatedIndex % 6) - 3) * 0.5).toFixed(1)),
        tds: Number((720 + daylight * 85 + ((generatedIndex * 17) % 80) - 40).toFixed(1)),
        ppm: Number((16 + daylight * 5 + ((generatedIndex * 11) % 70) / 10).toFixed(1)),
        water_level_percent: Number(boundedWaterLevel.toFixed(1)),
        water_level_height: Number((boundedWaterLevel * 0.36).toFixed(1)),
    });
}

records.forEach((record, index) => {
    if (!Array.isArray(record.dht_sensors)) {
        record.dht_sensors = createDhtReadings(record, index);
    }
});

const hourInMs = 60 * 60 * 1000;
const fallbackStartTime = Date.now() - (records.length - 1) * hourInMs;
let previousSampleTime = null;
records.forEach((record) => {
    const storedTime = Date.parse(record.sampled_at);
    if (Number.isFinite(storedTime)) {
        previousSampleTime = storedTime;
        return;
    }

    const sampledAt =
        previousSampleTime === null
            ? fallbackStartTime
            : previousSampleTime + hourInMs;
    record.sampled_at = new Date(sampledAt).toISOString();
    previousSampleTime = sampledAt;
});

const formattedRecords = records.map((record) => JSON.stringify(record)).join(",\n");
fs.writeFileSync(filePath, `[\n${formattedRecords}\n]\n`);
console.log(`Added records. Total: ${records.length} in ${filePath}`);