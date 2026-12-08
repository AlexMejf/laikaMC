(() => {
  if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  // Hero cinematic entrance
  const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
  heroTl
    .from(".hero-logo", { y: 24, opacity: 0, scale: 0.9, duration: 0.7 })
    .from(".hero-pill", { y: 18, opacity: 0, duration: 0.5 }, "-=0.35")
    .from(".hero-title", { y: 28, opacity: 0, duration: 0.7 }, "-=0.3")
    .from(".hero-desc", { y: 20, opacity: 0, duration: 0.55 }, "-=0.4")
    .from(".hero-cta", { y: 18, opacity: 0, stagger: 0.1, duration: 0.5 }, "-=0.35")
    .from(".hero-metric", { y: 16, opacity: 0, stagger: 0.08, duration: 0.45 }, "-=0.3");

  // Scroll-triggered reveals per 100dvh section
  document.querySelectorAll(".showcase-section").forEach((section) => {
    const copy = section.querySelectorAll(".reveal-copy");
    const media = section.querySelector(".reveal-media");

    if (copy.length) {
      gsap.from(copy, {
        y: 32,
        opacity: 0,
        stagger: 0.1,
        duration: 0.75,
        ease: "power3.out",
        scrollTrigger: {
          trigger: section,
          start: "top 68%",
          once: true,
        },
      });
    }

    if (media) {
      gsap.from(media, {
        y: 44,
        opacity: 0,
        scale: 0.96,
        duration: 0.85,
        ease: "power3.out",
        scrollTrigger: {
          trigger: section,
          start: "top 72%",
          once: true,
        },
      });

      const img = media.querySelector("img");
      if (img) {
        gsap.to(img, {
          yPercent: -6,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        });
      }
    }
  });

  // Active dot indicator for each 100dvh section
  const dots = Array.from(document.querySelectorAll(".rail-dot"));
  const sections = Array.from(document.querySelectorAll("main > section"));

  sections.forEach((sec, idx) => {
    ScrollTrigger.create({
      trigger: sec,
      start: "top center",
      end: "bottom center",
      onEnter: () => setActiveDot(idx),
      onEnterBack: () => setActiveDot(idx),
    });
  });

  function setActiveDot(activeIdx) {
    dots.forEach((dot, i) => {
      dot.classList.toggle("active", i === activeIdx);
    });
  }

  // Copy CFG1 demo button
  const copyBtn = document.getElementById("copy-cfg-btn");
  const cfgSample = document.getElementById("cfg-sample");
  if (copyBtn && cfgSample) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(cfgSample.textContent.trim());
        const prev = copyBtn.textContent;
        copyBtn.textContent = "Copiado ✓";
        setTimeout(() => {
          copyBtn.textContent = prev;
        }, 1800);
      } catch {
        // ignore clipboard permission errors
      }
    });
  }
})();
