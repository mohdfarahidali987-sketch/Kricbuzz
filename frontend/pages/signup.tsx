import { AuthForm } from "@/components/AuthForm";
import { Layout } from "@/components/Layout";

export default function SignupPage() {
  return (
    <Layout title="Sign up — Krikbuzz Live">
      <AuthForm mode="signup" />
    </Layout>
  );
}
