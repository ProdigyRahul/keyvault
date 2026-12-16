import { SectionHeading } from "./section-heading";

const testimonials = [
  {
    quote:
      "KeyVault replaced our scattered .env files and Slack messages. The zero-knowledge architecture means we finally have real security, not security theater.",
    author: "Aum Tamboli",
    role: "Full Stack Developer, TenderX",
  },
  {
    quote:
      "Finally, a secrets manager that doesn't require a PhD to set up. We were up and running in under 10 minutes with the entire team.",
    author: "Manthan Kapadia",
    role: "Full Stack Developer",
  },
  {
    quote:
      "The UI is incredibly intuitive. KeyVault nails the balance between security and usability. Managing secrets has never looked this good.",
    author: "Pratham Patel",
    role: "UI/UX Developer",
  },
  {
    quote:
      "As a founder, I need tools that just work. KeyVault gives me peace of mind knowing our API keys are secure without adding complexity to our workflow.",
    author: "Nilay Shah",
    role: "Founder",
  },
];

export function TestimonialsSection() {
  return (
    <section className="px-3 pt-28 md:px-6 md:pt-40">
      <div className="mx-auto max-w-[1280px]">
        <SectionHeading title="From people who moved in early" />
        <ul className="mt-10 grid gap-x-16 px-1 md:mt-14 md:grid-cols-2 md:px-0">
          {testimonials.map((testimonial) => (
            <li
              key={testimonial.author}
              className="border-t border-border py-8 md:py-10"
            >
              <figure className="flex h-full flex-col">
                <blockquote className="text-[19px] leading-relaxed text-pretty">
                  {testimonial.quote}
                </blockquote>
                <figcaption className="mt-auto pt-6 text-[15px]">
                  <span className="font-medium">{testimonial.author}</span>
                  <span className="block text-muted-foreground">
                    {testimonial.role}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
