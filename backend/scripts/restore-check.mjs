// Hỗ trợ restore-test.ps1: đo dung lượng database và so sánh bản phục hồi với dữ liệu thật.
//   node scripts/restore-check.mjs size <db>
//   node scripts/restore-check.mjs compare <db> <testDb>   (so số bản ghi, rồi xóa testDb)
import dotenv from "dotenv";
import mongoose from "mongoose";
import { ensureMongoDns } from "../src/libs/db.js";

dotenv.config({ path: new URL("../.env", import.meta.url), quiet: true });
const [mode, db, testDb] = process.argv.slice(2);
await ensureMongoDns();
const conn = await mongoose.createConnection(process.env.MONGODB_CONNECTIONSTRING).asPromise();

const countAll = async (name) => {
  const database = conn.client.db(name);
  const counts = {};
  for (const { name: coll } of await database.listCollections({}, { nameOnly: true }).toArray()) {
    counts[coll] = await database.collection(coll).countDocuments();
  }
  return counts;
};

let exitCode = 0;
try {
  if (mode === "size") {
    const s = await conn.client.db(db).stats();
    console.log(JSON.stringify({ dataSizeMB: +(s.dataSize / 1048576).toFixed(2), storageSizeMB: +(s.storageSize / 1048576).toFixed(2), collections: s.collections }));
  } else if (mode === "compare") {
    if (!testDb || !testDb.endsWith("_restoretest")) throw new Error("testDb phải kết thúc bằng _restoretest.");
    const [real, restored] = await Promise.all([countAll(db), countAll(testDb)]);
    const names = [...new Set([...Object.keys(real), ...Object.keys(restored)])].sort();
    console.log(`${"collection".padEnd(26)}${"thật".padStart(8)}${"phục hồi".padStart(10)}`);
    for (const n of names) {
      const a = real[n] ?? "-", b = restored[n] ?? "-";
      // Dữ liệu thật có thể tăng sau lúc sao lưu, nên chỉ coi là lỗi khi bản phục hồi thiếu collection.
      const flag = b === "-" ? "  <-- THIẾU" : a !== b ? "  (khác: dữ liệu thật đã thay đổi sau khi sao lưu?)" : "";
      if (b === "-") exitCode = 1;
      console.log(`${n.padEnd(26)}${String(a).padStart(8)}${String(b).padStart(10)}${flag}`);
    }
    await conn.client.db(testDb).dropDatabase();
    console.log(`Đã xóa database tạm '${testDb}'.`);
  } else {
    throw new Error("Cách dùng: size <db> | compare <db> <testDb>");
  }
} catch (error) {
  console.error("LỖI:", error.message);
  exitCode = 1;
} finally {
  await conn.close();
}
process.exit(exitCode);
