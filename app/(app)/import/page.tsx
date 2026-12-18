import { ImportView } from "@/components/ImportView";

export const metadata = { title: "Import" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <ImportView initialTab={tab === "paste" || tab === "csv" ? tab : "receipt"} />;
}
