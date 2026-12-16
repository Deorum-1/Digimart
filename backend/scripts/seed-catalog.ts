import 'dotenv/config';
import { db } from '../src/prisma/db.js';

type CategorySeed = {
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  imageUrl?: string;
  parentSlug?: string;
};

const CATEGORIES: CategorySeed[] = [
  // Top-level categories first so parents exist before children.
  { name: 'Routers', slug: 'routers', description: 'Enterprise and branch routers', sortOrder: 1, imageUrl: '/categories/routers.svg' },
  { name: 'Switches', slug: 'switches', description: 'Managed and unmanaged network switches', sortOrder: 2, imageUrl: '/categories/switches.svg' },
  { name: 'Firewalls', slug: 'firewalls', description: 'Network security appliances', sortOrder: 3, imageUrl: '/categories/firewalls.svg' },
  { name: 'Wireless', slug: 'wireless', description: 'Access points and wireless controllers', sortOrder: 4, imageUrl: '/categories/wireless.svg' },
  { name: 'IP Phones', slug: 'ip-phones', description: 'Desk and conference IP phones', sortOrder: 5, imageUrl: '/categories/ip-phones.svg' },
  { name: 'Servers', slug: 'servers', description: 'Rack, tower and blade servers', sortOrder: 6, imageUrl: '/categories/servers.svg' },
  { name: 'Storage', slug: 'storage', description: 'Enterprise and NAS data storage', sortOrder: 7, imageUrl: '/categories/storage.svg' },
  { name: 'Optical Network', slug: 'optical-network', description: 'OLT, ONT and optical transmission equipment', sortOrder: 8, imageUrl: '/categories/optical-network.svg' },
  { name: 'Modules & Cards', slug: 'modules-cards', description: 'Expansion modules and interface cards', sortOrder: 9, imageUrl: '/categories/modules-cards.svg' },
  { name: 'Transceivers', slug: 'transceivers', description: 'SFP, SFP+, GBIC and QSFP optical modules', sortOrder: 10, imageUrl: '/categories/transceivers.svg' },
  { name: 'Laptops', slug: 'laptops', description: 'Business laptops and mobile workstations', sortOrder: 11, imageUrl: '/categories/laptops.svg' },
  { name: 'Smartphones', slug: 'smartphones', description: 'Business smartphones and accessories', sortOrder: 12, imageUrl: '/categories/smartphones.svg' },
  { name: 'Accessories', slug: 'accessories', description: 'Cables, racks, adapters and accessories', sortOrder: 13, imageUrl: '/categories/accessories.svg' },
  // Subcategories (parents created above).
  { name: 'Indoor Access Points', slug: 'wireless-indoor-aps', description: 'Indoor WiFi access points', sortOrder: 1, parentSlug: 'wireless' },
  { name: 'Outdoor Access Points', slug: 'wireless-outdoor-aps', description: 'Outdoor and weatherproof access points', sortOrder: 2, parentSlug: 'wireless' },
  { name: 'WLAN Controllers', slug: 'wireless-controllers', description: 'Wireless LAN controllers', sortOrder: 3, parentSlug: 'wireless' },
  { name: 'OLT', slug: 'optical-olt', description: 'Optical line terminals for GPON and XGS-PON', sortOrder: 1, parentSlug: 'optical-network' },
  { name: 'ONT', slug: 'optical-ont', description: 'Optical network terminals for FTTH', sortOrder: 2, parentSlug: 'optical-network' },
  { name: 'Optical Transmission', slug: 'optical-transmission', description: 'MSTP, WDM/OTN and PTN transport equipment', sortOrder: 3, parentSlug: 'optical-network' },
];

const MANUFACTURERS = [
  { name: 'Cisco', slug: 'cisco', description: 'Networking and security equipment' },
  { name: 'Ubiquiti', slug: 'ubiquiti', description: 'Wireless and networking technology' },
  { name: 'MikroTik', slug: 'mikrotik', description: 'Router operating systems and hardware' },
  { name: 'TP-Link', slug: 'tp-link', description: 'Networking products for home and business' },
  { name: 'Dell', slug: 'dell', description: 'Laptops, desktops and servers' },
  { name: 'HP', slug: 'hp', description: 'Computing and printing solutions' },
  { name: 'HPE', slug: 'hpe', description: 'Servers, storage and enterprise infrastructure' },
  { name: 'Huawei', slug: 'huawei', description: 'Networking, optical and transmission equipment' },
  { name: 'Juniper', slug: 'juniper', description: 'Routing, switching and security platforms' },
  { name: 'Aruba', slug: 'aruba', description: 'Wireless access points and controllers' },
  { name: 'Ruckus', slug: 'ruckus', description: 'Wireless access points and switching' },
  { name: 'ZTE', slug: 'zte', description: 'Optical access and transmission equipment' },
  { name: 'Polycom', slug: 'polycom', description: 'Conference and desk IP phones' },
  { name: 'Synology', slug: 'synology', description: 'Network attached storage' },
  { name: 'Fortinet', slug: 'fortinet', description: 'FortiGate next-generation firewalls' },
  { name: 'Lenovo', slug: 'lenovo', description: 'ThinkSystem servers and workstations' },
  { name: 'Inspur', slug: 'inspur', description: 'Rack and mission-critical servers' },
  { name: 'FiberHome', slug: 'fiberhome', description: 'GPON OLT and optical access equipment' },
  { name: 'QNAP', slug: 'qnap', description: 'Network attached storage' },
  { name: 'D-Link', slug: 'd-link', description: 'Networking for SMB and home offices' },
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
  imageUrl?: string;
};

// Product photos from the catalog folder, keyed by SKU. Entries in PRODUCTS
// may also set imageUrl directly; the map covers products defined earlier.
const PRODUCT_IMAGES: Record<string, string> = {
  'CSC-ISR4331': '/products/cisco-isr-4000.jpg',
  'CSC-ASR1001X': '/products/cisco-asr-1000.jpg',
  'CSC-C11114P': '/products/cisco-isr-4000.jpg',
  'HW-AR6120': '/products/huawei-ar6000.jpg',
  'CSC-C950024Y4C': '/products/cisco-catalyst-9500.jpg',
  'CSC-C930024T': '/products/switch.jpg',
  'CSC-C9200L24T': '/products/switch.jpg',
  'CSC-C100024T': '/products/switch.jpg',
  'HW-S5735L24T': '/products/switch.jpg',
  'CSC-ASA5506X': '/products/cisco-asa.jpg',
  'FTN-FG60F': '/products/fortinet-fortigate.jpg',
  'FTN-FG100F': '/products/fortinet-fortigate.jpg',
  'JUN-SRX300': '/products/juniper-srx.jpg',
  'ARB-AP515': '/products/aruba-access-point.jpg',
  'CSC-C980040': '/products/wlan-controller.jpg',
  'ARB-MC7205': '/products/wlan-controller.jpg',
  'CSC-CP7821': '/products/cisco-ip-phones.jpg',
  'CSC-CP8845': '/products/cisco-ip-phones.jpg',
  'PLY-IP7000': '/products/polycom-conference-phone.jpg',
  'CSC-NIM2GESFP': '/products/network-module.jpg',
  'CSC-C9300NM8X': '/products/network-module.jpg',
  'CSC-GLCSXMM': '/products/transceiver.jpg',
  'CSC-SFP10GSR': '/products/transceiver.jpg',
  'CSC-SFP10GLR': '/products/transceiver.jpg',
  'HPE-DL380G10': '/products/hpe-rack-server.jpg',
  'HPE-DL360G10': '/products/hpe-rack-server.jpg',
  'HPE-ML350G10': '/products/hpe-tower-server.jpg',
  'DEL-R740': '/products/dell-rack-server.jpg',
  'DEL-R640': '/products/dell-rack-server.jpg',
  'DEL-R740XD': '/products/dell-rack-server.jpg',
  'DEL-T440': '/products/dell-tower-server.jpg',
  'LEN-SR650': '/products/lenovo-servers.jpg',
  'INS-NF5280M6': '/products/inspur-server.jpg',
  'HPE-MSA2050': '/products/storage-unit.jpg',
  'HW-MA5608T': '/products/huawei-olt.jpg',
  'HW-HG8245H': '/products/ont-with-antennas.jpg',
  'ZTE-F670L': '/products/ont.jpg',
  'HW-OSN9800': '/products/transmission-equipment.jpg',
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
  {
    categorySlug: 'ip-phones', manufacturerSlug: 'cisco',
    name: 'Cisco IP Phone 7821',
    sku: 'CSC-CP7821', brand: 'Cisco', manufacturerPartNumber: 'CP-7821-K9',
    description: 'Entry-level SIP desk phone with a 3.5-inch grayscale display, two line appearances, PoE and wideband audio.',
    price: '68000', stock: 30, warranty: '1 year limited hardware warranty',
  },
  {
    categorySlug: 'ip-phones', manufacturerSlug: 'cisco',
    name: 'Cisco IP Phone 8845',
    sku: 'CSC-CP8845', brand: 'Cisco', manufacturerPartNumber: 'CP-8845-K9',
    description: 'Executive desk phone with a 5-inch colour touch display, gigabit Ethernet, HD video support and four line appearances.',
    price: '185000', stock: 12, warranty: '1 year limited hardware warranty',
  },
  {
    categorySlug: 'ip-phones', manufacturerSlug: 'polycom',
    name: 'Polycom SoundStation IP 7000',
    sku: 'PLY-IP7000', brand: 'Polycom', manufacturerPartNumber: '2200-40000-001',
    description: 'Conference phone with three microphones, 360-degree coverage and support for expansion microphone pods.',
    price: '240000', stock: 8,
  },
  {
    categorySlug: 'modules-cards', manufacturerSlug: 'cisco',
    name: 'Cisco ISR 4400 NIM 2-Port GE SFP Module',
    sku: 'CSC-NIM2GESFP', brand: 'Cisco', manufacturerPartNumber: 'NIM-2GE-SFP',
    description: 'Two-port Gigabit Ethernet network interface module with SFP connectivity for Cisco ISR 4000 series routers.',
    price: '145000', stock: 18,
  },
  {
    categorySlug: 'modules-cards', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9300 8-Port 10G Network Module',
    sku: 'CSC-C9300NM8X', brand: 'Cisco', manufacturerPartNumber: 'C9300-NM-8X',
    description: 'Eight-port 10 Gigabit SFP+ uplink network module for Cisco Catalyst 9300 series switches.',
    price: '410000', stock: 6,
  },
  {
    categorySlug: 'transceivers', manufacturerSlug: 'cisco',
    name: 'Cisco 1000BASE-SX SFP Transceiver',
    sku: 'CSC-GLCSXMM', brand: 'Cisco', manufacturerPartNumber: 'GLC-SX-MM',
    description: 'Short-reach 1000BASE-SX SFP module for multimode fibre, up to 550 m, with an LC duplex connector.',
    price: '22000', stock: 120,
  },
  {
    categorySlug: 'transceivers', manufacturerSlug: 'cisco',
    name: 'Cisco 10GBASE-SR SFP+ Transceiver',
    sku: 'CSC-SFP10GSR', brand: 'Cisco', manufacturerPartNumber: 'SFP-10G-SR',
    description: 'Short-reach 10GBASE-SR SFP+ module for multimode fibre, up to 300 m, with an LC duplex connector.',
    price: '48000', stock: 90,
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'hpe',
    name: 'HPE ProLiant DL380 Gen10 Server',
    sku: 'HPE-DL380G10', brand: 'HPE', manufacturerPartNumber: '868703-B21',
    description: '2U dual-socket rack server for virtualization, containers and big data workloads with flexible storage configurations.',
    price: '2850000', stock: 4, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'hpe',
    name: 'HPE ProLiant DL360 Gen10 Server',
    sku: 'HPE-DL360G10', brand: 'HPE', manufacturerPartNumber: '868709-B21',
    description: '1U dual-socket rack server for dense compute environments with DDR4 SmartMemory support.',
    price: '2400000', stock: 5, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'dell',
    name: 'Dell PowerEdge R740 Server',
    sku: 'DEL-R740', brand: 'Dell', manufacturerPartNumber: 'R740',
    description: '2U dual-socket rack server balancing compute, accelerator cards and storage scalability for demanding workloads.',
    price: '2650000', stock: 4, warranty: '3 year proactive support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'dell',
    name: 'Dell PowerEdge R640 Server',
    sku: 'DEL-R640', brand: 'Dell', manufacturerPartNumber: 'R640',
    description: '1U dual-socket rack server for dense scale-out computing with NVMe drive options.',
    price: '2200000', stock: 5, warranty: '3 year proactive support',
  },
  {
    categorySlug: 'storage', manufacturerSlug: 'hpe',
    name: 'HPE MSA 2050 Storage Array',
    sku: 'HPE-MSA2050', brand: 'HPE', manufacturerPartNumber: 'R0Q44A',
    description: 'Entry-level hybrid flash array with 10GbE iSCSI and 16Gb Fibre Channel host connectivity.',
    price: '3100000', stock: 3, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'storage', manufacturerSlug: 'synology',
    name: 'Synology DiskStation DS920+ NAS',
    sku: 'SYN-DS920P', brand: 'Synology', manufacturerPartNumber: 'DS920+',
    description: 'Four-bay NAS with dual 1GbE ports, 4GB DDR4 memory and support for expansion units.',
    price: '385000', stock: 15, warranty: '3 year manufacturer warranty',
  },
  {
    categorySlug: 'optical-olt', manufacturerSlug: 'huawei',
    name: 'Huawei SmartAX MA5608T OLT',
    sku: 'HW-MA5608T', brand: 'Huawei', manufacturerPartNumber: 'MA5608T',
    description: 'Compact GPON/10G PON optical line terminal for FTTH and enterprise optical access deployments.',
    price: '1850000', stock: 4,
  },
  {
    categorySlug: 'optical-olt', manufacturerSlug: 'zte',
    name: 'ZTE ZXA10 C300 OLT',
    sku: 'ZTE-C300', brand: 'ZTE', manufacturerPartNumber: 'ZXA10 C300',
    description: 'High-density GPON and 10G PON optical line terminal for FTTH, FTTB and FTTdp deployments.',
    price: '1650000', stock: 4,
  },
  {
    categorySlug: 'optical-ont', manufacturerSlug: 'huawei',
    name: 'Huawei EchoLife HG8245H ONT',
    sku: 'HW-HG8245H', brand: 'Huawei', manufacturerPartNumber: 'HG8245H',
    description: 'GPON optical network terminal with four GE ports, dual-band WiFi and voice ports for FTTH homes.',
    price: '38000', stock: 150,
  },
  {
    categorySlug: 'optical-ont', manufacturerSlug: 'zte',
    name: 'ZTE ZXHN F670L ONT',
    sku: 'ZTE-F670L', brand: 'ZTE', manufacturerPartNumber: 'ZXHN F670L',
    description: 'GPON ONT with four gigabit ports, dual-band WiFi 5 and USB for residential fibre subscriptions.',
    price: '35000', stock: 160,
  },
  {
    categorySlug: 'optical-transmission', manufacturerSlug: 'huawei',
    name: 'Huawei OptiX OSN 9800',
    sku: 'HW-OSN9800', brand: 'Huawei', manufacturerPartNumber: 'OSN 9800',
    description: 'Intelligent optical transport platform for coherent 100G/400G wavelength services in metro and long-haul networks.',
    price: '18500000', stock: 1,
  },
  {
    categorySlug: 'wireless-indoor-aps', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9120AXI Access Point',
    sku: 'CSC-C9120AXI', brand: 'Cisco', manufacturerPartNumber: 'C9120AXI-B',
    description: 'WiFi 6 internal-antenna access point with OFDMA, MU-MIMO and support for Cisco Catalyst 9800 controllers.',
    price: '210000', stock: 22,
  },
  {
    categorySlug: 'wireless-indoor-aps', manufacturerSlug: 'ruckus',
    name: 'Ruckus R750 Indoor Access Point',
    sku: 'RCK-R750', brand: 'Ruckus', manufacturerPartNumber: '901-R750-US00',
    description: 'WiFi 6 access point with BeamFlex+ adaptive antennas and dual-band concurrent radios for high-density venues.',
    price: '245000', stock: 16,
  },
  {
    categorySlug: 'wireless-outdoor-aps', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9130AXI Outdoor Access Point',
    sku: 'CSC-C9130AXI', brand: 'Cisco', manufacturerPartNumber: 'C9130AXI-B',
    description: 'WiFi 6 outdoor access point with IP66-rated enclosure for campuses, stadiums and industrial sites.',
    price: '395000', stock: 7,
  },
  {
    categorySlug: 'wireless-controllers', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9800-40 Wireless Controller',
    sku: 'CSC-C980040', brand: 'Cisco', manufacturerPartNumber: 'C9800-40-K9',
    description: '1RU wireless LAN controller with unified policy and management for up to 3000 access points.',
    price: '1650000', stock: 3,
  },
  {
    categorySlug: 'wireless-controllers', manufacturerSlug: 'aruba',
    name: 'Aruba Mobility Controller 7205',
    sku: 'ARB-MC7205', brand: 'Aruba', manufacturerPartNumber: 'JW734A',
    description: 'Branch and campus mobility controller supporting up to 128 access points with built-in firewall and VPN.',
    price: '1150000', stock: 5,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'juniper',
    name: 'Juniper EX2300-24T Ethernet Switch',
    sku: 'JUN-EX230024T', brand: 'Juniper', manufacturerPartNumber: 'EX2300-24T',
    description: '1U access switch with 24 gigabit ports, Virtual Chassis stacking and PoE+ options.',
    price: '520000', stock: 10,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9200L 24-Port Switch',
    sku: 'CSC-C9200L24T', brand: 'Cisco', manufacturerPartNumber: 'C9200L-24T-4G',
    description: 'Access-layer switch with 24 gigabit ports, four 1G uplinks and full PoE+ capability on PoE models.',
    price: '950000', stock: 8,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9300 24-Port Switch',
    sku: 'CSC-C930024T', brand: 'Cisco', manufacturerPartNumber: 'C9300-24T',
    description: 'Stackable access switch with modular uplinks and support for Cisco Software-Defined Access.',
    price: '2400000', stock: 5,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 9500 24-Port Core Switch',
    sku: 'CSC-C950024Y4C', brand: 'Cisco', manufacturerPartNumber: 'C9500-24Y4C',
    description: 'Core and aggregation switch with 24 25G and 4 100G ports, purpose-built for the enterprise campus.',
    price: '4800000', stock: 2,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 1000 24-Port Switch',
    sku: 'CSC-C100024T', brand: 'Cisco', manufacturerPartNumber: 'C1000-24T-4G-L',
    description: 'Layer 2 managed switch for small businesses and branch offices with four gigabit uplinks.',
    price: '380000', stock: 14,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'aruba',
    name: 'Aruba 2930F 24G 4SFP Switch',
    sku: 'ARB-2930F24G', brand: 'Aruba', manufacturerPartNumber: 'JL254A',
    description: 'Basic Layer 3 access switch with Aruba Central and ClearPass policy management support.',
    price: '680000', stock: 9,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'aruba',
    name: 'Aruba 2530 24G Switch',
    sku: 'ARB-253024G', brand: 'Aruba', manufacturerPartNumber: 'JL072A',
    description: 'Fully managed Layer 2 switch with optional PoE+, enhanced access security and traffic prioritization.',
    price: '340000', stock: 15,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'ruckus',
    name: 'Ruckus ICX 7250-48 Switch',
    sku: 'RCK-ICX725048', brand: 'Ruckus', manufacturerPartNumber: 'ICX7250-48',
    description: 'Stackable access switch with 48 gigabit ports and Campus Fabric support for up to 1800 logical ports.',
    price: '850000', stock: 6,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'huawei',
    name: 'Huawei S5735-L24T4S-A Switch',
    sku: 'HW-S5735L24T', brand: 'Huawei', manufacturerPartNumber: 'S5735-L24T4S-A',
    description: '24-port gigabit access switch with four 10GE SFP+ uplinks for campus networks.',
    price: '420000', stock: 12,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'juniper',
    name: 'Juniper EX3400-48T Ethernet Switch',
    sku: 'JUN-EX340048T', brand: 'Juniper', manufacturerPartNumber: 'EX3400-48T',
    description: 'Layer 2/3 access switch with 48 gigabit ports, Virtual Chassis and ELS software support.',
    price: '1100000', stock: 5,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'ubiquiti',
    name: 'Ubiquiti UniFi Switch Pro 24',
    sku: 'UBI-USWPRO24', brand: 'Ubiquiti', manufacturerPartNumber: 'USW-Pro-24',
    description: 'Layer 3 switch with 24 gigabit ports, two 10G SFP+ uplinks and a 1.3-inch touch display.',
    price: '340000', stock: 11,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'cisco',
    name: 'Cisco ASR 1001-X Aggregation Router',
    sku: 'CSC-ASR1001X', brand: 'Cisco', manufacturerPartNumber: 'ASR1001-X',
    description: 'WAN aggregation router with 2.5 to 20 Gbps throughput and redundant power supply support.',
    price: '2200000', stock: 3,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst 8300 Edge Router',
    sku: 'CSC-C83002N2S', brand: 'Cisco', manufacturerPartNumber: 'C8300-2N2S-4T2X',
    description: 'SD-WAN edge platform with two NIM slots, two SM slots and 4T2X multi-gigabit interface card.',
    price: '3200000', stock: 2,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'cisco',
    name: 'Cisco ISR 1101 Integrated Services Router',
    sku: 'CSC-C11114P', brand: 'Cisco', manufacturerPartNumber: 'C1111-4P',
    description: 'Compact branch router with four GE ports, integrated WAN, security and wireless access on IOS XE.',
    price: '350000', stock: 16,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'huawei',
    name: 'Huawei NetEngine AR6120 Router',
    sku: 'HW-AR6120', brand: 'Huawei', manufacturerPartNumber: 'AR6120',
    description: 'Enterprise access router with 2 GE WAN and 8 GE LAN ports for small and medium-sized networks.',
    price: '900000', stock: 6,
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'ubiquiti',
    name: 'Ubiquiti EdgeRouter 4',
    sku: 'UBI-ER4', brand: 'Ubiquiti', manufacturerPartNumber: 'ER-4',
    description: 'Gigabit router with three routed ports, one SFP port and hardware offloading for edge routing.',
    price: '180000', stock: 20,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'cisco',
    name: 'Cisco ASA 5506-X Firewall',
    sku: 'CSC-ASA5506X', brand: 'Cisco', manufacturerPartNumber: 'ASA5506-K9',
    description: 'Entry NGFW appliance with eight GE ports, FirePOWER services and stateful inspection.',
    price: '480000', stock: 9,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'fortinet',
    name: 'FortiGate 60F Firewall',
    sku: 'FTN-FG60F', brand: 'Fortinet', manufacturerPartNumber: 'FG-60F',
    description: 'Entry-level NGFW with SD-WAN, SSL inspection and compact desktop form factor.',
    price: '350000', stock: 18,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'fortinet',
    name: 'FortiGate 100F Firewall',
    sku: 'FTN-FG100F', brand: 'Fortinet', manufacturerPartNumber: 'FG-100F',
    description: 'Mid-range NGFW with 20 Gbps firewall throughput and purpose-built SPU security processors.',
    price: '950000', stock: 6,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'juniper',
    name: 'Juniper SRX300 Services Gateway',
    sku: 'JUN-SRX300', brand: 'Juniper', manufacturerPartNumber: 'SRX300',
    description: 'Branch security gateway with firewall, IPS, VPN and switching in a desktop chassis.',
    price: '380000', stock: 10,
  },
  {
    categorySlug: 'wireless-indoor-aps', manufacturerSlug: 'huawei',
    name: 'Huawei AirEngine 5761-11 Access Point',
    sku: 'HW-AE576111', brand: 'Huawei', manufacturerPartNumber: '5761-11',
    description: 'WiFi 6 indoor access point with smart antenna technology for office and education deployments.',
    price: '180000', stock: 25,
  },
  {
    categorySlug: 'wireless-indoor-aps', manufacturerSlug: 'aruba',
    name: 'Aruba AP-515 Access Point',
    sku: 'ARB-AP515', brand: 'Aruba', manufacturerPartNumber: 'Q9H63A',
    description: 'WiFi 6 access point with 4x4 MU-MIMO radios for high-density indoor environments.',
    price: '250000', stock: 18,
  },
  {
    categorySlug: 'wireless-outdoor-aps', manufacturerSlug: 'ruckus',
    name: 'Ruckus T750 Outdoor Access Point',
    sku: 'RCK-T750', brand: 'Ruckus', manufacturerPartNumber: '901-T750-US00',
    description: 'WiFi 6 outdoor access point with IP67 rating for stadiums, smart cities and industrial campuses.',
    price: '380000', stock: 8,
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'lenovo',
    name: 'Lenovo ThinkSystem SR650 Server',
    sku: 'LEN-SR650', brand: 'Lenovo', manufacturerPartNumber: '7X06A0A9EA',
    description: '2U dual-socket rack server with flexible storage and GPU options for virtualization workloads.',
    price: '2600000', stock: 4, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'inspur',
    name: 'Inspur NF5280M6 Server',
    sku: 'INS-NF5280M6', brand: 'Inspur', manufacturerPartNumber: 'NF5280M6',
    description: '2U dual-socket rack server with up to 24 DIMM slots and NVMe support for cloud workloads.',
    price: '2100000', stock: 4,
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'hpe',
    name: 'HPE ProLiant ML350 Gen10 Server',
    sku: 'HPE-ML350G10', brand: 'HPE', manufacturerPartNumber: '878646-S21',
    description: '2U dual-socket tower or rack server for growing SMBs and remote branch offices.',
    price: '3100000', stock: 3, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'dell',
    name: 'Dell PowerEdge R740xd Server',
    sku: 'DEL-R740XD', brand: 'Dell', manufacturerPartNumber: 'R740xd',
    description: '2U dual-socket server with up to 24 NVMe drives for storage-heavy and data-set workloads.',
    price: '2900000', stock: 3, warranty: '3 year proactive support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'dell',
    name: 'Dell PowerEdge T440 Server',
    sku: 'DEL-T440', brand: 'Dell', manufacturerPartNumber: 'T440',
    description: 'Quiet 2-socket tower server for office workloads with flexible performance and capacity options.',
    price: '1800000', stock: 5, warranty: '3 year proactive support',
  },
  {
    categorySlug: 'storage', manufacturerSlug: 'dell',
    name: 'Dell PowerVault ME4024 Storage Array',
    sku: 'DEL-ME4024', brand: 'Dell', manufacturerPartNumber: 'ME4024',
    description: 'Entry 2U hybrid array with 24 SFF drive bays and iSCSI or Fibre Channel host connectivity.',
    price: '2800000', stock: 3,
  },
  {
    categorySlug: 'storage', manufacturerSlug: 'qnap',
    name: 'QNAP TS-873A-8G NAS',
    sku: 'QNP-TS873A', brand: 'QNAP', manufacturerPartNumber: 'TS-873A-8G',
    description: 'Eight-bay NAS with Ryzen V1500B quad-core CPU, dual 2.5GbE ports and PCIe expansion.',
    price: '520000', stock: 10, warranty: '2 year manufacturer warranty',
  },
  {
    categorySlug: 'optical-olt', manufacturerSlug: 'fiberhome',
    name: 'FiberHome AN5516-04 OLT',
    sku: 'FH-AN551604', brand: 'FiberHome', manufacturerPartNumber: 'AN5516-04',
    description: 'Compact GPON hybrid platform OLT for FTTB and FTTH access networks.',
    price: '1400000', stock: 4,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'huawei',
    name: 'Huawei S6700-24-EI 10GE Switch',
    sku: 'HW-S670024EI', brand: 'Huawei', manufacturerPartNumber: 'S6700-24-EI',
    description: '24-port 10GE switch for data center access and campus core deployments.',
    price: '1650000', stock: 5,
    imageUrl: '/products/huawei-s6700.jpg',
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'aruba',
    name: 'Aruba 2930M 24G Switch',
    sku: 'ARB-2930M24G', brand: 'Aruba', manufacturerPartNumber: 'JL323A',
    description: 'Modular Layer 3 switch with backplane stacking for mobile-optimized workplaces.',
    price: '820000', stock: 7,
  },
  {
    categorySlug: 'switches', manufacturerSlug: 'aruba',
    name: 'Aruba 3810M 24G Switch',
    sku: 'ARB-3810M24G', brand: 'Aruba', manufacturerPartNumber: 'JL075A',
    description: 'High-performance Layer 3 switch with redundant power for enterprise and branch networks.',
    price: '1350000', stock: 4,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'cisco',
    name: 'Cisco ASA 5508-X Firewall',
    sku: 'CSC-ASA5508X', brand: 'Cisco', manufacturerPartNumber: 'ASA5508-K9',
    description: 'Mid-range NGFW appliance with eight GE ports and FirePOWER services integration.',
    price: '850000', stock: 6,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'cisco',
    name: 'Cisco Firepower 2110 NGFW',
    sku: 'CSC-FPR2110', brand: 'Cisco', manufacturerPartNumber: 'FPR-2110-NGFW-K9',
    description: '1RU next-generation firewall for mid-sized deployments with Firepower threat defence.',
    price: '1450000', stock: 4,
  },
  {
    categorySlug: 'firewalls', manufacturerSlug: 'huawei',
    name: 'Huawei USG6310E Next-Generation Firewall',
    sku: 'HW-USG6310E', brand: 'Huawei', manufacturerPartNumber: 'USG6310E',
    description: 'NGFW with fine-grained access control and up to 10G threat prevention performance.',
    price: '780000', stock: 6,
  },
  {
    categorySlug: 'ip-phones', manufacturerSlug: 'cisco',
    name: 'Cisco IP Phone 8861',
    sku: 'CSC-CP8861', brand: 'Cisco', manufacturerPartNumber: 'CP-8861-K9',
    description: 'Executive desk phone with 5-inch HD colour display, gigabit switch and wideband audio.',
    price: '225000', stock: 9,
  },
  {
    categorySlug: 'ip-phones', manufacturerSlug: 'polycom',
    name: 'Polycom CCX 500 Business Media Phone',
    sku: 'PLY-CCX500', brand: 'Polycom', manufacturerPartNumber: '2200-49720-025',
    description: 'Colour touchscreen desk phone for office workers and call-handling teams.',
    price: '165000', stock: 12,
    imageUrl: '/products/polycom-desk-phone.jpg',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'hpe',
    name: 'HPE ProLiant DL560 Gen10 Server',
    sku: 'HPE-DL560G10', brand: 'HPE', manufacturerPartNumber: 'P19761-B21',
    description: 'Dense 4-processor 2U server with up to 3 TB memory and eight PCIe 3.0 slots.',
    price: '4600000', stock: 2, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'hpe',
    name: 'HPE ProLiant DL580 Gen10 Server',
    sku: 'HPE-DL580G10', brand: 'HPE', manufacturerPartNumber: 'P12535-B21',
    description: 'Secure 4U 4-processor server for mission-critical workloads and large-scale virtualization.',
    price: '7200000', stock: 2, warranty: '3 year onsite support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'hpe',
    name: 'HPE ProLiant BL460c Gen10 Server Blade',
    sku: 'HPE-BL460CG10', brand: 'HPE', manufacturerPartNumber: '865164-B21',
    description: 'Half-height dual-socket server blade for BladeSystem c3000 and c7000 enclosures.',
    price: '2450000', stock: 3,
    imageUrl: '/products/hpe-blade-server.jpg',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'dell',
    name: 'Dell PowerEdge R750 Server',
    sku: 'DEL-R750', brand: 'Dell', manufacturerPartNumber: 'R750',
    description: '2U dual-socket rack server with 3rd Gen Xeon Scalable processors and 32 DDR4 DIMM slots.',
    price: '3350000', stock: 3, warranty: '3 year proactive support',
  },
  {
    categorySlug: 'servers', manufacturerSlug: 'dell',
    name: 'Dell PowerEdge T640 Server',
    sku: 'DEL-T640', brand: 'Dell', manufacturerPartNumber: 'T640',
    description: 'Rack or tower server combining strong compute with large internal storage capacity.',
    price: '2450000', stock: 3, warranty: '3 year proactive support',
    imageUrl: '/products/dell-tower-server.jpg',
  },
  {
    categorySlug: 'optical-olt', manufacturerSlug: 'cisco',
    name: 'Cisco Catalyst PON Switch',
    sku: 'CSC-CATPON', brand: 'Cisco', manufacturerPartNumber: 'Catalyst-PON',
    description: 'Catalyst PON series optical line terminal with a simple, high-performance architecture.',
    price: '1950000', stock: 3,
  },
  {
    categorySlug: 'optical-olt', manufacturerSlug: 'huawei',
    name: 'Huawei SmartAX EA5800 OLT',
    sku: 'HW-EA5800', brand: 'Huawei', manufacturerPartNumber: 'EA5800-X2',
    description: 'Next-generation NG-PON OLT carrying broadband, wireless, video and monitoring over one fiber network.',
    price: '2600000', stock: 2,
  },
  {
    categorySlug: 'optical-olt', manufacturerSlug: 'huawei',
    name: 'Huawei SmartAX EA5801 OLT',
    sku: 'HW-EA5801', brand: 'Huawei', manufacturerPartNumber: 'EA5801',
    description: 'Compact low-density GPON/XG-PON OLT for passive optical LAN and FTTH solutions.',
    price: '1450000', stock: 4,
  },
  {
    categorySlug: 'optical-transmission', manufacturerSlug: 'zte',
    name: 'ZTE ZXONE 9700 Optical Transport Platform',
    sku: 'ZTE-ZXONE9700', brand: 'ZTE', manufacturerPartNumber: 'ZXONE 9700',
    description: 'Modular WDM/OTN transport platform for metro and regional optical networks.',
    price: '9800000', stock: 1,
    imageUrl: '/products/transmission-shelf.jpg',
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'zte',
    name: 'ZTE MC801A 5G Indoor CPE',
    sku: 'ZTE-MC801A', brand: 'ZTE', manufacturerPartNumber: 'MC801A',
    description: '5G indoor customer premises equipment with gigabit WiFi for home and office broadband.',
    price: '265000', stock: 25,
    imageUrl: '/products/5g-router.jpg',
  },
  {
    categorySlug: 'routers', manufacturerSlug: 'tp-link',
    name: 'TP-Link Archer AX55 WiFi 6 Router',
    sku: 'TPL-ARCHERAX55', brand: 'TP-Link', manufacturerPartNumber: 'Archer AX55',
    description: 'Dual-band WiFi 6 gigabit router with OFDMA and beamforming for home and small office.',
    price: '78000', stock: 45,
    imageUrl: '/products/wifi-router.jpg',
  },
  {
    categorySlug: 'laptops', manufacturerSlug: 'dell',
    name: 'Dell Latitude 5520 Laptop',
    sku: 'DEL-LAT5520', brand: 'Dell', manufacturerPartNumber: 'Latitude-5520',
    description: '15-inch business laptop with Intel Core i5, 8 GB RAM and 256 GB SSD for everyday work.',
    price: '585000', stock: 12, warranty: '3 year onsite service',
    imageUrl: '/products/laptop.jpg',
  },
  {
    categorySlug: 'wireless-indoor-aps', manufacturerSlug: 'd-link',
    name: 'D-Link DAP-2230 Wireless Access Point',
    sku: 'DLK-DAP2230', brand: 'D-Link', manufacturerPartNumber: 'DAP-2230',
    description: '802.11n PoE access point for small business indoor wireless coverage.',
    price: '65000', stock: 30,
    imageUrl: '/products/d-link-access-point.jpg',
  },
  {
    categorySlug: 'wireless-outdoor-aps', manufacturerSlug: 'aruba',
    name: 'Aruba AP-575 Outdoor Access Point',
    sku: 'ARB-AP575', brand: 'Aruba', manufacturerPartNumber: 'R4H00A',
    description: 'WiFi 6 outdoor access point with integrated antennas for campuses and industrial sites.',
    price: '385000', stock: 7,
  },
];

async function seedCatalog() {
  const categories = new Map<string, string>();
  for (const category of CATEGORIES) {
    // Parents are listed before children, so the parent id is always available.
    const parentId = category.parentSlug
      ? categories.get(category.parentSlug) ?? null
      : null;
    const existing = await db.orm.public.Category.where({ slug: category.slug }).first();
    if (existing) {
      const updates = {
        ...(existing.sortOrder !== category.sortOrder && { sortOrder: category.sortOrder }),
        ...(category.imageUrl && existing.imageUrl !== category.imageUrl && { imageUrl: category.imageUrl }),
        ...(parentId && existing.parentId !== parentId && { parentId }),
      };
      if (Object.keys(updates).length > 0) {
        await db.orm.public.Category.where({ id: existing.id }).update(updates);
      }
      categories.set(category.slug, existing.id);
    } else {
      const row = await db.orm.public.Category.create({
        name: category.name,
        slug: category.slug,
        description: category.description,
        sortOrder: category.sortOrder,
        ...(category.imageUrl ? { imageUrl: category.imageUrl } : {}),
        ...(parentId ? { parentId } : {}),
        isActive: true,
      });
      categories.set(category.slug, row.id);
    }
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
    const imageUrl = product.imageUrl ?? PRODUCT_IMAGES[product.sku];
    const existing = await db.orm.public.Product.where({ sku: product.sku }).first();
    if (existing) {
      if (imageUrl && existing.imageUrl !== imageUrl) {
        await db.orm.public.Product.where({ id: existing.id }).update({ imageUrl });
      }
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
      ...(imageUrl ? { imageUrl } : {}),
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
