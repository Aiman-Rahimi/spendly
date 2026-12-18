import { redirect } from "next/navigation";
import { getUser } from "@/lib/server";
import { AuthShell } from "@/components/AuthShell";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Create account" };

export default async function Register() {
  if (await getUser()) redirect("/dashboard");
  return (
    <AuthShell>
      <AuthForm mode="register" />
    </AuthShell>
  );
}
