import { useCallback, useEffect, useState } from "react";
import SensorSection from "../components/SensorSection";
import WaterLevel from "../components/WaterLevel";
import EspSelector from "../components/EspSelector";
import {
    getLatestSensor,
    getEsps,
    getDhtHeatmapHistory,
} from "../services/api";
import { relativeFrom, isOlderThan, isWithin } from "../utils/time";
import WeatherWidget from "../components/WeatherWidget";
import "./Dashboard.css";

const POLL_MS = 3 * 60 * 1000;          // data sensor diambil tiap 3 menit
const ONLINE_WINDOW_MS = 10 * 60 * 1000; // ESP dianggap online bila < 10 menit
const STALE_MS = 15 * 60 * 1000;         // data dianggap hagus bila > 15 menit
const DHT_NAMES = ["DHT 1", "DHT 2", "DHT 3", "DHT 4"];

function Dashboard() {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [errorDismissed, setErrorDismissed] = useState(false);
    const [esps, setEsps] = useState([]);
    const [selectedEsp, setSelectedEsp] = useState("");
    const [avgSuhu, setAvgSuhu] = useState(null);
    const [avgHumidity, setAvgHumidity] = useState(null);
    const [dhtHistory, setDhtHistory] = useState([]);
    const [dhtReadings, setDhtReadings] = useState(
        DHT_NAMES.map((dht_name) => ({
            dht_name,
            temperature: null,
            humidity: null,
            updatedAt: null,
        }))
    );
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);

    // Picu render ulang tiap 30 detik agar label waktu relatif tetap akurat
    const [, setTick] = useState(0);
    useEffect(() => {
        const id = window.setInterval(() => setTick((t) => t + 1), 30000);
        return () => window.clearInterval(id);
    }, []);

    // Ambil daftar ESP terdaftar dari database
    useEffect(() => {
        let isMounted = true;
        getEsps()
            .then((res) => {
                if (isMounted) setEsps(res.data || []);
            })
            .catch(() => {
                // Kalau gagal ambil daftar ESP, dropdown pakai daftar statis
            });
        return () => {
            isMounted = false;
        };
    }, []);

    const load = useCallback(
        async (manual = false) => {
            if (manual) setRefreshing(true);
            try {
                const [latest, heatmap] = await Promise.all([
                    getLatestSensor(selectedEsp || undefined),
                    getDhtHeatmapHistory(selectedEsp || undefined),
                ]);
                const latestData = latest?.data || null;
                setData(latestData);
                setDhtHistory(heatmap?.data?.columns || []);

                const readings = DHT_NAMES.map((dht_name) => {
                    const reading = latestData?.dhtSensors?.find(
                        (item) => item.dht_name === dht_name
                    );
                    const updatedAt = reading?.updatedAt || latestData?.updatedAt || null;

                    return {
                        dht_name,
                        temperature: reading?.temperature ?? null,
                        humidity: reading?.humidity ?? null,
                        updatedAt,
                        isOnline: isWithin(updatedAt, ONLINE_WINDOW_MS),
                    };
                });
                setDhtReadings(readings);

                const onlineTemperatures = readings
                    .filter((reading) => reading.isOnline && Number.isFinite(reading.temperature))
                    .map((reading) => reading.temperature);
                const onlineHumidity = readings
                    .filter((reading) => reading.isOnline && Number.isFinite(reading.humidity))
                    .map((reading) => reading.humidity);
                setAvgSuhu(
                    onlineTemperatures.length
                        ? onlineTemperatures.reduce((sum, value) => sum + value, 0) /
                              onlineTemperatures.length
                        : null
                );
                setAvgHumidity(
                    onlineHumidity.length
                        ? onlineHumidity.reduce((sum, value) => sum + value, 0) /
                              onlineHumidity.length
                        : null
                );

                setError(null);
                setErrorDismissed(false);
                setLastUpdated(new Date());
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
                if (manual) setRefreshing(false);
            }
        },
        [selectedEsp]
    );

    // Ambil data sensor terbaru + rata-rata suhu sesuai ESP terpilih
    useEffect(() => {
        let isMounted = true;

        const run = async () => {
            if (isMounted) await load();
        };

        run();
        const intervalId = setInterval(run, POLL_MS);
        return () => {
            isMounted = false;
            clearInterval(intervalId);
        };
    }, [load]);

    const sensors = data?.sensors || [];
    const currentDhtReadings = dhtReadings.map((reading) => ({
        ...reading,
        isOnline: isWithin(reading.updatedAt, ONLINE_WINDOW_MS),
    }));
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
                    <p>Gagal memuat data dari server: {error}</p>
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

export default Dashboard;