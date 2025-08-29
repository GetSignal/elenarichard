import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
export async function GET() {
  const count = await prisma.product.count();
  if (count === 0) {
    await prisma.category.upsert({ where: { slug: "consumables" }, create: { name: "Consumables", slug: "consumables" }, update: {} });
    const cat = await prisma.category.findUnique({ where: { slug: "consumables" } });
    if (cat) {
      await prisma.product.createMany({ data: [
        { categoryId: cat.id, name: "Microneedling Cartridges (Box of 10)", slug: "microneedling-cartridges-10", description: "Sterile, single-use.", priceNGN: 35000, images: ["https://picsum.photos/seed/1/640/480"], stock: 50 },
        { categoryId: cat.id, name: "Nitrile Gloves (100pcs)", slug: "nitrile-gloves-100", description: "Powder-free, medical grade.", priceNGN: 12000, images: ["https://picsum.photos/seed/2/640/480"], stock: 200 },
      ], skipDuplicates: true });
    }
  }
  const products = await prisma.product.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  return NextResponse.json({ products });
}
