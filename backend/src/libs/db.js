import dns from "node:dns";
import mongoose from "mongoose";

// Chuỗi mongodb+srv:// cần tra bản ghi SRV. Một số máy (VPN, phần mềm chặn quảng cáo, DNS 127.0.0.1)
// trả lời được web nhưng từ chối truy vấn SRV của Node -> lỗi "querySrv ECONNREFUSED".
// Khi đó chuyển sang DNS công cộng của Cloudflare và Google.
export const ensureMongoDns = async (uri = process.env.MONGODB_CONNECTIONSTRING) => {
    if (!String(uri).startsWith("mongodb+srv://")) return;

    const host = new URL(uri).hostname;
    try {
        await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
    } catch {
        console.warn("DNS của máy không tra được MongoDB Atlas, chuyển sang DNS 1.1.1.1 / 8.8.8.8.");
        dns.setServers(["1.1.1.1", "8.8.8.8"]);
    }
};

const connectDB = async () => {
    try {
        await ensureMongoDns();
        await mongoose.connect(process.env.MONGODB_CONNECTIONSTRING);
        console.log("MongoDB connected successfully!");
    } catch (error) {
        console.error("MongoDB connection error:", error.message);
        process.exit(1);
    }
};

export default connectDB;
