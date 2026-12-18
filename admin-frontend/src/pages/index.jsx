import dynamic from "next/dynamic";

const Admin = dynamic(() => import("../App.jsx"), { ssr: false });

export default function AdminPage() {
  return <Admin />;
}
