"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

export function ScrollToTop() {
  const [isVisible, setIsVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      // Calculate scroll progress
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      const currentScroll = window.scrollY;
      const scrollPercent = totalHeight > 0 ? (currentScroll / totalHeight) * 100 : 0;
      setProgress(scrollPercent);

      // Show button after 300px
      if (currentScroll > 300) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // For the SVG circle progress
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <button
      onClick={scrollToTop}
      aria-label="Scroll to top"
      className={`fixed bottom-8 right-8 z-50 group flex items-center justify-center transition-all duration-500 ease-in-out ${
        isVisible ? "translate-y-0 opacity-100" : "translate-y-12 opacity-0 pointer-events-none"
      }`}
    >
      {/* SVG Progress Ring */}
      <svg width="60" height="60" className="absolute -rotate-90 transform">
        {/* Background track */}
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="text-border"
        />
        {/* Progress indicator */}
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinecap="round"
          style={{
            strokeDasharray: circumference,
            strokeDashoffset: strokeDashoffset,
            transition: "stroke-dashoffset 0.1s ease-out",
          }}
        />
      </svg>

      {/* Inner Button Core */}
      <div className="relative flex h-[44px] w-[44px] items-center justify-center rounded-full bg-surface border border-border shadow-[var(--elevation-2)] transition-transform duration-300 group-hover:scale-110">
        <ArrowUp className="h-5 w-5 text-primary transition-transform duration-300 group-hover:-translate-y-1" />
      </div>
    </button>
  );
}
