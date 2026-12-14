import "./SensorCard.css";

function formatTimestamp(value) {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

// Tentukan nada warna kartu dari label status yang dikirim backend
function toneFor(status) {
    if (!status) return "neutral";
    if (status.startsWith("Normal")) return "success";
    if (status.startsWith("Rendah") || status.startsWith("Tinggi")) return "warning";
    if (status.startsWith("Tidak")) return "neutral";
    return "info";
}

function SensorCard({
    title,
    value,
    unit,
    status,
    icon,
    sensors,
    esp_name,
    isOnline = false,
    dhtReadings,
    progress = 0,
    updatedAt = null,
    showTimestamp = false,
}) {
    const tone = toneFor(status);
    const timestamp = formatTimestamp(updatedAt);
    // Jaga nilai progress tetap angka valid agar lebar bar dan aria-valuenow tidak NaN
    const safeProgress = Math.max(0, Math.min(Number(progress) || 0, 100));
    const width = `${Math.max(6, safeProgress)}%`;

    return (
        <article className="sensor-card">
            <div className="sensor-card-head">
                <div className="min-w-0">
                    <p className="sensor-card-title">{title}</p>
                    <p className="sensor-card-sensors">
                        {sensors}
                        {esp_name ? ` · ${esp_name}` : ""}
                    </p>
                </div>

                <div className={`sensor-card-icon sensor-card-icon--${tone}`}>
                    {icon}
                </div>
            </div>

            <div className="sensor-card-connection" aria-label={isOnline ? "Sensor aktif" : "Sensor mati"}>
                <span className={`sensor-live-dot${isOnline ? " is-online" : ""}`} aria-hidden="true" />
                <span>{isOnline ? "Aktif" : "Mati"}</span>
            </div>

            <div className="sensor-card-value-row">
                <span className="sensor-card-value">{value}</span>
                <span className="sensor-card-unit">{unit}</span>
            </div>

            <div className="sensor-card-foot">
                {showTimestamp && (
                    <p className="sensor-card-updated">
                        {timestamp? `Data terakhir ${timestamp}`: "Belum ada pembacaan"}
                    </p>
                )}
                <div className="sensor-card-bar" role="progressbar" aria-label={`${title} ${value} ${unit}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(safeProgress)}>
                    <span
                        className={`sensor-card-bar-fill sensor-card-bar-fill--${tone}`}
                        style={{ width }}
                    />
                </div>
                <span className={`chip chip--${tone} sensor-card-status`}>{status}</span>
            </div>

            {dhtReadings?.length > 0 && (
                <details className="sensor-card-details">
                    <summary>Lihat data 4 DHT</summary>
                    <ul>
                        {dhtReadings.map((reading) => (
                            <li key={reading.dht_name || reading.esp_name}>
                                <span>{reading.dht_name || reading.esp_name}</span>
                                <span>
                                    {title === "Suhu Udara"
                                        ? Number.isFinite(reading.temperature)
                                            ? `${reading.temperature.toFixed(1)} °C`
                                            : "—"
                                        : Number.isFinite(reading.humidity)
                                            ? `${reading.humidity.toFixed(1)} %RH`
                                            : "—"}
                                </span>
                                <span className={`sensor-card-detail-state${reading.isOnline ? " is-online" : ""}`}>
                                    {reading.isOnline ? "Aktif" : "Mati"}
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </article>
    );
}

export default SensorCard;
