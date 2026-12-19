// Forces a reload of data/ephemeris-snapshot.json + NASA profiles into Redis through the running app.
// Usage: npm run seed   (the dev server must be running; the app also seeds itself on first request)
const base = process.env.ORBITA_URL ?? "http://localhost:3000";
const res = await fetch(`${base}/api/redis/seed`, { method: "POST" }).catch(() => null);
if (!res) {
  console.error(`Application injoignable sur ${base} : lancez d'abord \`npm run dev\`.`);
  process.exit(1);
}
const body = await res.json();
console.log(res.status, body.data ?? body.message);
console.log(body.commands?.join("\n") ?? "");
process.exit(res.ok ? 0 : 1);
