"use client";

import { motion } from "framer-motion";
import { Quote, Star } from "lucide-react";
import { SectionHeading } from "./section-heading";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
} from "@/components/ui/carousel";

const testimonials = [
  {
    quote:
      "The UI is incredibly intuitive. KeyVault nails the balance between security and usability. Managing secrets has never looked this good.",
    author: "Pratham Patel",
    role: "UI/UX Developer",
    company: null,
    rating: 5,
  },
  {
    quote:
      "KeyVault replaced our scattered .env files and Slack messages. The zero-knowledge architecture means we finally have real security, not security theater.",
    author: "Aum Tamboli",
    role: "Full Stack Developer",
    company: "TenderX",
    rating: 5,
  },
  {
    quote:
      "As a founder, I need tools that just work. KeyVault gives me peace of mind knowing our API keys are secure without adding complexity to our workflow.",
    author: "Nilay Shah",
    role: "Founder",
    company: null,
    rating: 5,
  },
  {
    quote:
      "Finally, a secrets manager that doesn't require a PhD to set up. We were up and running in under 10 minutes with the entire team.",
    author: "Manthan Kapadia",
    role: "Full Stack Developer",
    company: null,
    rating: 5,
  },
];

export function TestimonialsSection() {
  return (
    <section className="py-24 md:py-32 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/[0.02] to-transparent" />
      </div>

      <div className="container mx-auto px-4 md:px-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="mb-16"
        >
          <SectionHeading
            badge="Testimonials"
            title="Loved by"
            highlightedText="developers"
            description="See what teams are saying about KeyVault."
          />
        </motion.div>

        {/* Testimonials Carousel */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <Carousel
            opts={{
              align: "start",
              loop: true,
            }}
            className="w-full"
          >
            <CarouselContent className="-ml-4">
              {testimonials.map((testimonial, i) => (
                <CarouselItem key={i} className="pl-4 basis-full md:basis-1/2">
                  <div className="h-full p-4 sm:p-6 rounded-2xl border border-border/50 bg-card/50 backdrop-blur-sm hover:border-primary/20 transition-colors">
                    {/* Quote Icon */}
                    <div className="flex items-center justify-between mb-4">
                      <Quote className="h-8 w-8 text-primary/30" />
                      <div className="flex gap-0.5">
                        {[...Array(testimonial.rating)].map((_, j) => (
                          <Star key={j} className="h-4 w-4 fill-primary text-primary" />
                        ))}
                      </div>
                    </div>

                    {/* Quote */}
                    <blockquote className="text-sm md:text-base leading-relaxed mb-6">
                      &ldquo;{testimonial.quote}&rdquo;
                    </blockquote>

                    {/* Author */}
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-gradient-to-br from-primary/60 to-primary/40 flex items-center justify-center text-primary-foreground font-medium text-sm">
                        {testimonial.author
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{testimonial.author}</p>
                        <p className="text-xs text-muted-foreground">
                          {testimonial.role}{testimonial.company ? ` at ${testimonial.company}` : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <div className="flex justify-center gap-2 mt-8">
              <CarouselPrevious className="relative inset-0 translate-x-0 translate-y-0" />
              <CarouselNext className="relative inset-0 translate-x-0 translate-y-0" />
            </div>
          </Carousel>
        </motion.div>
      </div>
    </section>
  );
}
