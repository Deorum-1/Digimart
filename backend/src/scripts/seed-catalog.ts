import 'dotenv/config';
import { db } from '../prisma/db.js';

const CATEGORIES = [
  { name: 'Routers', slug: 'routers', description: 'Enterprise and branch routers', sortOrder: 1 },
  { name: 'Switches', slug: 'switches', description: 'Managed and unmanaged network switches', sortOrder: 2 },
  { name: 'Firewalls', slug: 'firewalls', description: 'Network security appliances', sortOrder: 3 },
  { name: 'Wireless', slug: 'wireless', description: 'Access points and wireless controllers', sortOrder: 4 },
  { name: 'Laptops', slug: 'laptops', description: 'Business laptops and mobile workstations', sortOrder: 5 },
  { name: 'Accessories', slug: 'accessories', description: 'Cables, racks, adapters and accessories', sortOrder: 6 },
];

const MANUFACTURERS = [
  { name: 'Cisco', slug: 'cisco', description: 'Networking and security equipment' },
  { name: 'Ubiquiti', slug: 'ubiquiti', description: 'Wireless and networking technology' },
  { name: 'MikroTik', slug: 'mikrotik', description: 'Router operating systems and hardware' },
  { name: 'TP-Link', slug: 'tp-link', description: 'Networking products for home and business' },
  { name: 'Dell', slug: 'dell', description: 'Laptops, desktops and servers' },
  { name: 'HP', slug: 'hp', description: 'Computing and printing solutions' },
];

type ProductSeed = {
  categorySlug: string;
  manufacturerSlug: string;
  name: string;
  sku: string;
  brand: string;
  manufacturerPartNumber: string;
  description: string;
  price: string;
  stock: number;
  warranty?: string;
};

const PRODUCTS: ProductSeed[] = [
  {
    categorySlug: 'routers', manufacturerSlug: 'cisco',
    name: 'Cisco ISR 4331 Integrated Services Router',
    sku: 'CSC-ISR4331', brand: 'Cisco', manufacturerPartNumber: 'ISR4331/K9',
    description: 'Branch-office router with 3 GE ports, 100 Mbps to 300 Mbps aggregate throughput and modular WAN interfaces.',
    price: '1250000', stock: 14, warranty: '1 year limited hardware warranty',
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'cisco',
    name: 'Cisco RV340 Dual WAN VPN Router',
    sku: 'CSC-RV340-K9', brand: 'Cisco', manufacturerPartNumber: 'RV340-K9-NA',
    description: 'Small-business VPN router with 4 GE ports, dual WAN and support for up to 50 IPsec tunnels.',
    price: '385000', stock: 25,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'mikrotik',
    name: 'MikroTik hEX RB750Gr3 5-port Ethernet Router',
    sku: 'MTK-RB750GR3', brand: 'MikroTik', manufacturerPartNumber: 'RB750Gr3',
    description: 'Five-port Gigabit Ethernet router with dual-core 880 MHz CPU, 256 MB RAM and RouterOS L4 licence.',
    price: '92000', stock: 60,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'mikrotik',
    name: 'MikroTik CCR2004 Cloud Core Router',
    sku: 'MTK-CCR2004', brand: 'MikroTik', manufacturerPartNumber: 'CCR2004-1G-12S+2XS',
    description: 'High-performance cloud core router with 12 SFP+ and 2 25G SFP28 ports for ISP backbones.',
    price: '2750000', stock: 6, warranty: '1 year warranty',
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'tp-link',
    name: 'TP-Link ER605 Omada Gigabit VPN Router',
    sku: 'TPL-ER605', brand: 'TP-Link', manufacturerPartNumber: 'ER605',
    description: 'Omada SD-WAN router with 1 WAN + 1 WAN/LAN port, 3 LAN ports and up to 4x WAN load balancing.',
    price: '84000', stock: 45,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9200L 24-port PoE+ Switch',
    sku: 'CSC-C9200L-24P', brand: 'Cisco', manufacturerPartNumber: 'C9200L-24P-4G-E',
    description: 'Layer 2 access switch with 24 PoE+ ports, 4x 1G uplinks and 370W PoE budget.',
    price: '1980000', stock: 10, warranty: 'Limited lifetime warranty',
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'cisco',
    name: 'Cisco Business CBS110 16-port Unmanaged Switch',
    sku: 'CSC-CBS110-16T', brand: 'Cisco', manufacturerPartNumber: 'CBS110-16T-NA',
    description: '16-port Gigabit unmanaged desktop/rackmount switch in fanless metal housing.',
    price: '115000', stock: 38,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'tp-link',
    name: 'TP-Link TL-SG108PE 8-port Easy Smart PoE Switch',
    sku: 'TPL-SG108PE', brand: 'TP-Link', manufacturerPartNumber: 'TL-SG108PE',
    description: '8-port Gigabit Easy Smart switch with 4 PoE+ ports and 64W PoE budget.',
    price: '96000', stock: 52,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'mikrotik',
    name: 'MikroTik CRS326-24S+RM Cloud Router Switch',
    sku: 'MTK-CRS326-24S', brand: 'MikroTik', manufacturerPartNumber: 'CRS326-24S+RM',
    description: '24-port SFP+ rackmount switch with dual boot RouterOS or SwOS.',
    price: '540000', stock: 18,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'cisco',
    name: 'Cisco Firepower 1010 Next-Generation Firewall',
    sku: 'CSC-FPR1010', brand: 'Cisco', manufacturerPartNumber: 'FPR-1010-NGFW-K9',
    description: 'Entry-level NGFW with 8x RJ45 ports, up to 1.4 Gbps threat throughput and FirePOWER services.',
    price: '1450000', stock: 8, warranty: '90-day limited warranty',
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'cisco',
    name: 'Cisco Secure Firewall 1120 Appliance',
    sku: 'CSC-FPR1120', brand: 'Cisco', manufacturerPartNumber: 'FPR-1120-NGFW-K9',
    description: 'Mid-range NGFW appliance with 1.8 Gbps threat throughput and redundant power option.',
    price: '3600000', stock: 4,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'mikrotik',
    name: 'MikroTik hAP ax3 Wireless Firewall Router',
    sku: 'MTK-HAPAX3', brand: 'MikroTik', manufacturerPartNumber: 'C53UiG+5HPaxD2HPaxD',
    description: 'Dual-band Wi-Fi 6 home/office router with built-in firewall, 4x Gigabit and 1x 2.5G port.',
    price: '210000', stock: 30,
  },
  {
    categorySlug: 'wireless', manufacturerSlug: 'ubiquiti',
    name: 'Ubiquiti UniFi U6 Pro Access Point',
    sku: 'UBI-U6-PRO', brand: 'Ubiquiti', manufacturerPartNumber: 'U6-Pro',
    description: 'Wi-Fi 6 dual-band access point with 4x4 MU-MIMO, 2.4/5 GHz and 4800 Mbps aggregate rate.',
    price: '295000', stock: 22, warranty: '1 year limited warranty',
  },
  {
    categorySlug: 'wireless', manufacturerSlug: 'ubiquiti',
    name: 'Ubiquiti UniFi U6 Enterprise Access Point',
    sku: 'UBI-U6-ENT', brand: 'Ubiquiti', manufacturerPartNumber: 'U6-Enterprise',
    description: 'Wi-Fi 6E tri-band enterprise AP with 6 GHz support and 2.5 GbE uplink.',
    price: '610000', stock: 12,
  },
  {
    categorySlug: 'wireless', manufacturerSlug: 'tp-link',
    name: 'TP-Link EAP245 V3 AC1750 Wireless Access Point',
    sku: 'TPL-EAP245', brand: 'TP-Link', manufacturerPartNumber: 'EAP245-V3',
    description: 'Ceiling-mount AC1750 access point with seamless roaming and MU-MIMO.',
    price: '88000', stock: 65,
  },
  {
    categorySlug: 'wireless', manufacturerSlug: 'ubiquiti',
    name: 'Ubiquiti UniFi Switch Lite 8 PoE',
    sku: 'UBI-USW-LITE-8POE', brand: 'Ubiquiti', manufacturerPartNumber: 'USW-Lite-8-PoE',
    description: '8-port Gigabit PoE+ switch with 45W total PoE budget and UniFi controller integration.',
    price: '175000', stock: 27,
  },
  {
    categorySlug: 'laptops', manufacturerSlug: 'dell',
    name: 'Dell Latitude 5540 Business Laptop',
    sku: 'DLL-LAT5540', brand: 'Dell', manufacturerPartNumber: 'LAT-5540-I7-16-512',
    description: '15.6-inch FHD laptop with Intel Core i7-1365U, 16 GB RAM, 512 GB NVMe SSD and Windows 11 Pro.',
    price: '1150000', stock: 15, warranty: '3 years ProSupport',
  },
  {
    categorySlug: 'laptops', manufacturerSlug: 'dell',
    name: 'Dell XPS 15 Premium Laptop',
    sku: 'DLL-XPS15-9530', brand: 'Dell', manufacturerPartNumber: 'XPS-9530-I7-16',
    description: '15.6-inch 3.5K OLED laptop with Intel Core i7, 16 GB RAM and 1 TB SSD for creative professionals.',
    price: '1890000', stock: 7,
  },
  {
    categorySlug: 'laptops', manufacturerSlug: 'hp',
    name: 'HP EliteBook 840 G10 Notebook',
    sku: 'HP-EB840-G10', brand: 'HP', manufacturerPartNumber: '840-G10-I5-16-512',
    description: '14-inch WUXGA business notebook with Intel Core i5-1345U, 16 GB RAM, 512 GB SSD and Wolf Security.',
    price: '980000', stock: 19, warranty: '3 years onsite',
  },
  {
    categorySlug: 'laptops', manufacturerSlug: 'hp',
    name: 'HP ProBook 450 G10 Laptop',
    sku: 'HP-PB450-G10', brand: 'HP', manufacturerPartNumber: '450-G10-I5-8-512',
    description: '15.6-inch FHD laptop with Intel Core i5-1335U, 8 GB RAM and 512 GB SSD.',
    price: '720000', stock: 24,
  },
  {
    categorySlug: 'accessories', manufacturerSlug: 'tp-link',
    name: 'TP-Link TL-SG1024D 24-port Gigabit Desktop Switch',
    sku: 'TPL-SG1024D', brand: 'TP-Link', manufacturerPartNumber: 'TL-SG1024D',
    description: '24-port unmanaged Gigabit rackmount switch in steel housing, plug and play.',
    price: '140000', stock: 33,
  },
  {
    categorySlug: 'accessories', manufacturerSlug: 'dell',
    name: 'Dell 65W USB-C Power Adapter',
    sku: 'DLL-PA65USBC', brand: 'Dell', manufacturerPartNumber: '450-AJMX',
    description: 'Genuine 65W USB-C AC adapter with 1 m power cord for Dell Latitude and XPS laptops.',
    price: '58000', stock: 80,
  },
  {
    categorySlug: 'accessories', manufacturerSlug: 'cisco',
    name: 'Cisco SFP+ 10G LR Transceiver Module',
    sku: 'CSC-SFP10GLR', brand: 'Cisco', manufacturerPartNumber: 'SFP-10G-LR',
    description: '10GBASE-LR SFP+ transceiver for single-mode fibre, up to 10 km.',
    price: '165000', stock: 40,
  },
  {
    categorySlug: 'accessories', manufacturerSlug: 'ubiquiti',
    name: 'Ubiquiti UniFi 10G SFP+ DAC Cable 1m',
    sku: 'UBI-UC-DAC1M', brand: 'Ubiquiti', manufacturerPartNumber: 'UC-DAC-SFP10G-1M',
    description: '1 m direct-attach copper SFP+ cable for 10 Gbps rack interconnects.',
    price: '42000', stock: 100,
  },
];

async function seedCatalog() {
  const categories = new Map<string, string>();
  for (const category of CATEGORIES) {
    const existing = await db.orm.public.Category.where({ slug: category.slug }).first();
    const row = existing ?? await db.orm.public.Category.create({
      name: category.name,
      slug: category.slug,
      description: category.description,
      sortOrder: category.sortOrder,
      isActive: true,
    });
    categories.set(category.slug, row.id);
  }

  const manufacturers = new Map<string, string>();
  for (const manufacturer of MANUFACTURERS) {
    const existing = await db.orm.public.Manufacturer.where({ slug: manufacturer.slug }).first();
    const row = existing ?? await db.orm.public.Manufacturer.create({
      name: manufacturer.name,
      slug: manufacturer.slug,
      description: manufacturer.description,
      isActive: true,
    });
    manufacturers.set(manufacturer.slug, row.id);
  }

  let created = 0;
  let skipped = 0;
  for (const product of PRODUCTS) {
    const existing = await db.orm.public.Product.where({ sku: product.sku }).first();
    if (existing) {
      skipped += 1;
      continue;
    }
    await db.orm.public.Product.create({
      categoryId: categories.get(product.categorySlug)!,
      manufacturerId: manufacturers.get(product.manufacturerSlug)!,
      name: product.name,
      slug: product.sku.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      sku: product.sku,
      brand: product.brand,
      manufacturerPartNumber: product.manufacturerPartNumber,
      description: product.description,
      warranty: product.warranty ?? null,
      condition: 'NEW',
      lifecycleStatus: 'ACTIVE',
      price: Number(product.price).toFixed(2),
      stock: product.stock,
      lowStockThreshold: 5,
      isActive: true,
    });
    created += 1;
  }

  console.log(`Seed complete: ${created} products created, ${skipped} already present.`);
}

seedCatalog()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  });
