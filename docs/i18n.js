(() => {
  const STORAGE_KEY = "laika-docs-lang";

  const TRANSLATIONS = {
    en: {
      "meta.title": "LaikaMC — by AexStudio",
      "meta.description":
        "LaikaMC by AexStudio: a minimalist, lightweight (~14 MB) launcher for Minecraft Java Edition and Rust Edition (Horizon), built with Rust and Tauri v2.",
      "nav.interface": "Interface",
      "nav.engines": "Engines",
      "nav.explore": "Explore",
      "nav.cfg1": "CFG1",
      "nav.download": "Download",
      "rail.home": "Home",
      "rail.interface": "Interface",
      "rail.engines": "Engines",
      "rail.explore": "Explore & Skins",
      "rail.cfg1": "CFG1 & Download",
      "hero.title":
        "Playing Minecraft has never been easier.<br /><span>Native, fast, and modular.</span>",
      "hero.desc":
        "<strong>LaikaMC</strong> unifies <strong>Vanilla, Fabric, NeoForge</strong>, and <strong>Rust Edition (Horizon)</strong> into a single ~14 MB executable with verified direct downloads from official servers.",
      "hero.cta.download": "Download for Windows",
      "hero.cta.github": "Explore on GitHub",
      "metric.size": "Standalone release binary",
      "metric.engines.suffix": " Engines",
      "metric.engines.label": "Java & Rust Edition",
      "metric.downloads": "Concurrent downloads",
      "s1.eyebrow": "01 / Design & Experience",
      "s1.title": "Clean, fast, and out of your way.",
      "s1.lead":
        "Open, click play, and jump straight into your world. No clutter, no manual setup, and nothing slowing down your PC.",
      "s1.f1":
        "<strong>Distraction-free design:</strong> A sleek, borderless window that keeps your profile and worlds front and center.",
      "s1.f2":
        "<strong>Stays out of your way:</strong> Automatically tucks itself away while you play and pops right back up when you close the game.",
      "s1.f3":
        "<strong>Zero Java headaches:</strong> Automatically detects your PC's memory and safely installs the exact Java version you need.",
      "s1.f4":
        "<strong>Safe &amp; easy login:</strong> Sign in with your official Microsoft account in seconds and jump right back into the launcher.",
      "s2.eyebrow": "02 / Multi-Engine Freedom",
      "s2.title": "Play Java Edition and Horizon from one place.",
      "s2.lead":
        "Keep your modded worlds, vanilla setups, and Horizon profiles neatly separated—switching takes a single click.",
      "s2.f1":
        "<strong>No messy installers:</strong> Pick your Minecraft version and loader—LaikaMC sets everything up automatically in the background.",
      "s2.f2":
        "<strong>Ready for Horizon:</strong> Jump into the Rust Edition with zero manual setup; LaikaMC prepares your files and launches right in.",
      "s2.f3":
        "<strong>100% official &amp; verified:</strong> Every file downloads straight from official servers and is checked automatically so your game stays safe.",
      "s3.eyebrow": "03 / Mods, Shaders & Skins",
      "s3.title": "Customize your game in one click.",
      "s3.lead":
        "Search and install mods, shaders, resource packs, and skins right inside the launcher—no browser tabs or dragging files into folders.",
      "s3.f1":
        "<strong>Shaders that just work:</strong> Pick any shader on Fabric or NeoForge and LaikaMC automatically sets up Iris and Sodium for you.",
      "s3.f2":
        "<strong>No missing dependencies:</strong> Required libraries install alongside your mods, with an easy version picker whenever you want full control.",
      "s3.f3":
        "<strong>Instant skin catalog:</strong> Browse and apply new skins across all your worlds in seconds—no extra setup needed.",
      "s4.pill": "04 / Share Your Setup",
      "s4.title": "Share your exact modpack with a single code.",
      "s4.lead":
        "Turn your version, loader, and mod list into a short CFG1 code. Send it to friends—they paste it, click import, and play with the exact same setup without touching their worlds.",
      "s4.copy": "Copy sample",
      "s4.copied": "Copied ✓",
      "s4.download": "Download LaikaMC",
      "s4.source": "Source Code on GitHub",
      "footer.crafted": "Crafted by",
      "footer.disclaimer":
        "LaikaMC is an unofficial community launcher and is not affiliated with, endorsed by, or associated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Synergies AB.",
    },
    es: {
      "meta.title": "LaikaMC — por AexStudio",
      "meta.description":
        "LaikaMC de AexStudio: un launcher minimalista y ligero (~14 MB) para Minecraft Java Edition y Rust Edition (Horizon), creado con Rust y Tauri v2.",
      "nav.interface": "Interfaz",
      "nav.engines": "Motores",
      "nav.explore": "Explorar",
      "nav.cfg1": "CFG1",
      "nav.download": "Descargar",
      "rail.home": "Inicio",
      "rail.interface": "Interfaz",
      "rail.engines": "Motores",
      "rail.explore": "Explorar y Skins",
      "rail.cfg1": "CFG1 y Descarga",
      "hero.title":
        "Jugar Minecraft nunca había sido tan fácil.<br /><span>Nativo, rápido y modular.</span>",
      "hero.desc":
        "<strong>LaikaMC</strong> reúne <strong>Vanilla, Fabric, NeoForge</strong> y <strong>Rust Edition (Horizon)</strong> en un solo ejecutable de ~14 MB con descargas directas y verificadas desde servidores oficiales.",
      "hero.cta.download": "Descargar para Windows",
      "hero.cta.github": "Explorar en GitHub",
      "metric.size": "Ejecutable independiente",
      "metric.engines.suffix": " Motores",
      "metric.engines.label": "Java y Rust Edition",
      "metric.downloads": "Descargas simultáneas",
      "s1.eyebrow": "01 / Diseño y Experiencia",
      "s1.title": "Limpio, rápido y sin estorbar.",
      "s1.lead":
        "Ábrelo, pulsa jugar y entra directo a tu mundo. Sin desorden, sin configuraciones manuales y sin ralentizar tu PC.",
      "s1.f1":
        "<strong>Diseño sin distracciones:</strong> Una ventana moderna y sin bordes que mantiene tu perfil y tus mundos siempre al frente.",
      "s1.f2":
        "<strong>No estorba mientras juegas:</strong> Se oculta automáticamente al iniciar y vuelve a aparecer al cerrar el juego.",
      "s1.f3":
        "<strong>Cero dolores de cabeza con Java:</strong> Detecta la memoria de tu PC e instala de forma segura la versión exacta de Java que necesitas.",
      "s1.f4":
        "<strong>Inicio de sesión seguro y rápido:</strong> Inicia sesión con tu cuenta oficial de Microsoft en segundos y vuelve directo al launcher.",
      "s2.eyebrow": "02 / Libertad Multi-Motor",
      "s2.title": "Juega Java Edition y Horizon desde un solo lugar.",
      "s2.lead":
        "Mantén tus mundos con mods, perfiles Vanilla e instancias de Horizon perfectamente separados: cambiar toma un solo clic.",
      "s2.f1":
        "<strong>Sin instaladores complicados:</strong> Elige tu versión de Minecraft y loader; LaikaMC configura todo automáticamente en segundo plano.",
      "s2.f2":
        "<strong>Listo para Horizon:</strong> Prueba la nueva Rust Edition sin configuración manual; LaikaMC prepara los archivos e inicia al instante.",
      "s2.f3":
        "<strong>100% oficial y verificado:</strong> Cada archivo se descarga directo desde servidores oficiales y se verifica automáticamente para tu seguridad.",
      "s3.eyebrow": "03 / Mods, Shaders y Skins",
      "s3.title": "Personaliza tu juego en un clic.",
      "s3.lead":
        "Busca e instala mods, shaders, paquetes de recursos y skins dentro del launcher, sin abrir el navegador ni arrastrar archivos a carpetas.",
      "s3.f1":
        "<strong>Shaders listos al instante:</strong> Elige cualquier shader en Fabric o NeoForge y LaikaMC instala Iris y Sodium automáticamente.",
      "s3.f2":
        "<strong>Sin dependencias faltantes:</strong> Las librerías requeridas se instalan junto con tus mods, con selector de versiones cuando quieras control total.",
      "s3.f3":
        "<strong>Catálogo de skins al instante:</strong> Explora y aplica nuevas skins en todos tus mundos en segundos, sin configuraciones extra.",
      "s4.pill": "04 / Comparte tu Configuración",
      "s4.title": "Comparte tu modpack exacto con un solo código.",
      "s4.lead":
        "Convierte tu versión, loader y lista de mods en un código CFG1 corto. Envíalo a tus amigos: lo pegan, importan y juegan con la misma configuración sin tocar sus mundos.",
      "s4.copy": "Copiar ejemplo",
      "s4.copied": "Copiado ✓",
      "s4.download": "Descargar LaikaMC",
      "s4.source": "Código fuente en GitHub",
      "footer.crafted": "Creado por",
      "footer.disclaimer":
        "LaikaMC es un launcher comunitario no oficial y no está afiliado, respaldado ni asociado con Mojang Studios ni Microsoft. Minecraft es una marca registrada de Mojang Synergies AB.",
    },
    zh: {
      "meta.title": "LaikaMC — 由 AexStudio 打造",
      "meta.description":
        "AexStudio 出品的 LaikaMC：一款极简轻量化（约 14 MB）的 Minecraft 启动器，支持 Java 版与 Rust 版（Horizon），基于 Rust 与 Tauri v2 构建。",
      "nav.interface": "界面",
      "nav.engines": "引擎",
      "nav.explore": "探索",
      "nav.cfg1": "CFG1",
      "nav.download": "下载",
      "rail.home": "首页",
      "rail.interface": "界面",
      "rail.engines": "引擎",
      "rail.explore": "探索与皮肤",
      "rail.cfg1": "CFG1 与下载",
      "hero.title":
        "畅玩 Minecraft 从未如此简单。<br /><span>原生、极速、模块化。</span>",
      "hero.desc":
        "<strong>LaikaMC</strong> 将 <strong>Vanilla、Fabric、NeoForge</strong> 与 <strong>Rust 版（Horizon）</strong> 融于一个约 14 MB 的轻量程序中，所有文件均直连官方服务器并自动校验。",
      "hero.cta.download": "下载 Windows 版",
      "hero.cta.github": "访问 GitHub",
      "metric.size": "独立发布程序",
      "metric.engines.suffix": " 大引擎",
      "metric.engines.label": "支持 Java 与 Rust 版",
      "metric.downloads": "并发高速下载",
      "s1.eyebrow": "01 / 设计与体验",
      "s1.title": "简洁、流畅，绝不打扰。",
      "s1.lead":
        "打开、点击启动、立刻进入你的世界。没有冗余界面，无需手动配置，也绝不拖慢你的电脑。",
      "s1.f1":
        "<strong>专注无干扰设计：</strong> 精致的无边框窗口，让你的档案与世界始终处于视觉中心。",
      "s1.f2":
        "<strong>游玩时自动退居后台：</strong> 启动游戏后自动隐藏至托盘，关闭游戏时无缝恢复。",
      "s1.f3":
        "<strong>告别 Java 配置烦恼：</strong> 自动检测电脑内存，并安全安装游戏所需的准确 Java 版本。",
      "s1.f4":
        "<strong>安全便捷登录：</strong> 几秒内完成官方微软账号登录并自动返回启动器。",
      "s2.eyebrow": "02 / 多引擎自由切换",
      "s2.title": "Java 版与 Horizon，一站式畅玩。",
      "s2.lead":
        "模组世界、原版配置与 Horizon 实例完全独立隔离，一键即可轻松切换。",
      "s2.f1":
        "<strong>告别繁琐安装器：</strong> 只需选择 Minecraft 版本和加载器，LaikaMC 会在后台自动完成全部配置。",
      "s2.f2":
        "<strong>原生支持 Horizon：</strong> 无需手动折腾，自动准备官方资源并一键启动 Rust 版客户端。",
      "s2.f3":
        "<strong>100% 官方源校验：</strong> 所有文件均直接下载自官方服务器并自动验证哈希，安全可靠。",
      "s3.eyebrow": "03 / 模组、光影与皮肤",
      "s3.title": "一键定制你的游戏体验。",
      "s3.lead":
        "在启动器内直接搜索并安装模组、光影、资源包与皮肤，无需打开浏览器或手动拖拽文件。",
      "s3.f1":
        "<strong>光影开箱即用：</strong> 在 Fabric 或 NeoForge 中选择任意光影，LaikaMC 会自动为你安装 Iris 与 Sodium。",
      "s3.f2":
        "<strong>自动补全前置依赖：</strong> 必备前置库会随模组一并安装，同时提供版本选择器方便精确控制。",
      "s3.f3":
        "<strong>内置海量皮肤库：</strong> 数秒内浏览并应用新皮肤，自动同步到你的所有实例，无需额外设置。",
      "s4.pill": "04 / 一键分享整合包",
      "s4.title": "一串代码，完整复刻你的配置。",
      "s4.lead":
        "将游戏版本、加载器与模组列表压缩为简短的 CFG1 代码。发给好友粘贴导入，即可拥有完全一致的游玩环境，且绝不触碰原有存档。",
      "s4.copy": "复制示例",
      "s4.copied": "已复制 ✓",
      "s4.download": "下载 LaikaMC",
      "s4.source": "查看 GitHub 源码",
      "footer.crafted": "由以下团队打造",
      "footer.disclaimer":
        "LaikaMC 是非官方社区启动器，与 Mojang Studios 或 Microsoft 无任何隶属、背书或关联关系。Minecraft 是 Mojang Synergies AB 的注册商标。",
    },
  };

  let currentLang = "en";

  function detectInitialLang() {
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get("lang");
    if (paramLang && TRANSLATIONS[paramLang]) return paramLang;

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    } catch {
      // ignore storage restrictions
    }

    const browser = (navigator.language || "en").toLowerCase();
    if (browser.startsWith("es")) return "es";
    if (browser.startsWith("zh")) return "zh";
    return "en";
  }

  function applyLanguage(lang) {
    if (!TRANSLATIONS[lang]) lang = "en";
    currentLang = lang;
    const dict = TRANSLATIONS[lang];

    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
    document.title = dict["meta.title"];

    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute("content", dict["meta.description"]);

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key && dict[key] !== undefined) el.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      const key = el.getAttribute("data-i18n-html");
      if (key && dict[key] !== undefined) el.innerHTML = dict[key];
    });

    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.getAttribute("data-i18n-title");
      if (key && dict[key] !== undefined) el.setAttribute("title", dict[key]);
    });

    document.querySelectorAll("[data-i18n-suffix]").forEach((el) => {
      const key = el.getAttribute("data-i18n-suffix");
      if (key && dict[key] !== undefined) {
        el.setAttribute("data-suffix", dict[key]);
        const prefix = el.getAttribute("data-prefix") || "";
        const count = el.getAttribute("data-count") || "";
        el.textContent = `${prefix}${count}${dict[key]}`;
      }
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      const active = btn.getAttribute("data-lang") === lang;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage restrictions
    }
  }

  window.laikaI18n = {
    t: (key) => (TRANSLATIONS[currentLang] && TRANSLATIONS[currentLang][key]) || key,
    setLang: applyLanguage,
    getLang: () => currentLang,
  };

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.getAttribute("data-lang");
      if (lang) applyLanguage(lang);
    });
  });

  applyLanguage(detectInitialLang());
})();
