require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : false,
});

let lastId = 0;

async function watch() {
    try {
        const { rows } = await pool.query(
            `SELECT id, ph_air, suhu_udara, suhu_air, humidity, tds, ppm,
                    water_level_percent, created_at
             FROM monitoring_sensor
             WHERE id > $1
             ORDER BY id ASC`,
            [lastId]
        );

        for (const row of rows) {
            console.log(`[DB] id=${row.id} | ph=${row.ph_air ?? "-"} | suhu=${row.suhu_udara ?? "-"}°C | ` +
                `humidity=${row.humidity ?? "-"}% | tds=${row.tds ?? "-"} ppm | ` +
                `turbidity=${row.ppm ?? "-"} NTU | waktu=${row.created_at}`);
            lastId = row.id;
        }
    } catch (error) {
        console.error("[DB] Gagal membaca data:", error.message);
    }
}

async function start() {
    const result = await pool.query("SELECT COALESCE(MAX(id), 0)::int AS last_id FROM monitoring_sensor");
    lastId = result.rows[0].last_id;
    console.log(`[DB] Memantau database ${process.env.PGDATABASE} mulai dari id=${lastId}`);
    await watch();
    setInterval(watch, 3000);
}

start().catch((error) => {
    console.error("Watch database gagal:", error.message);
    process.exitCode = 1;
});

process.on("SIGINT", async () => {
    await pool.end();
    process.exit(0);
});