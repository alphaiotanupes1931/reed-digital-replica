import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TypedHeader from "@/components/TypedHeader";
import ScrollReveal from "@/components/ScrollReveal";
import PageTransition from "@/components/PageTransition";

const faqs = [
  {
    question: "How long does it take?",
    answer: "Websites: 4-6 weeks. Apps: 3-6 months.",
  },
  {
    question: "How much does it cost?",
    answer: "Websites and apps start at $700. Monthly plans start at $300. Always a fixed quote up front.",
  },
  {
    question: "Do you work with government?",
    answer: "Reed Digital Group LLC is a Maryland eMMA Vendor serving Government & Municipal organizations. UEI: FKE5QWJJFD87. CAGE: 22AX0.",
  },
  {
    question: "What do you build with?",
    answer: "We use modern, reliable technologies selected around your project requirements.",
  },
  {
    question: "Do you keep helping after launch?",
    answer: "Yes. Post-launch support is included for 30 days, with optional monthly maintenance plans thereafter.",
  },
  {
    question: "Do you sign NDAs?",
    answer: "Yes. We can execute a nondisclosure agreement before project discussions.",
  },
];

const FAQPage = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <PageTransition>
      <div className="marketing-site min-h-screen bg-background">
        <Header />
        <main className="pt-32 pb-24">
          <div className="container">
            <div className="max-w-2xl mx-auto">
              {/* Header */}
              <ScrollReveal>
                <div className="text-center mb-16">
                  <span className="section-label">FAQ</span>
                  <TypedHeader text="Questions" className="mt-4 mb-6" />
                </div>
              </ScrollReveal>

              {/* FAQs */}
              <div>
                {faqs.map((faq, index) => (
                  <div key={index} className="border-b border-border">
                    <button
                      className="w-full py-5 text-left flex items-center justify-between gap-4"
                      onClick={() => setOpenIndex(openIndex === index ? null : index)}
                    >
                      <span className="text-sm font-medium">{faq.question}</span>
                      <motion.span 
                        className="text-muted-foreground text-lg"
                        animate={{ rotate: openIndex === index ? 45 : 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        +
                      </motion.span>
                    </button>
                    <AnimatePresence>
                      {openIndex === index && (
                        <motion.p
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="text-sm text-muted-foreground pb-5 overflow-hidden"
                        >
                          {faq.answer}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>

              {/* CTA */}
              <ScrollReveal delay={0.2}>
                <div className="text-center mt-16">
                  <p className="text-sm text-muted-foreground mb-4">
                    Have another question?
                  </p>
                  <Link 
                    to="/contact" 
                    className="inline-block border border-foreground rounded-full px-8 py-3 text-sm font-medium hover:bg-foreground hover:text-background transition-colors"
                  >
                    Contact Us
                  </Link>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    </PageTransition>
  );
};

export default FAQPage;