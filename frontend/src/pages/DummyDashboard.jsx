import { useCallback, useEffect, useRef, useState } from "react";
import SensorSection from "../components/SensorSection";
import WaterLevel from "../components/WaterLevel";
import EspSelector from "../components/EspSelector";
import { relativeFrom, isOlderThan, isWithin } from "../utils/time";
import WeatherWidget from "../components/WeatherWidget";
import DUMMY_SENSOR_DATA_URL from "../../../dummy_sensor_data.json?url";
import "./DummyDashboard.css";

const POLL_MS = 3 * 60 * 1000;          // data sensor diambil tiap 3 menit
const ONLINE_WINDOW_MS = 10 * 60 * 1000; // ESP dianggap online bila < 10 menit
const STALE_MS = 15 * 60 * 1000;         // data dianggap basi bila > 15 menit
const DHT_ESP_NAMES = ["ESP_01", "ESP_02", "ESP_03", "ESP_04"];
const DHT_NAMES = ["DHT 1", "DHT 2", "DHT 3", "DHT 4"];
const HEATMAP_SAMPLES = 7;
const HEATMAP_STEP_HOURS = 4;

function numericValue(value) {
    return value === null || value === undefined || !Number.isFinite(Number(value))
        ? null
        : Number(value);
}

function averageOf(values) {
    const availableValues = values.filter(Number.isFinite);
    return availableValues.length
        ? availableValues.reduce((sum, value) => sum + value, 0) / availableValues.length
        : null;
}

function sensorStatus(value, min, max, unit) {
    if (value === null) return "Tidak ada data";
    if (value < min) return `Rendah · ${min}-${max}${unit}`;
    if (value > max) return `Tinggi · ${min}-${max}${unit}`;
    return `Normal · ${min}-${max}${unit}`;
}

function createSensor(title, key, sensor, unit, min, max, scaleMax, record, espName) {
    const value = numericValue(record[key]);
    return {
        title,
        sensors: sensor,
        value,
        unit,
        status: sensorStatus(value, min, max, unit),
        progress:
            value === null
                ? 0
                : Math.max(6, Math.min(100, Math.round((value / scaleMax) * 100))),
        esp_name: espName,
    };
}

function DummyDashboard() {
    const [sampledReading, setSampledReading] = useState(null);
    const [error, setError] = useState(null);
    const [errorDismissed, setErrorDismissed] = useState(false);
    const [selectedEsp, setSelectedEsp] = useState("");
    const [dhtHistory, setDhtHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const sampleIndexRef = useRef(null);

    // Picu render ulang tiap 30 detik agar label waktu relatif tetap akurat
    const [, setTick] = useState(0);
    useEffect(() => {
        const id = window.setInterval(() => setTick((t) => t + 1), 30000);
        return () => window.clearInterval(id);
    }, []);

    const load = useCallback(
        async (manual = false) => {
            if (manual) setRefreshing(true);
            try {
                const response = await fetch(DUMMY_SENSOR_DATA_URL);
                if (!response.ok) {
                    throw new Error(`Gagal membaca file data dummy (${response.status})`);
                }
                const dummySensorData = await response.json();
                if (!Array.isArray(dummySensorData) || dummySensorData.length === 0) {
                    throw new Error("File dummy_sensor_data.json kosong atau formatnya tidak valid");
                }

                const latestIndex =
                    sampleIndexRef.current ?? dummySensorData.length - 1;
                const startIndex =
                    (latestIndex -
                        (HEATMAP_SAMPLES - 1) * HEATMAP_STEP_HOURS +
                        dummySensorData.length) %
                    dummySensorData.length;
                const updatedAt = new Date().toISOString();
                const columns = Array.from({ length: HEATMAP_SAMPLES }, (_, offset) => {
                    const sampleIndex =
                        (startIndex + offset * HEATMAP_STEP_HOURS) %
                        dummySensorData.length;
                    const record = dummySensorData[sampleIndex];
                    const sampleTime = new Date(record.sampled_at);

                    return {
                        label: Number.isNaN(sampleTime.getTime())
                            ? `${String(offset).padStart(2, "0")}:00`
                            : sampleTime.toLocaleTimeString("id-ID", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                              }),
                        readings: DHT_ESP_NAMES.map((esp_name, index) => {
                            const reading = record.dht_sensors?.find(
                                (item) => item.esp_name === esp_name
                            );
                            return reading
                                ? {
                                      dht_name: DHT_NAMES[index],
                                      temperature: numericValue(reading.suhu_udara),
                                      humidity: numericValue(reading.humidity),
                                  }
                                : null;
                        }),
                    };
                });
                setSampledReading({
                    record: dummySensorData[latestIndex],
                    updatedAt,
                });
                setDhtHistory(columns);
                sampleIndexRef.current =
                    (latestIndex + 1) % dummySensorData.length;

                setError(null);
                setErrorDismissed(false);
                setLastUpdated(new Date());
            } catch (err) {
                setError(err instanceof Error ? err.message : "Gagal memuat data dummy");
            } finally {
                setLoading(false);
                if (manual) setRefreshing(false);
            }
        },
        []
    );

    // Putar empat baris file lokal sebagai data ESP tanpa menghubungi backend.
    useEffect(() => {
        const run = async () => {
            await load();
        };
        void run();
        const intervalId = window.setInterval(() => {
            void run();
        }, POLL_MS);
        return () => {
            window.clearInterval(intervalId);
        };
    }, [load]);

    const esps = DHT_ESP_NAMES.map((esp_name) => ({
        esp_name,
        last_seen: sampledReading?.updatedAt,
    }));
    const dhtReadings = DHT_ESP_NAMES.map((esp_name, index) => {
        const nodeReading = sampledReading?.record.dht_sensors?.find(
            (reading) => reading.esp_name === esp_name
        );
        return {
            dht_name: DHT_NAMES[index],
            esp_name,
            temperature: numericValue(nodeReading?.suhu_udara),
            humidity: numericValue(nodeReading?.humidity),
            updatedAt: sampledReading?.updatedAt || null,
            isOnline: isWithin(sampledReading?.updatedAt, ONLINE_WINDOW_MS),
        };
    });
    const avgSuhu = averageOf(dhtReadings.map((reading) => reading.temperature));
    const avgHumidity = averageOf(dhtReadings.map((reading) => reading.humidity));
    const selectedReading = sampledReading
        ? { ...sampledReading, esp_name: selectedEsp || DHT_ESP_NAMES[0] }
        : null;
    const data = selectedReading
        ? {
              sensors: [
                  createSensor(
                      "Suhu Udara",
                      "suhu_udara",
                      "DHT22",
                      "°C",
                      20,
                      32,
                      50,
                      selectedReading.record,
                      selectedReading.esp_name
                  ),
                  createSensor(
                      "Kelembapan",
                      "humidity",
                      "DHT22",
                      "%RH",
                      60,
                      80,
                      100,
                      selectedReading.record,
                      selectedReading.esp_name
                  ),
                  createSensor(
                      "pH Air",
                      "ph_air",
                      "ph",
                      "pH",
                      6,
                      7,
                      14,
                      selectedReading.record,
                      selectedReading.esp_name
                  ),
                  createSensor(
                      "PPM Air",
                      "ppm",
                      "turbidity",
                      "ppm",
                      600,
                      1200,
                      2000,
                      selectedReading.record,
                      selectedReading.esp_name
                  ),
                  createSensor(
                      "TDS Air",
                      "tds",
                      "tds",
                      "ppm",
                      650,
                      1200,
                      2000,
                      selectedReading.record,
                      selectedReading.esp_name
                  ),
              ],
              waterLevel: {
                  percent: numericValue(selectedReading.record.water_level_percent),
                  height: numericValue(selectedReading.record.water_level_height),
                  status:
                      Number(selectedReading.record.water_level_percent) >= 40
                          ? "Cukup"
                          : "Rendah",
              },
              esp_name: selectedReading.esp_name,
              updatedAt: selectedReading.updatedAt,
          }
        : null;

    const sensors = data?.sensors || [];
    const currentDhtReadings = dhtReadings;
    const sensorCards = sensors.map((sensor) => {
        const average =
            sensor.title === "Suhu Udara"
                ? avgSuhu
                : sensor.title === "Kelembapan"
                    ? avgHumidity
                    : null;
        if (average === null || average === undefined) {
            return sensor.title === "Suhu Udara" || sensor.title === "Kelembapan"
                ? {
                      ...sensor,
                      value: null,
                      status: "Tidak ada data",
                      progress: 0,
                      sensors: "DHT22 · 4 DHT",
                      esp_name: null,
                  }
                : { ...sensor, isOnline: isWithin(data?.updatedAt, ONLINE_WINDOW_MS) };
        }

        const min = sensor.title === "Suhu Udara" ? 20 : 60;
        const max = sensor.title === "Suhu Udara" ? 32 : 80;
        const unit = sensor.title === "Suhu Udara" ? "°C" : "%RH";
        const scaleMax = sensor.title === "Suhu Udara" ? 50 : 100;
        return {
            ...sensor,
            value: average,
            status:
                average < min
                    ? `Rendah · ${min}-${max}${unit}`
                    : average > max
                        ? `Tinggi · ${min}-${max}${unit}`
                        : `Normal · ${min}-${max}${unit}`,
            progress: Math.max(6, Math.min(100, Math.round((average / scaleMax) * 100))),
            sensors: "DHT22 · 4 DHT",
            esp_name: null,
        };
    });
    const hasData = Boolean(data && sensors.length);
    const abnormal = sensors.filter(
        (s) => s.value !== null && s.value !== undefined && !String(s.status).startsWith("Normal")
    ).length;

    const onlineCount = esps.filter((e) => isWithin(e.last_seen, ONLINE_WINDOW_MS)).length;
    const isStale = isOlderThan(data?.updatedAt, STALE_MS);

    const statusChip = !hasData
        ? { label: "Menunggu data", tone: "chip--neutral" }
        : abnormal > 0
        ? { label: "Perlu perhatian", tone: "chip--warning" }
        : { label: "Normal", tone: "chip--success" };

    const showError = error && !errorDismissed;

    return (
        <div className="dashboard-page mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
            {/* Kepala halaman */}
            <header className="dashboard-head">
                <div>
                    <h1 className="font-display dashboard-title">Kondisi Greenhouse</h1>
                    <p className="dashboard-sub">
                        Pemantauan suhu, kelembapan, pH, dan nutrisi air secara langsung.
                    </p>
                </div>

                <div className="dashboard-actions">
                    <button
                        type="button"
                        className="dashboard-refresh"
                        onClick={() => load(true)}
                        disabled={refreshing}
                    >
                        <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            className={refreshing ? "dashboard-refresh-icon is-spinning" : "dashboard-refresh-icon"}
                            aria-hidden="true"
                        >
                            <path d="M21 12a9 9 0 1 1-3.5-7.1" />
                            <path d="M21 3v6h-6" />
                        </svg>
                        {refreshing ? "Memuat…" : "Perbarui"}
                    </button>
                    <p className="dashboard-updated">
                        Diperbarui <span className="num-tick">{relativeFrom(lastUpdated)}</span>
                    </p>
                </div>
            </header>

            {/* Notifikasi error yang bisa ditutup */}
            {showError && (
                <div className="dashboard-alert" role="alert">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 8v4" />
                        <path d="M12 16h.01" />
                    </svg>
                    <p>Gagal memuat data dummy: {error}</p>
                    <button type="button" onClick={() => setErrorDismissed(true)} aria-label="Tutup notifikasi">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M18 6L6 18" />
                            <path d="M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            )}

            {/* Strip KPI */}
            <section className="dashboard-kpi-grid" aria-label="Ringkasan kondisi greenhouse">
                <article className="kpi-card">
                    <div className="kpi-top">
                        <p className="kpi-label">Status Greenhouse</p>
                        <span className="kpi-icon">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M12 22c0-8-5-13-9-13 0 7 4 13 9 13z" />
                                <path d="M12 22c0-9 5-15 9-15 0 8-4 15-9 15z" />
                                <path d="M12 22V10" />
                            </svg>
                        </span>
                    </div>
                    <p className="kpi-value">
                        <span className={`chip ${statusChip.tone}`}>{statusChip.label}</span>
                    </p>
                    <p className="kpi-foot">
                        {hasData
                            ? abnormal > 0
                                ? `${abnormal} dari ${sensors.length} sensor di luar ambang ideal`
                                : `${sensors.length} sensor dalam ambang ideal`
                            : "Belum ada pembacaan sensor"}
                    </p>
                </article>

                <article className="kpi-card">
                    <div className="kpi-top">
                        <p className="kpi-label">Rata-rata 4 DHT</p>
                        <span className="kpi-icon">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M10 13V5a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0z" />
                                <path d="M12 9v5" />
                            </svg>
                        </span>
                    </div>
                    <p className="kpi-value num-tick">
                        {avgSuhu !== null && avgSuhu !== undefined ? Number(avgSuhu).toFixed(1) : "—"}
                        <span className="kpi-unit">{avgSuhu !== null && avgSuhu !== undefined ? "°C" : ""}</span>
                    </p>
                    <p className="kpi-foot">
                        {currentDhtReadings.filter((reading) => reading.isOnline).length} dari 4 sensor aktif
                    </p>
                </article>

                <article className="kpi-card">
                    <div className="kpi-top">
                        <p className="kpi-label">ESP Online</p>
                        <span className="kpi-icon">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="3" y="4" width="18" height="12" rx="2" />
                                <path d="M8 20h8" />
                                <path d="M12 16v4" />
                            </svg>
                        </span>
                    </div>
                    <p className="kpi-value num-tick">
                        {onlineCount}
                        <span className="kpi-unit">/ {esps.length || 0}</span>
                    </p>
                    <p className="kpi-foot">Aktif dalam 10 menit terakhir</p>
                </article>

                <article className="kpi-card">
                    <div className="kpi-top">
                        <p className="kpi-label">Pembacaan Terakhir</p>
                        <span className="kpi-icon">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="12" cy="12" r="9" />
                                <path d="M12 7v5l3 2" />
                            </svg>
                        </span>
                    </div>
                    <p className="kpi-value kpi-value--sm num-tick">
                        {data?.updatedAt ? relativeFrom(data.updatedAt) : "—"}
                    </p>
                    <p className="kpi-foot">
                        {data?.esp_name ? `Sumber ${data.esp_name}` : "Belum ada sumber data"}
                    </p>
                </article>
            </section>

            {/* Toolbar pemilih node */}
            <div className="dashboard-toolbar">
                <div className="flex items-center gap-2">
                    <span className="dashboard-toolbar-label">Pilih ESP / Node</span>
                    <EspSelector value={selectedEsp} onChange={setSelectedEsp} esps={esps} />
                </div>

                <div className="flex items-center gap-2">
                    {isStale && (
                        <span className="chip chip--warning">
                            Data {relativeFrom(data.updatedAt)}
                        </span>
                    )}
                    {data?.esp_name && <span className="chip chip--neutral">{data.esp_name}</span>}
                </div>
            </div>

            {/* Weather Widget */}
            {data && (
                <WeatherWidget insideTemp={avgSuhu ?? null} />
            )}

            <SensorSection
                sensors={sensorCards}
                dhtReadings={currentDhtReadings}
                dhtHistory={dhtHistory}
                loading={loading}
                updatedAt={data?.updatedAt}
            />

            <WaterLevel
                percent={data?.waterLevel?.percent ?? 0}
                height={data?.waterLevel?.height ?? 0}
                status={data?.waterLevel?.status ?? "Tidak ada data"}
            />
        </div>
    );
}

export default DummyDashboard;