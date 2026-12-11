(() => {
  const STORAGE_KEY = "laika-docs-lang";

  const TRANSLATIONS = {
    en: {
      "meta.title": "LaikaMC — by AexStudio",
      "meta.description":
        "LaikaMC by AexStudio: a minimalist, lightweight (~14 MB) launcher for Minecraft Java Edition (Vanilla, Fabric, Forge, NeoForge) and Rust Edition (Horizon), with P2P LAN, modpacks, skins, and silent updates.",
      "nav.interface": "Interface",
      "nav.engines": "Engines",
      "nav.explore": "Explore",
      "nav.features": "Features",
      "nav.cfg1": "CFG1",
      "nav.download": "Download",
      "rail.home": "Home",
      "rail.interface": "Interface",
      "rail.engines": "Engines",
      "rail.explore": "Explore & Skins",
      "rail.features": "P2P LAN & Tools",
      "rail.cfg1": "CFG1 & Download",
      "hero.title":
        "Playing Minecraft has never been easier.<br /><span>Native, fast, and modular.</span>",
      "hero.desc":
        "<strong>LaikaMC</strong> unifies <strong>Vanilla, Fabric, Forge, NeoForge</strong>, and <strong>Rust Edition (Horizon)</strong> into a lightweight ~14 MB launcher with P2P LAN multiplayer, 1-click modpacks, and verified official downloads.",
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
        "<strong>Distraction-free design:</strong> A sleek, borderless window with a glassmorphism splash screen and native English, Spanish, and Chinese support.",
      "s1.f2":
        "<strong>Stays out of your way:</strong> Automatically tucks itself into the system tray while you play, prevents duplicate windows, and pops back up on exit.",
      "s1.f3":
        "<strong>Zero Java headaches:</strong> Detects your PC's memory, installs the exact Java runtime you need, and lets you choose any custom install folder.",
      "s1.f4":
        "<strong>Flexible, safe login:</strong> Sign in first with your official Microsoft account, or switch seamlessly to Ely.by and offline profiles.",
      "s2.eyebrow": "02 / Multi-Engine Freedom",
      "s2.title": "Play Java Edition and Horizon from one place.",
      "s2.lead":
        "Keep your modded worlds, vanilla setups, and Horizon profiles neatly separated—switching takes a single click.",
      "s2.f1":
        "<strong>3-step setup wizard:</strong> Create or edit instances in seconds—pick your loader and version, and LaikaMC handles everything in the background.",
      "s2.f2":
        "<strong>Ready for Horizon:</strong> Jump into the Rust Edition with zero manual setup; LaikaMC prepares official files and launches right in.",
      "s2.f3":
        "<strong>100% official &amp; verified:</strong> Every file downloads straight from official servers with automatic hash checks so your game stays safe.",
      "s3.eyebrow": "03 / Mods, Modpacks & Skins",
      "s3.title": "Customize your game in one click.",
      "s3.lead":
        "Install mods, full modpacks, shaders, resource packs, and custom skins right inside the launcher—and keep them updated with a single click.",
      "s3.f1":
        "<strong>Shaders &amp; dependencies handled:</strong> Pick any shader to auto-install Iris and Sodium, with required libraries resolved automatically.",
      "s3.f2":
        "<strong>Modpacks &amp; 1-click updates:</strong> Import modpacks, update installed mods in one click, or drop local <code>.jar</code> files with auto-detection.",
      "s3.f3":
        "<strong>Catalog &amp; custom PNG skins:</strong> Browse ready-to-use skins or upload your own custom PNG and apply it across your worlds in seconds.",
      "s5.eyebrow": "04 / Multiplayer & Pro Tools",
      "s5.title": "Built to play together—without friction.",
      "s5.lead":
        "Everything you used to install extra apps for is now built right in, keeping your setup fast, social, and always up to date.",
      "s5.c1.title": "P2P LAN Multiplayer",
      "s5.c1.desc":
        "Auto-detect your open LAN world, share a room code, and play with friends without port forwarding—with optional custom relay support.",
      "s5.c2.title": "Quick Play Servers",
      "s5.c2.desc":
        "Jump straight into your favorite multiplayer servers directly from the Home screen in one click—skipping the title screen.",
      "s5.c3.title": "Discord Rich Presence",
      "s5.c3.desc":
        "Automatically displays your active Minecraft version, loader, and instance on your Discord profile while you play.",
      "s5.c4.title": "Worlds, Screenshots & Logs",
      "s5.c4.desc":
        "Manage worlds and screenshots per instance, clear cache cleanly, and upload crash logs to mclo.gs in one click.",
      "s5.c5.title": "Silent Auto-Updates",
      "s5.c5.desc":
        "Checks GitHub Releases on startup and updates in place silently on Windows with no intrusive installer wizards.",
      "s5.c6.title": "Custom Storage & 3 Languages",
      "s5.c6.desc":
        "Move your Minecraft folder to any drive with a native picker and switch the entire launcher between EN, ES, and 中文.",
      "s4.pill": "05 / Share Your Setup",
      "s4.title": "Share your exact modpack with a single code.",
      "s4.lead":
        "Export your version, loader, and mod list as a short CFG1 code—or import standard modpacks in one menu. Friends paste, import, and play the exact same setup without touching their worlds.",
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
        "LaikaMC de AexStudio: un launcher minimalista y ligero (~14 MB) para Minecraft Java Edition (Vanilla, Fabric, Forge, NeoForge) y Rust Edition (Horizon), con P2P LAN, modpacks, skins y actualizaciones silenciosas.",
      "nav.interface": "Interfaz",
      "nav.engines": "Motores",
      "nav.explore": "Explorar",
      "nav.features": "Funciones",
      "nav.cfg1": "CFG1",
      "nav.download": "Descargar",
      "rail.home": "Inicio",
      "rail.interface": "Interfaz",
      "rail.engines": "Motores",
      "rail.explore": "Explorar y Skins",
      "rail.features": "P2P LAN y Herramientas",
      "rail.cfg1": "CFG1 y Descarga",
      "hero.title":
        "Jugar Minecraft nunca había sido tan fácil.<br /><span>Nativo, rápido y modular.</span>",
      "hero.desc":
        "<strong>LaikaMC</strong> reúne <strong>Vanilla, Fabric, Forge, NeoForge</strong> y <strong>Rust Edition (Horizon)</strong> en un launcher ligero de ~14 MB con multijugador P2P LAN, modpacks en un clic y descargas oficiales verificadas.",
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
        "<strong>Diseño sin distracciones:</strong> Ventana moderna sin bordes, pantalla de carga glassmorphism e interfaz nativa en inglés, español y chino.",
      "s1.f2":
        "<strong>No estorba mientras juegas:</strong> Se oculta en la bandeja del sistema al iniciar, evita ventanas duplicadas y regresa al cerrar el juego.",
      "s1.f3":
        "<strong>Cero dolores de cabeza con Java:</strong> Detecta tu memoria RAM, instala la versión exacta de Java y te deja elegir cualquier carpeta de instalación.",
      "s1.f4":
        "<strong>Inicio de sesión seguro y flexible:</strong> Accede primero con tu cuenta oficial de Microsoft o cambia fácilmente a Ely.by y perfiles offline.",
      "s2.eyebrow": "02 / Libertad Multi-Motor",
      "s2.title": "Juega Java Edition y Horizon desde un solo lugar.",
      "s2.lead":
        "Mantén tus mundos con mods, perfiles Vanilla e instancias de Horizon perfectamente separados: cambiar toma un solo clic.",
      "s2.f1":
        "<strong>Asistente en 3 pasos:</strong> Crea o edita instancias en segundos: elige tu motor y versión, y LaikaMC configura todo en segundo plano.",
      "s2.f2":
        "<strong>Listo para Horizon:</strong> Prueba la nueva Rust Edition sin configuración manual; LaikaMC prepara los archivos oficiales e inicia al instante.",
      "s2.f3":
        "<strong>100% oficial y verificado:</strong> Cada archivo se descarga directo desde servidores oficiales y se verifica automáticamente para tu seguridad.",
      "s3.eyebrow": "03 / Mods, Modpacks y Skins",
      "s3.title": "Personaliza tu juego en un clic.",
      "s3.lead":
        "Instala mods, modpacks completos, shaders, paquetes de recursos y skins personalizadas dentro del launcher, y mantenlos al día con un clic.",
      "s3.f1":
        "<strong>Shaders y dependencias listos:</strong> Elige cualquier shader para instalar Iris y Sodium automáticamente junto con todas las librerías requeridas.",
      "s3.f2":
        "<strong>Modpacks y actualizaciones en 1 clic:</strong> Importa modpacks, actualiza tus mods con un botón o sube archivos <code>.jar</code> locales con autodetección.",
      "s3.f3":
        "<strong>Catálogo y skins PNG propias:</strong> Explora skins listas para usar o sube tu propio archivo PNG personalizado y aplícalo en segundos.",
      "s5.eyebrow": "04 / Multijugador y Herramientas",
      "s5.title": "Hecho para jugar juntos, sin fricción.",
      "s5.lead":
        "Todo lo que antes requería programas extra ahora viene integrado, manteniendo tu experiencia rápida, social y siempre actualizada.",
      "s5.c1.title": "Multijugador P2P LAN",
      "s5.c1.desc":
        "Detecta tu mundo abierto a LAN, comparte un código de sala y juega con amigos sin abrir puertos, con soporte para relay personalizado.",
      "s5.c2.title": "Quick Play a Servidores",
      "s5.c2.desc":
        "Entra directo a tus servidores multijugador favoritos desde la pantalla de Inicio en un clic, saltándote el menú principal.",
      "s5.c3.title": "Discord Rich Presence",
      "s5.c3.desc":
        "Muestra automáticamente en tu perfil de Discord qué versión de Minecraft, motor e instancia estás jugando en tiempo real.",
      "s5.c4.title": "Mundos, Capturas y Logs",
      "s5.c4.desc":
        "Gestiona mundos y capturas por instancia, limpia la caché sin riesgos y sube logs de errores a mclo.gs en un clic.",
      "s5.c5.title": "Actualizaciones Silenciosas",
      "s5.c5.desc":
        "Comprueba GitHub Releases al iniciar y se actualiza automáticamente en segundo plano en Windows sin instaladores molestos.",
      "s5.c6.title": "Carpeta Propia y 3 Idiomas",
      "s5.c6.desc":
        "Mueve tu carpeta de Minecraft a cualquier disco con selector nativo y cambia todo el launcher entre EN, ES y 中文.",
      "s4.pill": "05 / Comparte tu Configuración",
      "s4.title": "Comparte tu modpack exacto con un solo código.",
      "s4.lead":
        "Exporta tu versión, loader y lista de mods como un código CFG1 corto o importa modpacks estándar desde un mismo menú. Tus amigos pegan, importan y juegan igual sin tocar sus mundos.",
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
        "AexStudio 出品的 LaikaMC：极简轻量化（约 14 MB）Minecraft 启动器，支持 Java 版（Vanilla、Fabric、Forge、NeoForge）与 Rust 版（Horizon），内置 P2P 联机、整合包、自定义皮肤与静默更新。",
      "nav.interface": "界面",
      "nav.engines": "引擎",
      "nav.explore": "探索",
      "nav.features": "特性",
      "nav.cfg1": "CFG1",
      "nav.download": "下载",
      "rail.home": "首页",
      "rail.interface": "界面",
      "rail.engines": "引擎",
      "rail.explore": "探索与皮肤",
      "rail.features": "P2P 联机与工具",
      "rail.cfg1": "CFG1 与下载",
      "hero.title":
        "畅玩 Minecraft 从未如此简单。<br /><span>原生、极速、模块化。</span>",
      "hero.desc":
        "<strong>LaikaMC</strong> 将 <strong>Vanilla、Fabric、Forge、NeoForge</strong> 与 <strong>Rust 版（Horizon）</strong> 融于约 14 MB 的轻量启动器中，内置 P2P 局域网联机、一键整合包与官方源直连校验。",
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
        "<strong>专注无干扰设计：</strong> 精致无边框窗口搭配毛玻璃启动动画，原生完整支持中文、英文与西班牙语。",
      "s1.f2":
        "<strong>游玩时自动退居后台：</strong> 启动游戏后自动隐藏至托盘，单实例防重复打开，关闭游戏时无缝恢复。",
      "s1.f3":
        "<strong>告别 Java 配置烦恼：</strong> 自动检测电脑内存，安全安装所需 Java 运行时，并支持自定义安装目录。",
      "s1.f4":
        "<strong>安全灵活的账号登录：</strong> 优先支持官方微软账号快速登录，并可自由切换 Ely.by 与离线档案。",
      "s2.eyebrow": "02 / 多引擎自由切换",
      "s2.title": "Java 版与 Horizon，一站式畅玩。",
      "s2.lead":
        "模组世界、原版配置与 Horizon 实例完全独立隔离，一键即可轻松切换。",
      "s2.f1":
        "<strong>三步向导极速创建：</strong> 几秒内新建或编辑实例，选好加载器与版本，其余全部后台自动完成。",
      "s2.f2":
        "<strong>原生支持 Horizon：</strong> 无需手动折腾，自动准备官方资源并一键启动 Rust 版客户端。",
      "s2.f3":
        "<strong>100% 官方源校验：</strong> 所有文件均直接下载自官方服务器并自动验证哈希，安全可靠。",
      "s3.eyebrow": "03 / 模组、整合包与皮肤",
      "s3.title": "一键定制你的游戏体验。",
      "s3.lead":
        "在启动器内直接安装模组、完整整合包、光影、资源包与自定义皮肤，并支持一键批量更新。",
      "s3.f1":
        "<strong>光影与前置开箱即用：</strong> 选择光影即自动安装 Iris 与 Sodium，所有必备前置依赖同步补全。",
      "s3.f2":
        "<strong>整合包与一键更新：</strong> 轻松导入整合包、一键升级已装模组，或直接上传本地 <code>.jar</code> 自动识别。",
      "s3.f3":
        "<strong>内置皮肤库与自定义 PNG：</strong> 浏览现成皮肤或上传你自己的 PNG 皮肤，数秒内应用到所有世界。",
      "s5.eyebrow": "04 / 多人联机与进阶工具",
      "s5.title": "生为同行，联机零门槛。",
      "s5.lead":
        "过去需要额外软件才能实现的功能现已原生内置，让你的游玩体验更快速、更社交、始终保持最新。",
      "s5.c1.title": "P2P 局域网联机",
      "s5.c1.desc":
        "自动检测已开放的局域网世界，分享房间代码即可免端口映射联机，并支持自定义中继服务器。",
      "s5.c2.title": "Quick Play 服务器直连",
      "s5.c2.desc":
        "在启动器首页一键直连你喜爱的服务器，跳过主菜单直接进入游戏世界。",
      "s5.c3.title": "Discord 状态联动",
      "s5.c3.desc":
        "游玩时自动在你的 Discord 个人资料上展示当前 Minecraft 版本、加载器与实例名称。",
      "s5.c4.title": "存档、截图与一键日志",
      "s5.c4.desc":
        "按实例管理世界存档与游戏截图，一键清理缓存，并支持将崩溃日志一键上传至 mclo.gs。",
      "s5.c5.title": "静默自动更新",
      "s5.c5.desc":
        "启动时自动检查 GitHub Releases，Windows 下后台静默原地更新，告别繁琐安装弹窗。",
      "s5.c6.title": "自定义目录与三语界面",
      "s5.c6.desc":
        "使用系统目录选择器自由更改游戏存储路径，全界面随时切换中文、英文与西班牙语。",
      "s4.pill": "05 / 一键分享整合包",
      "s4.title": "一串代码，完整复刻你的配置。",
      "s4.lead":
        "将游戏版本、加载器与模组列表导出为简短的 CFG1 代码，或在同一菜单导入标准整合包。好友粘贴导入即可拥有一致环境，绝不触碰原有存档。",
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
