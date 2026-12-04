import { seedEditorial } from "./archive-seed";
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { archive } from "./catalog";
import { importArchive } from "./provider";
const db = new PrismaClient();
try {
  console.log(await importArchive(db, archive));
  await seedEditorial(db);
} finally {
  await db.$disconnect();
}
