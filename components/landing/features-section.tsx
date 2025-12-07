"use client";

import { motion } from "framer-motion";
import {
  Shield,
  Layers,
  ClipboardList,
  FileUp,
  Terminal,
  Lock,
  Key,
  Fingerprint,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { SectionHeading } from "./section-heading";
import { cn } from "@/lib/utils";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" as const },
  },
};

export function FeaturesSection() {
  return (
    <section id="features" className="py-24 md:py-32 relative">
      {/* Background */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-linear-to-b from-transparent via-primary/2 to-transparent" />
      </div>

      <div className="container mx-auto px-4 md:px-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
        >
          <SectionHeading
            badge="Features"
            title="Everything you need for"
            highlightedText="secure secrets"
            description="Built from the ground up with security and developer experience in mind."
            className="mb-16"
          />
        </motion.div>

        {/* Bento Grid */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
          className="relative"
        >
          <div className="relative z-10 grid grid-cols-6 gap-4">
            {/* Zero Knowledge - Large stat card */}
            <motion.div variants={itemVariants} className="col-span-full lg:col-span-2">
              <Card className="relative flex overflow-hidden h-full border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="relative m-auto size-fit py-8">
                  <div className="relative flex h-24 w-56 items-center">
                    {/* Decorative swoosh */}
                    <svg className="text-primary/20 absolute inset-0 size-full" viewBox="0 0 254 104" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M112.891 97.7022C140.366 97.0802 171.004 94.6715 201.087 87.5116C210.43 85.2881 219.615 82.6412 228.284 78.2473C232.198 76.3179 235.905 73.9942 239.348 71.3124C241.85 69.2557 243.954 66.7571 245.555 63.9408C249.34 57.3235 248.281 50.5341 242.498 45.6109C239.033 42.7237 235.228 40.2703 231.169 38.3054C219.443 32.7209 207.141 28.4382 194.482 25.534C184.013 23.1927 173.358 21.7755 162.64 21.2989C161.376 21.3512 160.113 21.181 158.908 20.796C158.034 20.399 156.857 19.1682 156.962 18.4535C157.115 17.8927 157.381 17.3689 157.743 16.9139C158.104 16.4588 158.555 16.0821 159.067 15.8066C160.14 15.4683 161.274 15.3733 162.389 15.5286C179.805 15.3566 196.626 18.8373 212.998 24.462C220.978 27.2494 228.798 30.4747 236.423 34.1232C240.476 36.1159 244.202 38.7131 247.474 41.8258C254.342 48.2578 255.745 56.9397 251.841 65.4892C249.793 69.8582 246.736 73.6777 242.921 76.6327C236.224 82.0192 228.522 85.4602 220.502 88.2924C205.017 93.7847 188.964 96.9081 172.738 99.2109C153.442 101.949 133.993 103.478 114.506 103.79C91.1468 104.161 67.9334 102.97 45.1169 97.5831C36.0094 95.5616 27.2626 92.1655 19.1771 87.5116C13.839 84.5746 9.1557 80.5802 5.41318 75.7725C-0.54238 67.7259 -1.13794 59.1763 3.25594 50.2827C5.82447 45.3918 9.29572 41.0315 13.4863 37.4319C24.2989 27.5721 37.0438 20.9681 50.5431 15.7272C68.1451 8.8849 86.4883 5.1395 105.175 2.83669C129.045 0.0992292 153.151 0.134761 177.013 2.94256C197.672 5.23215 218.04 9.01724 237.588 16.3889C240.089 17.3418 242.498 18.5197 244.933 19.6446C246.627 20.4387 247.725 21.6695 246.997 23.615C246.455 25.1105 244.814 25.5605 242.63 24.5811C230.322 18.9961 217.233 16.1904 204.117 13.4376C188.761 10.3438 173.2 8.36665 157.558 7.52174C129.914 5.70776 102.154 8.06792 75.2124 14.5228C60.6177 17.8788 46.5758 23.2977 33.5102 30.6161C26.6595 34.3329 20.4123 39.0673 14.9818 44.658C12.9433 46.8071 11.1336 49.1622 9.58207 51.6855C4.87056 59.5336 5.61172 67.2494 11.9246 73.7608C15.2064 77.0494 18.8775 79.925 22.8564 82.3236C31.6176 87.7101 41.3848 90.5291 51.3902 92.5804C70.6068 96.5773 90.0219 97.7419 112.891 97.7022Z"
                        fill="currentColor"
                      />
                    </svg>
                    <span className="mx-auto block w-fit text-3xl sm:text-4xl md:text-5xl font-bold text-foreground">100%</span>
                  </div>
                  <h2 className="mt-6 text-center text-2xl font-semibold">Zero Knowledge</h2>
                  <p className="mt-2 text-center text-sm text-muted-foreground">We never see your secrets</p>
                </CardContent>
              </Card>
            </motion.div>

            {/* Secure by default - Fingerprint card */}
            <motion.div variants={itemVariants} className="col-span-full sm:col-span-3 lg:col-span-2">
              <Card className="relative overflow-hidden h-full border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="py-8">
                  <div className="relative mx-auto flex aspect-square size-32 rounded-full border border-border/50 before:absolute before:-inset-2 before:rounded-full before:border before:border-border/30">
                    <Fingerprint className="m-auto size-16 text-primary" strokeWidth={1} />
                    {/* Animated ring */}
                    <div className="absolute inset-0 rounded-full border-2 border-primary/20 animate-ping opacity-20" />
                  </div>
                  <div className="relative z-10 mt-6 space-y-2 text-center">
                    <h2 className="text-lg font-semibold">AES-256-GCM</h2>
                    <p className="text-sm text-muted-foreground">Military-grade encryption for all your secrets</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Team Collaboration - Stats card */}
            <motion.div variants={itemVariants} className="col-span-full sm:col-span-3 lg:col-span-2">
              <Card className="relative overflow-hidden h-full border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="py-8">
                  <div className="pt-2 lg:px-4">
                    {/* Mini chart visualization */}
                    <svg className="w-full text-muted-foreground" viewBox="0 0 386 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <rect width="386" height="80" rx="8" className="fill-muted/30" />
                      <g clipPath="url(#clip_team)">
                        <circle className="fill-muted-foreground/50" cx="29" cy="29" r="12" />
                        <path d="M29 24V34" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M34 29L29 34L24 29" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <text x="55" y="33" className="fill-muted-foreground text-xs" style={{ fontSize: '11px' }}>Team access synced</text>
                        <text x="260" y="33" className="fill-muted-foreground text-xs" style={{ fontSize: '11px' }}>3.2k members</text>
                      </g>
                      <path
                        className="stroke-primary"
                        d="M3 65C3 65 40 50 80 52C120 54 160 45 200 48C240 51 280 40 320 42C360 44 383 55 383 55"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <defs>
                        <clipPath id="clip_team">
                          <rect width="358" height="40" fill="white" transform="translate(14 10)" />
                        </clipPath>
                      </defs>
                    </svg>
                  </div>
                  <div className="relative z-10 mt-8 space-y-2 text-center">
                    <h2 className="text-lg font-semibold">Team Collaboration</h2>
                    <p className="text-sm text-muted-foreground">Share secrets securely with role-based access</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Environment Management - Wide card with visual */}
            <motion.div variants={itemVariants} className="col-span-full lg:col-span-3">
              <Card className="relative overflow-hidden border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="grid py-8 sm:grid-cols-2 gap-6">
                  <div className="relative z-10 flex flex-col justify-between space-y-6">
                    <div className="relative flex aspect-square size-12 rounded-full border border-border/50 before:absolute before:-inset-2 before:rounded-full before:border before:border-border/30">
                      <Layers className="m-auto size-5 text-primary" strokeWidth={1.5} />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-lg font-semibold">Environment Management</h2>
                      <p className="text-sm text-muted-foreground">Organize by dev, staging, and production. Each environment stays isolated.</p>
                    </div>
                  </div>
                  <div className="rounded-tl-xl relative -mb-8 -mr-6 mt-2 h-fit border-l border-t border-border/50 p-4 sm:ml-4">
                    <div className="absolute left-3 top-2 flex gap-1">
                      <span className="block size-2 rounded-full bg-red-400/80"></span>
                      <span className="block size-2 rounded-full bg-yellow-400/80"></span>
                      <span className="block size-2 rounded-full bg-green-400/80"></span>
                    </div>
                    {/* Environment visualization */}
                    <div className="mt-4 space-y-2">
                      {['development', 'staging', 'production'].map((env, i) => (
                        <div key={env} className="flex items-center gap-2 text-xs">
                          <div className={cn(
                            "size-2 rounded-full",
                            i === 0 && "bg-blue-500",
                            i === 1 && "bg-yellow-500",
                            i === 2 && "bg-green-500"
                          )} />
                          <span className="text-muted-foreground font-mono">{env}</span>
                          <div className="flex-1 h-px bg-border/50" />
                          <span className="text-muted-foreground/60">{12 + i * 8} secrets</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Audit Logs - Wide card with user avatars */}
            <motion.div variants={itemVariants} className="col-span-full lg:col-span-3">
              <Card className="relative overflow-hidden border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="grid h-full py-8 sm:grid-cols-2 gap-6">
                  <div className="relative z-10 flex flex-col justify-between space-y-6">
                    <div className="relative flex aspect-square size-12 rounded-full border border-border/50 before:absolute before:-inset-2 before:rounded-full before:border before:border-border/30">
                      <ClipboardList className="m-auto size-5 text-primary" strokeWidth={1.5} />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-lg font-semibold">Complete Audit Trail</h2>
                      <p className="text-sm text-muted-foreground">Track every access and modification. Know who viewed what and when.</p>
                    </div>
                  </div>
                  <div className="before:bg-border/50 relative mt-2 before:absolute before:inset-0 before:mx-auto before:w-px sm:-my-8 sm:-mr-6">
                    <div className="relative flex h-full flex-col justify-center space-y-4 py-4">
                      {[
                        { name: "Alice", action: "viewed", time: "2m ago" },
                        { name: "Bob", action: "updated", time: "1h ago" },
                        { name: "Carol", action: "created", time: "3h ago" },
                      ].map((log, i) => (
                        <div key={i} className={cn(
                          "relative flex items-center gap-2",
                          i % 2 === 0 ? "w-[calc(50%+1rem)] justify-end" : "ml-[calc(50%-1rem)]"
                        )}>
                          {i % 2 === 0 ? (
                            <>
                              <span className="block h-fit rounded-md border border-border/50 bg-card px-2 py-1 text-xs shadow-sm">
                                <span className="text-muted-foreground">{log.name}</span>
                                <span className="text-primary mx-1">{log.action}</span>
                                <span className="text-muted-foreground/60">{log.time}</span>
                              </span>
                              <div className="size-6 rounded-full bg-primary/20 ring-2 ring-background flex items-center justify-center">
                                <span className="text-[10px] font-medium text-primary">{log.name[0]}</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="size-6 rounded-full bg-primary/20 ring-2 ring-background flex items-center justify-center">
                                <span className="text-[10px] font-medium text-primary">{log.name[0]}</span>
                              </div>
                              <span className="block h-fit rounded-md border border-border/50 bg-card px-2 py-1 text-xs shadow-sm">
                                <span className="text-muted-foreground">{log.name}</span>
                                <span className="text-primary mx-1">{log.action}</span>
                                <span className="text-muted-foreground/60">{log.time}</span>
                              </span>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* .env Import - Small card */}
            <motion.div variants={itemVariants} className="col-span-full sm:col-span-3 lg:col-span-2">
              <Card className="relative overflow-hidden h-full border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="py-8 flex flex-col items-center justify-center h-full">
                  <div className="relative flex aspect-square size-14 rounded-xl border border-border/50 bg-primary/5 items-center justify-center mb-4">
                    <FileUp className="size-7 text-primary" strokeWidth={1.5} />
                  </div>
                  <h2 className="text-lg font-semibold text-center">.env Import</h2>
                  <p className="mt-2 text-sm text-muted-foreground text-center">Bulk import from existing files</p>
                  {/* Code snippet preview */}
                  <div className="mt-4 w-full max-w-[200px] rounded-lg bg-muted/50 p-3 font-mono text-[10px] text-muted-foreground">
                    <div>API_KEY=sk_live_...</div>
                    <div>DB_URL=postgres://...</div>
                    <div className="text-primary">+ 12 more imported</div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* CLI & SDK - Small card */}
            <motion.div variants={itemVariants} className="col-span-full sm:col-span-3 lg:col-span-2">
              <Card className="relative overflow-hidden h-full border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="py-8 flex flex-col items-center justify-center h-full">
                  <div className="absolute top-4 right-4">
                    <span className="text-[10px] font-medium px-2 py-1 rounded-full bg-primary/10 text-primary">
                      Coming Soon
                    </span>
                  </div>
                  <div className="relative flex aspect-square size-14 rounded-xl border border-border/50 bg-primary/5 items-center justify-center mb-4">
                    <Terminal className="size-7 text-primary" strokeWidth={1.5} />
                  </div>
                  <h2 className="text-lg font-semibold text-center">CLI & SDKs</h2>
                  <p className="mt-2 text-sm text-muted-foreground text-center">Rust CLI, Node.js, Python, Go</p>
                  {/* Terminal preview */}
                  <div className="mt-4 w-full max-w-[200px] rounded-lg bg-muted/50 p-3 font-mono text-[10px] text-muted-foreground">
                    <div className="text-primary">$ keyvault pull</div>
                    <div>Fetching secrets...</div>
                    <div className="text-green-500">28 secrets synced</div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* 3-Layer Security - Large stat card */}
            <motion.div variants={itemVariants} className="col-span-full lg:col-span-2">
              <Card className="relative flex overflow-hidden h-full border-border/50 hover:border-primary/30 transition-colors">
                <CardContent className="py-8 w-full">
                  <div className="flex flex-col h-full justify-between">
                    <div className="space-y-4">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                        <Lock className="h-3 w-3" />
                        3-Layer Security
                      </div>
                      <h2 className="text-lg font-semibold">Hierarchical Keys</h2>
                    </div>
                    {/* Key hierarchy visualization */}
                    <div className="mt-6 space-y-2">
                      {[
                        { icon: Key, label: "Master Password", color: "text-yellow-500" },
                        { icon: Lock, label: "Personal Vault", color: "text-blue-500" },
                        { icon: Shield, label: "Project Keys", color: "text-green-500" },
                      ].map((item, i) => (
                        <div key={item.label} className="flex items-center gap-3">
                          <div className={cn("size-8 rounded-lg bg-muted/50 flex items-center justify-center", item.color)}>
                            <item.icon className="size-4" />
                          </div>
                          <span className="text-xs text-muted-foreground">{item.label}</span>
                          {i < 2 && (
                            <svg className="size-4 text-muted-foreground/50 ml-auto" viewBox="0 0 20 20" fill="none">
                              <path d="M10 4v12m0 0l4-4m-4 4l-4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
