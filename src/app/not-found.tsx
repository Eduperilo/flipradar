import Link from "next/link";
import { Logo } from "@/components/ui";
export default function NotFound() {
  return (
    <main className="standalone-state">
      <Logo />
      <p className="eyebrow">404</p>
      <h1>Esta página saiu do radar.</h1>
      <p>O endereço não existe ou foi alterado.</p>
      <Link className="button button-primary" href="/dashboard">
        Voltar ao dashboard
      </Link>
    </main>
  );
}
