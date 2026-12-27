import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { Restaurant } from "../src/models/Restaurant.js";
import { Dish } from "../src/models/Dish.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data/twiggy_genie_v1");

async function seed() {
  await connectDB();

  const restaurantsRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "restaurants.json"), "utf-8")
  );
  const dishesRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "dishes.json"), "utf-8")
  );

  console.log(`[Seed] Loaded ${restaurantsRaw.length} restaurants and ${dishesRaw.length} dishes from JSON`);

  // Upsert restaurants in bulk (idempotent & preserves exact R001..R120 ids)
  const restaurantOps = restaurantsRaw.map((r: Record<string, unknown>) => ({
    updateOne: {
      filter: { id: r.id },
      update: { $set: r },
      upsert: true,
    },
  }));
  await Restaurant.bulkWrite(restaurantOps);
  await Restaurant.syncIndexes();

  // Upsert dishes in bulk (idempotent & preserves exact D0001..D3000 ids)
  const dishOps = dishesRaw.map((d: Record<string, unknown>) => ({
    updateOne: {
      filter: { id: d.id },
      update: { $set: { ...d, is_available: true } },
      upsert: true,
    },
  }));
  await Dish.bulkWrite(dishOps);
  await Dish.syncIndexes();

  const rCount = await Restaurant.countDocuments();
  const dCount = await Dish.countDocuments();
  console.log(`[Seed] Verified MongoDB counts -> restaurants: ${rCount}, dishes: ${dCount}`);

  await disconnectDB();
}

seed().catch((err) => {
  console.error("[Seed] Failed:", err);
  process.exit(1);
});
