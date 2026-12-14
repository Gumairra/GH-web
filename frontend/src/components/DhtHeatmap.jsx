import "./DhtHeatmap.css";

const DHT_NAMES = ["DHT 1", "DHT 2", "DHT 3", "DHT 4"];
const MIN_TEMPERATURE = 20;
const MAX_TEMPERATURE = 34;
const COLD_COLOR = [255, 190, 160];
const HOT_COLOR = [125, 0, 15];

function colorForTemperature(temperature) {
    if (!Number.isFinite(temperature)) return null;

    const ratio = Math.max(
        0,
        Math.min(
            1,
            (temperature - MIN_TEMPERATURE) /
                (MAX_TEMPERATURE - MIN_TEMPERATURE)
        )
    );
    const color = COLD_COLOR.map((start, index) =>
        Math.round(start + (HOT_COLOR[index] - start) * ratio)
    );
    return `rgb(${color.join(", ")})`;
}

function textColorForTemperature(temperature) {
    if (!Number.isFinite(temperature)) return undefined;
    return temperature >= 29 ? "#ffffff" : "#5c2019";
}

function DhtHeatmap({ readings = [], history = [], loading = false }) {
    const columns = history.length
        ? history
        : [{ label: "Kini", readings }];

    return (
        <section className="dht-heatmap card-surface" aria-labelledby="dht-heatmap-title">
            <div className="dht-heatmap-head">
                <div>
                    <h2 id="dht-heatmap-title" className="font-display dht-heatmap-title">
                        Heatmap suhu 4 DHT
                    </h2>
                    <p className="dht-heatmap-sub">
                        Riwayat suhu per 4 jam · 24 jam terakhir
                    </p>
                </div>
            </div>

            <div className="dht-heatmap-layout">
                <div className="dht-heatmap-scroll">
                    <table className="dht-heatmap-table">
                        <thead>
                            <tr>
                                <th scope="col" className="dht-heatmap-corner">
                                    DHT
                                </th>
                                {columns.map((column, index) => (
                                    <th
                                        key={`${column.label}-${index}`}
                                        scope="col"
                                        className="dht-heatmap-column"
                                        title={`Jam ${column.label}`}
                                    >
                                        <span>{column.label}</span>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {DHT_NAMES.map((dhtName) => (
                                <tr key={dhtName}>
                                    <th scope="row" className="dht-heatmap-row">
                                        {dhtName}
                                    </th>
                                    {columns.map((column, index) => {
                                        const reading = column.readings?.find(
                                            (item) => item?.dht_name === dhtName
                                        );
                                        const temperature = reading?.temperature;
                                        const color = colorForTemperature(temperature);
                                        const description = Number.isFinite(temperature)
                                            ? `${temperature.toFixed(1)}°C`
                                            : "Tidak ada data";

                                        return (
                                            <td
                                                key={`${dhtName}-${column.label}-${index}`}
                                                className="dht-heatmap-cell"
                                                style={
                                                    color
                                                        ? {
                                                              backgroundColor: color,
                                                              color: textColorForTemperature(temperature),
                                                          }
                                                        : undefined
                                                }
                                                title={`${dhtName} · ${column.label}: ${description}`}
                                                aria-label={`${dhtName}, ${column.label}: ${description}`}
                                            >
                                                {Number.isFinite(temperature)
                                                    ? temperature.toFixed(1)
                                                    : "—"}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <aside className="dht-heatmap-scale" aria-label="Skala suhu heatmap">
                    <span>{MAX_TEMPERATURE}°</span>
                    <span className="dht-heatmap-gradient" aria-hidden="true" />
                    <span>{MIN_TEMPERATURE}°</span>
                    <span className="dht-heatmap-scale-unit">°C</span>
                </aside>
            </div>
            {loading && <p className="dht-heatmap-loading">Memuat riwayat DHT…</p>}
        </section>
    );
}

export default DhtHeatmap;
