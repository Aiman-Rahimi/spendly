import { redirect } from "next/navigation";
import { getUser } from "@/lib/server";
import { AuthShell } from "@/components/AuthShell";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Log in" };

export default async function Login() {
  if (await getUser()) redirect("/dashboard");
  return (
    <AuthShell>
      <AuthForm mode="login" />
    </AuthShell>
  );
}
