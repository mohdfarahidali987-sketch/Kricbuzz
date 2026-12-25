import { AuthForm } from "@/components/AuthForm";
import { Layout } from "@/components/Layout";

export default function LoginPage() {
  return (
    <Layout title="Log in — Krikbuzz Live">
      <AuthForm mode="login" />
    </Layout>
  );
}
