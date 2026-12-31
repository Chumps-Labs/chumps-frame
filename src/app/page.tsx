import { Suspense } from "react";
import { Developers } from "@/landing/Developers";
import { Closing, Footer } from "@/landing/Footer";
import { Hero } from "@/landing/Hero";
import { Loader } from "@/landing/Loader";
import { Nav } from "@/landing/Nav";
import { Process } from "@/landing/Process";
import { Work } from "@/landing/Work";

/** Each part wakes up in a turn of its own, so the page can answer a tap in between. */
export default function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <link rel="preload" href="/fonts/film/slab.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <Loader />
      <Nav />
      <main id="main">
        <Hero />
        <Suspense>
          <Work />
        </Suspense>
        <Suspense>
          <Process />
        </Suspense>
        <Suspense>
          <Developers />
        </Suspense>
        <Suspense>
          <Closing />
        </Suspense>
      </main>
      <Suspense>
        <Footer />
      </Suspense>
    </div>
  );
}
