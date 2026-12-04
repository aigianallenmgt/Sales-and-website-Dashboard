import fs from "node:fs";
import path from "node:path";
import Dashboard from "@/components/Dashboard";
import { COMPANIES } from "@/lib/companies";

export const dynamic = "force-dynamic";

const EXTENSIONS = ["svg", "png", "webp", "jpg", "jpeg"];

/** Returns /logos/<name>.<ext> if the file exists in /public/logos, else null (text placeholder). */
function findLogo(name: string): string | null {
  const dir = path.join(process.cwd(), "public", "logos");
  for (const ext of EXTENSIONS) {
    if (fs.existsSync(path.join(dir, `${name}.${ext}`))) return `/logos/${name}.${ext}`;
  }
  return null;
}

export default function Page() {
  const logos = {
    allen: findLogo("allen-mgt"),
    gvl: findLogo(COMPANIES.gvl.logo),
    northstar: findLogo(COMPANIES.northstar.logo),
  };
  return <Dashboard logos={logos} />;
}
