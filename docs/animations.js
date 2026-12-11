(() => {
  if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  // Top scroll progress bar
  const progressBar = document.querySelector(".scroll-progress");
  if (progressBar) {
    gsap.to(progressBar, {
      scaleX: 1,
      ease: "none",
      scrollTrigger: {
        trigger: document.body,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.15,
      },
    });
  }

  // Hero cinematic entrance + gentle logo float
  const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
  heroTl
    .from(".hero-logo", { y: 28, opacity: 0, scale: 0.86, duration: 0.75 })
    .from(".hero-title", { y: 34, opacity: 0, duration: 0.75 }, "-=0.35")
    .from(".hero-desc", { y: 22, opacity: 0, duration: 0.55 }, "-=0.4")
    .from(
      ".hero-cta",
      { y: 18, opacity: 0, stagger: 0.1, duration: 0.5, clearProps: "transform" },
      "-=0.35"
    )
    .from(
      ".hero-metric",
      { y: 20, opacity: 0, scale: 0.94, stagger: 0.08, duration: 0.5 },
      "-=0.3"
    );

  gsap.to(".hero-logo", {
    y: -8,
    duration: 2.6,
    repeat: -1,
    yoyo: true,
    ease: "sine.inOut",
  });

  // Animated counters for hero metrics
  document.querySelectorAll(".hero-metric strong[data-count]").forEach((el) => {
    const target = Number(el.getAttribute("data-count") || "0");
    const counter = { val: 0 };
    gsap.to(counter, {
      val: target,
      duration: 1.4,
      delay: 0.45,
      ease: "power2.out",
      onUpdate: () => {
        const prefix = el.getAttribute("data-prefix") || "";
        const suffix = el.getAttribute("data-suffix") || "";
        el.textContent = `${prefix}${Math.round(counter.val)}${suffix}`;
      },
    });
  });

  // Per-section 100dvh content animations
  document.querySelectorAll(".showcase-section").forEach((section) => {
    const eyebrow = section.querySelector(".eyebrow");
    const heading = section.querySelector("h2");
    const lead = section.querySelector(".lead");
    const listItems = section.querySelectorAll(".feature-list li");
    const chips = section.querySelectorAll(".chip");
    const bentoCards = section.querySelectorAll(".bento-card");
    const media = section.querySelector(".reveal-media");
    const cfgCard = section.querySelector(".cfg-card");

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: "top 68%",
        once: true,
      },
      defaults: { ease: "power3.out" },
    });

    if (eyebrow) tl.from(eyebrow, { x: -18, opacity: 0, duration: 0.45 });
    if (heading) tl.from(heading, { y: 30, opacity: 0, duration: 0.65 }, "-=0.25");
    if (lead) tl.from(lead, { y: 20, opacity: 0, duration: 0.55 }, "-=0.35");

    if (chips.length) {
      tl.from(
        chips,
        {
          scale: 0.82,
          y: 16,
          opacity: 0,
          stagger: 0.08,
          duration: 0.5,
          ease: "back.out(1.7)",
        },
        "-=0.3"
      );
    }

    if (listItems.length) {
      tl.from(
        listItems,
        {
          x: -24,
          opacity: 0,
          stagger: 0.11,
          duration: 0.55,
        },
        "-=0.25"
      );
    }

    if (bentoCards.length) {
      tl.from(
        bentoCards,
        {
          y: 28,
          opacity: 0,
          scale: 0.96,
          stagger: 0.08,
          duration: 0.55,
          clearProps: "transform",
        },
        "-=0.25"
      );
    }

    if (cfgCard) {
      tl.from(cfgCard, { y: 40, opacity: 0, scale: 0.96, duration: 0.8 }, 0);
      const codeEl = cfgCard.querySelector(".cfg-code");
      if (codeEl) {
        tl.from(codeEl, { scale: 0.94, opacity: 0, duration: 0.55 }, "-=0.35");
      }
    }

    if (media) {
      tl.from(
        media,
        {
          y: 44,
          opacity: 0,
          scale: 0.94,
          rotateY: section.querySelector(".reverse") ? -6 : 6,
          duration: 0.85,
        },
        0.1
      );

      // Subtle 3D tilt on hover
      const rotX = gsap.quickTo(media, "rotateX", { duration: 0.35, ease: "power2.out" });
      const rotY = gsap.quickTo(media, "rotateY", { duration: 0.35, ease: "power2.out" });

      media.addEventListener("pointermove", (e) => {
        const r = media.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        rotX(-ny * 6);
        rotY(nx * 8);
      });
      media.addEventListener("pointerleave", () => {
        rotX(0);
        rotY(0);
      });
    }
  });

  // Floating navbar scrolled state
  const topbar = document.getElementById("topbar");
  if (topbar) {
    const syncTopbar = () => {
      topbar.classList.toggle("scrolled", window.scrollY > 24);
    };
    syncTopbar();
    window.addEventListener("scroll", syncTopbar, { passive: true });
  }

  // Active dot & navbar link indicator for each 100dvh section
  const dots = Array.from(document.querySelectorAll(".rail-dot"));
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const sections = Array.from(document.querySelectorAll("main > section"));

  sections.forEach((sec, idx) => {
    ScrollTrigger.create({
      trigger: sec,
      start: "top center",
      end: "bottom center",
      onEnter: () => setActiveSection(idx, sec.id),
      onEnterBack: () => setActiveSection(idx, sec.id),
    });
  });

  function setActiveSection(activeIdx, sectionId) {
    dots.forEach((dot, i) => {
      dot.classList.toggle("active", i === activeIdx);
    });
    navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.section === sectionId);
    });
  }

  // Copy CFG1 demo button
  const copyBtn = document.getElementById("copy-cfg-btn");
  const cfgSample = document.getElementById("cfg-sample");
  if (copyBtn && cfgSample) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(cfgSample.textContent.trim());
        copyBtn.textContent = window.laikaI18n ? window.laikaI18n.t("s4.copied") : "Copied ✓";
        setTimeout(() => {
          copyBtn.textContent = window.laikaI18n ? window.laikaI18n.t("s4.copy") : "Copy sample";
        }, 1800);
      } catch {
        // ignore clipboard permission errors
      }
    });
  }
})();
