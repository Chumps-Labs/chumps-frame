import { Developers } from "@/landing/Developers";
import { Closing, Footer } from "@/landing/Footer";
import { Hero } from "@/landing/Hero";
import { Loader } from "@/landing/Loader";
import { Nav } from "@/landing/Nav";
import { ProcessDemo } from "@/landing/ProcessDemo";
import { Work } from "@/landing/Work";

export default function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <link rel="preload" href="/fonts/film/slab.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <Loader />
      <Nav />
      <main id="main">
        <Hero />
        <Work />
        <ProcessDemo />
        <Developers />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}
