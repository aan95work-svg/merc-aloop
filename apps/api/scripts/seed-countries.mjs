import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing.");
}

const endpoint =
  "https://restcountries.conventus.de/v3.1/all?fields=name,cca2,cca3";

const response = await fetch(endpoint);

if (!response.ok) {
  throw new Error(`Country data download failed: HTTP ${response.status}`);
}

const data = await response.json();

if (!Array.isArray(data) || data.length < 200) {
  throw new Error("Country data validation failed. Database was not changed.");
}

const countries = data
  .map((item) => ({
    iso2Code: item.cca2?.toUpperCase(),
    iso3Code: item.cca3?.toUpperCase(),
    name: item.name?.common?.trim(),
  }))
  .filter((item) =>
    item.iso2Code &&
    item.iso3Code &&
    item.name &&
    /^[A-Z]{2}$/.test(item.iso2Code) &&
    /^[A-Z]{3}$/.test(item.iso3Code)
  );

if (countries.length < 200 ||
    !countries.some((country) => country.iso2Code === "PK" &&
                                  country.iso3Code === "PAK")) {
  throw new Error("Country validation failed. Database was not changed.");
}

const sql = postgres(databaseUrl, {
  max: 1,
  connect_timeout: 15,
});

try {
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO countries (iso2_code, iso3_code, name)
      VALUES ${tx(countries.map((country) => [
        country.iso2Code,
        country.iso3Code,
        country.name,
      ]))}
      ON CONFLICT DO NOTHING
    `;
  });

  const result = await sql`
    SELECT COUNT(*)::int AS total FROM countries
  `;

  const pakistan = await sql`
    SELECT id, name, iso2_code, iso3_code
    FROM countries
    WHERE iso2_code = 'PK'
  `;

  console.log("Country records received:", countries.length);
  console.log("Total countries in database:", result[0].total);
  console.log("Pakistan record:", pakistan[0]);
  console.log("Country seed completed successfully.");
} finally {
  await sql.end();
}