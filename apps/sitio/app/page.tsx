import Navbar from "@/components/ui/navbar";
import Hero from "@/components/ui/hero";
import ServiceDemosSection from "@/components/ui/service-demos-section";
import ServicesSection from "@/components/ui/services-section";
import ProcessSection from "@/components/ui/process-section";
import CtaSection from "@/components/ui/cta-section";
import Footer from "@/components/ui/footer";

export default function Home() {
  return (
    <main className="bg-background">
      <Navbar />
      <Hero />
      <ServicesSection />
      <ServiceDemosSection />
      <ProcessSection />
      <CtaSection />
      <Footer />
    </main>
  );
}
