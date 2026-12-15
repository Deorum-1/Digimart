export function brandSlug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export const TOP_BRANDS = [
  { name: "Cisco", logo: "/brands/cisco.svg" },
  { name: "Huawei", logo: "/brands/huawei.svg" },
  { name: "HPE", logo: "/brands/hpe.svg" },
  { name: "Dell EMC", logo: "/brands/dell-emc.svg" },
  { name: "Aruba", logo: null },
  { name: "Juniper", logo: "/brands/juniper.svg" },
  { name: "NVIDIA", logo: "/brands/nvidia.svg" },
  { name: "Fortinet", logo: "/brands/fortinet.svg" },
  { name: "Mellanox", logo: null },
  { name: "Palo Alto", logo: "/brands/palo-alto.svg" },
  { name: "H3C", logo: null },
  { name: "Ruckus", logo: null },
  { name: "XFUSION", logo: null },
  { name: "Hillstone", logo: null },
  { name: "Lenovo", logo: "/brands/lenovo.svg" },
  { name: "ZTE", logo: null },
  { name: "Arista", logo: null },
  { name: "Extreme Networks", logo: null },
  { name: "Ubiquiti", logo: "/brands/ubiquiti.svg" },
  { name: "Supermicro", logo: "/brands/supermicro.svg" },
  { name: "Ruijie", logo: null },
  { name: "Check Point", logo: null },
  { name: "Alibaba Cloud", logo: "/brands/alibaba-cloud.svg" },
  { name: "Topsec", logo: null },
  { name: "AMD", logo: "/brands/amd.svg" },
  { name: "Intel", logo: "/brands/intel.svg" },
];

export function findBrand(slug) {
  const target = String(slug ?? "").toLowerCase();
  return TOP_BRANDS.find((brand) => brandSlug(brand.name) === target) ?? null;
}

const BRAND_CONTENT = {
  "Palo Alto": {
    intro:
      "Palo Alto Networks revolutionises network security with next-generation firewalls that safely enable applications and give you comprehensive control over content. Using App-ID technology, Palo Alto firewalls identify and manage traffic by application, user and content, ensuring high performance and robust protection.",
    features: [
      "Classify traffic by application, not just port and protocol",
      "Real-time content scanning and SSL inspection",
      "Detailed network visualisation",
      "High-fidelity automation with Precision AI",
      "Comprehensive cybersecurity portfolio",
      "Support for digital transformation",
    ],
    why:
      "Palo Alto Networks provides cutting-edge network security with unmatched visibility, control and threat protection. Their firewalls simplify operations and reduce costs. Whether you need firewall training, a virtual firewall solution, or help comparing firewalls and prices, we supply the full portfolio with original-new stock and warranty.",
    learnMore: [
      ["Palo Alto Firewalls", "firewall"],
      ["Palo Alto Next-Generation Firewalls", "next-generation firewall"],
      ["Palo Alto Firewall Appliances", "firewall appliance"],
      ["Palo Alto Modules & Cards", "module"],
    ],
  },
  Cisco: {
    intro:
      "Cisco powers the world's networks with switching, routing, wireless and security platforms built for enterprises of every size. From Catalyst access switches to Nexus data center fabrics and Firepower threat defense, Cisco hardware delivers the reliability large networks depend on.",
    features: [
      "Industry-standard switching and routing portfolio",
      "Integrated security with Firepower and Secure Firewall",
      "DNA Center automation and assurance",
      "Full PoE, PoE+ and UPOE access options",
      "Scalable data center fabrics with Nexus",
      "Global support and long-term software maintenance",
    ],
    why:
      "Cisco remains the reference platform for enterprise networking: predictable performance, deep ecosystem support and hardware that holds its value. We supply original-new Cisco equipment with competitive pricing, fast delivery across Nigeria and free technical support from certified engineers.",
    learnMore: [
      ["Cisco Switches", "switch"],
      ["Cisco Routers", "router"],
      ["Cisco Firewalls", "firewall"],
      ["Cisco Modules & Cards", "module"],
    ],
  },
  Huawei: {
    intro:
      "Huawei delivers carrier-grade networking, transmission and data center equipment at scale. Its CloudEngine switches, NetEngine routers and OptiX transmission platforms carry traffic for service providers and enterprises across more than 170 countries.",
    features: [
      "CloudEngine campus and data center switching",
      "NetEngine routers for WAN and carrier edge",
      "OptiX optical transmission and access platforms",
      "HiSec security portfolio",
      "Unified management with iMaster NCE",
      "Strong price-to-performance at every tier",
    ],
    why:
      "Huawei combines carrier-grade engineering with aggressive pricing, making it a practical choice for operators, ISPs and enterprises building large networks on a budget. Every Huawei unit we ship is original new, tested and covered by warranty.",
    learnMore: [
      ["Huawei Switches", "switch"],
      ["Huawei Routers", "router"],
      ["Huawei Firewalls", "firewall"],
      ["Huawei Optical Transceivers", "optical"],
    ],
  },
  HPE: {
    intro:
      "HPE builds the compute and storage layer of modern data centers, from ProLiant servers and Synergy composable systems to Primera and Alletra storage arrays, backed by Aruba networking across campus and branch.",
    features: [
      "ProLiant Gen11 servers with latest-generation CPUs",
      "Composable infrastructure with Synergy",
      "Primera and Alletra mission-critical storage",
      "Aruba campus and branch networking",
      "HPE GreenLake flexible consumption",
      "Comprehensive services and support",
    ],
    why:
      "HPE offers one of the broadest enterprise portfolios in the industry, with a upgrade path that protects your investment. We supply ProLiant servers, storage arrays and networking gear at competitive prices with warranty and local support.",
    learnMore: [
      ["HPE Servers", "server"],
      ["HPE Storage", "storage"],
      ["HPE Networking", "switch"],
      ["HPE Options & Accessories", "module"],
    ],
  },
  Fortinet: {
    intro:
      "Fortinet secures networks of every size with the FortiGate next-generation firewall family and the broader Security Fabric — switching, wireless, SD-WAN, endpoint and cloud security managed from a single pane of glass.",
    features: [
      "FortiGate NGFWs with custom ASIC acceleration",
      "SD-WAN built into every FortiGate",
      "Security Fabric integration across the stack",
      "FortiSwitch and FortiAP access layer",
      "Central management with FortiManager",
      "Industry-leading price-to-throughput ratio",
    ],
    why:
      "Fortinet consistently delivers top-tier threat protection and throughput per naira, which is why it anchors security for SMBs and large enterprises alike. We supply FortiGate appliances, licences and accessories, all original new with full warranty.",
    learnMore: [
      ["FortiGate Firewalls", "fortigate"],
      ["Fortinet Switches", "switch"],
      ["FortiAP Access Points", "access point"],
      ["Fortinet Licences", "licence"],
    ],
  },
};

function genericBrandContent(name) {
  return {
    intro: `${name} builds the hardware behind dependable enterprise networks — switching, routing, security, wireless and compute engineered for continuous operation. We stock a wide range of ${name} platforms for campuses, branches, data centers and service providers.`,
    features: [
      `Genuine ${name} hardware, original new and fully tested`,
      "Enterprise-grade reliability and performance",
      "Scalable platforms from branch to data center",
      "Full ecosystem of modules, cards and accessories",
      "Backed by manufacturer warranty",
      "Free technical support from our certified engineers",
    ],
    why: `Choosing ${name} means proven technology with a clear upgrade path. Whether you are expanding an access layer, refreshing a data center or hardening your security edge, we supply ${name} equipment at competitive prices with fast delivery across Nigeria.`,
    learnMore: [
      [`${name} Switches`, "switch"],
      [`${name} Routers`, "router"],
      [`${name} Firewalls`, "firewall"],
      [`${name} Modules & Accessories`, "module"],
    ],
  };
}

export function brandContent(name) {
  return BRAND_CONTENT[name] ?? genericBrandContent(name);
}
