import { existsSync } from "node:fs";
import path from "node:path";
import { Developers } from "@/landing/Developers";
import { Closing, Footer } from "@/landing/Footer";
import { Hero } from "@/landing/Hero";
import { Loader, LOADER_SCRIPT } from "@/landing/Loader";
import { Nav } from "@/landing/Nav";
import { ProcessDemo } from "@/landing/ProcessDemo";
import { Work } from "@/landing/Work";

/** Put the finished film at public/assets/brand-film.mp4 and it replaces the live recut. */
const BRAND_FILM_FILE = "/assets/brand-film.mp4";

export default function LandingPage() {
  const file = existsSync(path.join(process.cwd(), "public", BRAND_FILM_FILE)) ? BRAND_FILM_FILE : undefined;
  return (
    <div className="overflow-x-clip">
      <script dangerouslySetInnerHTML={{ __html: LOADER_SCRIPT }} />
      <Loader />
      <Nav />
      <main id="main">
        <Hero file={file} />
        <Work file={file} />
        <ProcessDemo />
        <Developers />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}
