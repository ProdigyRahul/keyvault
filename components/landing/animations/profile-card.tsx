"use client";

import React, { useRef, useEffect, useState } from "react";
import Image from "next/image";
import { gsap } from "gsap";

interface ProfileCardProps {
  name: string;
  title: string;
  handle?: string;
  status?: string;
  contactText?: string;
  avatarUrl: string;
  showUserInfo?: boolean;
  enableTilt?: boolean;
  enableMobileTilt?: boolean;
  onContactClick?: () => void;
  className?: string;
}

const ProfileCard: React.FC<ProfileCardProps> = ({
  name,
  title,
  handle,
  status = "Online",
  contactText = "Contact",
  avatarUrl,
  showUserInfo = true,
  enableTilt = true,
  enableMobileTilt = false,
  onContactClick,
  className = "",
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const shouldEnableTilt = enableTilt && (!isMobile || enableMobileTilt);
    if (!shouldEnableTilt) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = (y - centerY) / 10;
      const rotateY = (centerX - x) / 10;

      gsap.to(card, {
        rotateX: rotateX,
        rotateY: rotateY,
        duration: 0.3,
        ease: "power2.out",
        transformPerspective: 1000,
      });
    };

    const handleMouseLeave = () => {
      gsap.to(card, {
        rotateX: 0,
        rotateY: 0,
        duration: 0.5,
        ease: "power2.out",
      });
    };

    card.addEventListener("mousemove", handleMouseMove);
    card.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      card.removeEventListener("mousemove", handleMouseMove);
      card.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [enableTilt, enableMobileTilt, isMobile]);

  return (
    <div
      ref={cardRef}
      className={`relative w-full max-w-sm rounded-2xl border border-border/50 bg-card/80 backdrop-blur-xl p-6 shadow-2xl ${className}`}
      style={{ transformStyle: "preserve-3d" }}
    >
      {/* Glow effect */}
      <div className="absolute -inset-0.5 bg-gradient-to-r from-primary/20 via-transparent to-primary/20 rounded-2xl blur-xl opacity-50" />

      <div className="relative">
        {/* Avatar */}
        <div className="flex justify-center mb-4">
          <div className="relative">
            <div className="absolute -inset-1 bg-primary/30 rounded-full blur-md" />
            <Image
              src={avatarUrl}
              alt={name}
              width={96}
              height={96}
              unoptimized
              className="relative h-24 w-24 rounded-full object-cover border-2 border-primary/30"
            />
            {status && (
              <div className="absolute bottom-1 right-1 h-4 w-4 rounded-full bg-green-500 border-2 border-background" />
            )}
          </div>
        </div>

        {/* Info */}
        {showUserInfo && (
          <div className="text-center">
            <h3 className="text-xl font-semibold">{name}</h3>
            <p className="text-sm text-primary mt-1">{title}</p>
            {handle && (
              <p className="text-sm text-primary mt-1">@{handle}</p>
            )}
          </div>
        )}

        {/* Status */}
        {status && (
          <div className="flex justify-center mt-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm">
              <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              {status}
            </span>
          </div>
        )}

        {/* Contact button */}
        {onContactClick && (
          <button
            onClick={onContactClick}
            className="mt-4 w-full py-2 px-4 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors"
          >
            {contactText}
          </button>
        )}
      </div>
    </div>
  );
};

export default ProfileCard;
