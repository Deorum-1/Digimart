
import { db } from '../prisma/db.js';

async function seedProduct() {
  try {
    await db.transaction(async (tx) => {
      // Create a product category
      const category = await tx.orm.public.Category.create({
        name: 'Smartphones',
        slug: 'smartphones',
      });

      // Create the first product
      const product = await tx.orm.public.Product.create({
        categoryId: category.id,
        name: 'Samsung Galaxy S24',
        slug: 'samsung-galaxy-s24',
        sku: 'SAM-S24-001',
        brand: 'Samsung',
        description: 'Samsung Galaxy S24 smartphone.',
        price: "850000",
        stock: 10,
        isActive: true,
      });

      console.log('Product created successfully!');
      console.log(product);
    });
  } catch (error) {
    console.error('Failed to create product:', error);
  }
}

seedProduct();
