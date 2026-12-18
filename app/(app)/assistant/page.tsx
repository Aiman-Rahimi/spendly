import { getApp } from "@/lib/server-data";
import { Assistant } from "@/components/Assistant";

export const metadata = { title: "Ask Spendly" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await getApp();
  const { q } = await searchParams;
  return <Assistant name={user.name.split(/\s+/)[0]} initial={q?.slice(0, 300) ?? ""} />;
}
