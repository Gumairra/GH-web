require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT) || 5432,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : false,
});

const filePath = path.resolve(__dirname, "../../dummy_sensor_data.json");

async function importJson() {
    const records = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        for (const record of records) {
            await client.query(
                `INSERT INTO monitoring_sensor
                    (ph_air, suhu_udara, suhu_air, humidity, tds, ppm, water_level_percent, water_level_height)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                [
                    record.ph_air ?? null,
                    record.suhu_udara ?? null,
                    record.suhu_air ?? null,
                    record.humidity ?? null,
                    record.tds ?? null,
                    record.ppm ?? null,
                    record.water_level_percent ?? null,
                    record.water_level_height ?? null,
                ]
            );
        }

        await client.query("COMMIT");
        console.log(`Berhasil mengimport ${records.length} record dari ${filePath}`);
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}

importJson().catch((error) => {
    console.error("Import JSON gagal:", error.message);
    process.exitCode = 1;
});