import Modules from "../../components/modules";
import Account from "../../components/account";
import Studio from "../../components/studio";
import { notFound } from "next/navigation";
import Link from "next/link";
import { routes } from "../../components/routes";
import Dashboard from "../../components/dashboard";
import { Button } from "../../components/ui/button";
export const generateStaticParams = () =>
  routes.map(({ slug }) => ({ section: slug }));
export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const route = routes.find((r) => r.slug === section);
  if (!route) notFound();
  if (
    ["stylist", "shopping", "analytics", "calendar", "revival"].includes(
      section,
    )
  )
    return <Modules section={section} />;
  if (section === "settings" || section === "login")
    return <Account settings={section === "settings"} />;
  if (section === "studio") return <Studio />;
  if (section === "dashboard" || section === "wardrobe")
    return <Dashboard wardrobe={section === "wardrobe"} />;
  return (
    <section className="space-y-6 py-12 max-w-lg">
      <route.icon size={32} />
      <p className="label">Coming soon</p>
      <h1>{route.name}</h1>
      <p>{route.description}</p>
      <Button asChild>
        <Link href="/">Back to dashboard</Link>
      </Button>
    </section>
  );
}
