import { CrashRule, CrashRuleMessages } from "@/types/CrashAnalysis";
import { redactSecrets } from "@/shared/logSanitizer";

export const UNSUPPORTED_JAVA_RULE_ID = "unsupported_java";

export const UNSUPPORTED_JAVA_OVERRIDE_MESSAGES: CrashRuleMessages = {
  en: "The Java chosen by hand in this instance's settings does not suit this Minecraft version. Open the instance settings and set Java back to automatic.",
  ru: "Java, выбранная вручную в настройках сборки, не подходит этой версии игры. Откройте настройки сборки и верните автоматический выбор Java.",
  uk: "Java, вибрана вручну в налаштуваннях збірки, не підходить цій версії гри. Відкрийте налаштування збірки й поверніть автоматичний вибір Java.",
  de: "Die manuell in den Einstellungen dieser Instanz gewählte Java-Version passt nicht zu dieser Minecraft-Version. Öffnen Sie die Instanzeinstellungen und stellen Sie Java wieder auf automatisch.",
  es: "La versión de Java elegida a mano en la configuración de esta instancia no es compatible con esta versión de Minecraft. Abra la configuración de la instancia y vuelva a poner Java en automático.",
  fr: "La version de Java choisie manuellement dans les paramètres de cette instance ne convient pas à cette version de Minecraft. Ouvrez les paramètres de l’instance et remettez Java en automatique.",
  pl: "Java wybrana ręcznie w ustawieniach tej instancji nie pasuje do tej wersji Minecrafta. Otwórz ustawienia instancji i przywróć automatyczny wybór Javy.",
  pt: "O Java escolhido manualmente nas configurações desta instância não é compatível com esta versão do Minecraft. Abra as configurações da instância e volte o Java para automático.",
  tr: "Bu kurulumun ayarlarında elle seçilen Java bu Minecraft sürümüne uygun değil. Kurulum ayarlarını açın ve Java seçimini yeniden otomatik yapın.",
};

export const NEOFORGE_DEP_VERSION_RULE_ID = "neoforge_dep_version";
export const FABRIC_API_MISSING_RULE_ID = "fabric_api_missing";
export const TICKING_PLAYER_MOD_RULE_ID = "ticking_player_mod";
export const MOD_NEWER_JAVA_RULE_ID = "mod_newer_java";

export const JVM_HEAP_RESERVE_RULE_ID = "jvm_heap_reserve";
export const NATIVE_MEMORY_RULE_ID = "native_memory_exhausted";
export const GPU_DRIVER_CRASH_RULE_ID = "gpu_driver_crash";
export const INCOMPATIBLE_MOD_FILE_RULE_ID = "incompatible_mod_file";
export const MOD_FAILED_TO_LOAD_RULE_ID = "mod_failed_to_load";

// "File mods\x.jar is a Fabric mod", "Invalid mod file found …/x.jar",
// "Mod candidate x.jar contains a corrupt … toml".
const INCOMPATIBLE_MOD_FILE_CULPRIT =
  "(?:File (?:mods[\\\\/])?|Invalid mod file found \\S*?[\\\\/]|Mod candidate )([^\\s\\\\/:]+\\.jar)";

const INCOMPATIBLE_MOD_FILE_MESSAGES: CrashRuleMessages = {
  en: "A file in the mods folder is not a mod for this loader or Minecraft version (for example a Fabric mod in a Forge instance), or it is broken. Remove it, or install the version made for your loader and Minecraft version in the mod manager.",
  ru: "Файл в папке mods — не мод для этого загрузчика или версии игры (например, мод Fabric в сборке Forge) либо он повреждён. Удалите его или поставьте в мод-менеджере версию для вашего загрузчика и версии Minecraft.",
  uk: "Файл у теці mods — не мод для цього завантажувача або версії гри (наприклад, мод Fabric у збірці Forge) або він пошкоджений. Видаліть його або встановіть у мод-менеджері версію для вашого завантажувача й версії Minecraft.",
  de: "Eine Datei im Mods-Ordner ist kein Mod für diesen Loader oder diese Minecraft-Version (zum Beispiel ein Fabric-Mod in einer Forge-Instanz) oder sie ist beschädigt. Entfernen Sie sie oder installieren Sie im Mod-Manager die Version für Ihren Loader und Ihre Minecraft-Version.",
  es: "Un archivo de la carpeta de mods no es un mod para este cargador o versión de Minecraft (por ejemplo, un mod de Fabric en una instancia de Forge) o está dañado. Elimínelo o instale en el gestor de mods la versión para su cargador y versión de Minecraft.",
  fr: "Un fichier du dossier des mods n’est pas un mod pour ce loader ou cette version de Minecraft (par exemple un mod Fabric dans une instance Forge), ou il est endommagé. Supprimez-le, ou installez dans le gestionnaire de mods la version prévue pour votre loader et votre version de Minecraft.",
  pl: "Plik w folderze mods nie jest modem dla tego loadera lub tej wersji Minecrafta (na przykład mod Fabric w instancji Forge) albo jest uszkodzony. Usuń go albo zainstaluj w menedżerze modów wersję dla swojego loadera i wersji Minecrafta.",
  pt: "Um arquivo na pasta de mods não é um mod para este loader ou versão do Minecraft (por exemplo, um mod Fabric numa instância Forge) ou está danificado. Remova-o ou instale no gerenciador de mods a versão para o seu loader e versão do Minecraft.",
  tr: "Mods klasöründeki bir dosya bu yükleyici veya Minecraft sürümü için bir mod değil (örneğin Forge kurulumunda bir Fabric modu) ya da bozuk. Dosyayı kaldırın veya mod yöneticisinden yükleyicinize ve Minecraft sürümünüze uygun sürümü kurun.",
};

// The mod id the loader names: "-- Mod loading issue for: create --",
// "Create (create) has failed to load correctly", "provided by 'modmenu'",
// "ModID: wotw,", "Caught exception from Better PvP (xaerobetterpvp)".
const MOD_FAILED_TO_LOAD_CULPRIT =
  "(?:Mod loading issue for: |provided by '|ModID: |\\()([a-z][a-z0-9_.-]*)(?= --|'|,|\\) (?:has |encountered |не |містить |konnte |hat |n.a |a des |no se |tiene |зіткн)|\\)\\s*$)";

const MOD_FAILED_TO_LOAD_MESSAGES: CrashRuleMessages = {
  en: "A mod crashed while the game was loading. Usually it does not match the versions of other mods or of the loader. Update the mod named below (and the library mods it uses), or turn it off.",
  ru: "Мод упал при загрузке игры. Обычно он не подходит к версиям других модов или загрузчика. Обновите указанный ниже мод (и библиотеки, которые он использует) или отключите его.",
  uk: "Мод впав під час завантаження гри. Зазвичай він не підходить до версій інших модів або завантажувача. Оновіть указаний нижче мод (і бібліотеки, які він використовує) або вимкніть його.",
  de: "Ein Mod ist beim Laden des Spiels abgestürzt. Meist passt er nicht zu den Versionen anderer Mods oder des Loaders. Aktualisieren Sie den unten genannten Mod (und die Bibliotheks-Mods, die er nutzt) oder deaktivieren Sie ihn.",
  es: "Un mod falló mientras se cargaba el juego. Normalmente no coincide con las versiones de otros mods o del cargador. Actualice el mod indicado abajo (y los mods de bibliotecas que usa) o desactívelo.",
  fr: "Un mod a planté pendant le chargement du jeu. En général, il ne correspond pas aux versions des autres mods ou du loader. Mettez à jour le mod indiqué ci-dessous (et les mods de bibliothèque qu’il utilise), ou désactivez-le.",
  pl: "Mod uległ awarii podczas ładowania gry. Zwykle nie pasuje do wersji innych modów lub loadera. Zaktualizuj mod wskazany poniżej (i mody-biblioteki, z których korzysta) albo go wyłącz.",
  pt: "Um mod travou enquanto o jogo carregava. Normalmente ele não combina com as versões de outros mods ou do loader. Atualize o mod indicado abaixo (e os mods de biblioteca que ele usa) ou desative-o.",
  tr: "Bir mod oyun yüklenirken çöktü. Genellikle diğer modların veya yükleyicinin sürümleriyle uyuşmaz. Aşağıda belirtilen modu (ve kullandığı kütüphane modlarını) güncelleyin ya da devre dışı bırakın.",
};

export const VULKAN_STARTUP_RULE_ID = "vulkan_startup";

export const VULKAN_STARTUP_MESSAGES: CrashRuleMessages = {
  en: "The game crashed while drawing with Vulkan. Switch this instance to OpenGL in its settings, or update your GPU driver.",
  ru: "Игра упала при отрисовке через Vulkan. Переключите сборку на OpenGL в её настройках или обновите драйвер видеокарты.",
  uk: "Гра впала під час рендерингу через Vulkan. Перемкніть збірку на OpenGL у її налаштуваннях або оновіть драйвер відеокарти.",
  de: "Das Spiel ist beim Rendern mit Vulkan abgestürzt. Stellen Sie diese Instanz in ihren Einstellungen auf OpenGL um oder aktualisieren Sie den Grafikkartentreiber.",
  es: "El juego se cerró al dibujar con Vulkan. Cambie esta instancia a OpenGL en su configuración o actualice el controlador de la tarjeta gráfica.",
  fr: "Le jeu a planté pendant le rendu avec Vulkan. Passez cette instance à OpenGL dans ses paramètres, ou mettez à jour le pilote de la carte graphique.",
  pl: "Gra uległa awarii podczas renderowania przez Vulkan. Przełącz tę instancję na OpenGL w jej ustawieniach albo zaktualizuj sterownik karty graficznej.",
  pt: "O jogo travou ao renderizar com Vulkan. Mude esta instância para OpenGL nas configurações dela ou atualize o driver da placa de vídeo.",
  tr: "Oyun Vulkan ile çizim yaparken çöktü. Bu kurulumu ayarlarından OpenGL'e geçirin veya ekran kartı sürücüsünü güncelleyin.",
};

const VULKAN_IN_USE =
  /Using graphics backend\s+\S*vulkan|Graphics backend forced to VULKAN/i;
const BACKEND_REPORTED = /Using graphics backend\s|Graphics backend forced to\s/i;
const STARTED_CLEANLY_FALSE = /^startedCleanly:false\s*$/m;
const PREFERS_VULKAN = /^preferredGraphicsBackend:"?vulkan"?\s*$/m;
const OUTRANKED_BY_VULKAN_STARTUP = new Set([
  "native_crash",
  "gl_error",
  GPU_DRIVER_CRASH_RULE_ID,
]);

export function isVulkanStartupCrash(input: {
  optionsText: string | null;
  logText: string | null;
  forcedBackend: "opengl" | "vulkan" | null;
}): boolean {
  if (!input.optionsText || !STARTED_CLEANLY_FALSE.test(input.optionsText)) {
    return false;
  }

  const log = input.logText ?? "";
  if (BACKEND_REPORTED.test(log)) return VULKAN_IN_USE.test(log);

  if (input.forcedBackend) return input.forcedBackend === "vulkan";
  return PREFERS_VULKAN.test(input.optionsText);
}

export function vulkanStartupOutranks(ruleId: string | null): boolean {
  return ruleId === null || OUTRANKED_BY_VULKAN_STARTUP.has(ruleId);
}

export const BUILT_IN_CRASH_RULES: CrashRule[] = [
  {
    id: "out_of_memory",
    priority: 74,
    // A huge array, a buffer resize overflow, the thread stack and metaspace
    // also throw OutOfMemoryError, and a larger heap fixes none of them.
    pattern:
      "java\\.lang\\.OutOfMemoryError(?!: (?:Requested array size|Failed to resize buffer|Out of stack space|Metaspace|unable to create))",
    messages: {
      en: "The game ran out of memory. Increase the memory limit in the launcher settings.",
      ru: "Игре не хватило оперативной памяти. Увеличьте лимит памяти в настройках лаунчера.",
      uk: "Грі забракло оперативної пам'яті. Збільште ліміт пам'яті в налаштуваннях лаунчера.",
      de: "Dem Spiel ist der Arbeitsspeicher ausgegangen. Erhöhen Sie das Speicherlimit in den Launcher-Einstellungen.",
      es: "El juego se quedó sin memoria. Aumente el límite de memoria en la configuración del launcher.",
      fr: "Le jeu a manqué de mémoire. Augmentez la limite de mémoire dans les paramètres du launcher.",
      pl: "Grze zabrakło pamięci. Zwiększ limit pamięci w ustawieniach launchera.",
      pt: "O jogo ficou sem memória. Aumente o limite de memória nas configurações do launcher.",
      tr: "Oyunun belleği yetmedi. Başlatıcı ayarlarından bellek sınırını artırın.",
    },
  },
  {
    id: UNSUPPORTED_JAVA_RULE_ID,
    priority: 86,
    pattern:
      "UnsupportedClassVersionError|requires the use of Java|more recent version of the Java Runtime|Unsupported major\\.minor version|Current Java is \\d+ but we require|cannot be cast to (?:class )?java\\.net\\.URLClassLoader|Unsafe\\.defineAnonymousClass|NoSuchFieldException: ucp|cannot access class sun\\.security\\.util|compatibility level JAVA_\\d+ could not be set|(?:main class|Hauptklasse) @\\S*args\\.txt|requires version \\d+ [^\\n]{0,80}?\\(java\\), but",
    messages: {
      en: "This Minecraft version needs a different Java. Run “Check integrity” — the launcher will install the right one.",
      ru: "Этой версии игры нужна другая Java. Запустите «Проверку целостности» — лаунчер установит нужную.",
      uk: "Цій версії гри потрібна інша Java. Запустіть «Перевірку цілісності» — лаунчер встановить потрібну.",
      de: "Diese Minecraft-Version braucht eine andere Java-Version. Starten Sie „Integrität prüfen“ — der Launcher installiert die passende.",
      es: "Esta versión de Minecraft necesita otra versión de Java. Ejecute «Comprobar integridad»: el launcher instalará la adecuada.",
      fr: "Cette version de Minecraft nécessite une autre version de Java. Lancez « Vérifier l’intégrité » : le launcher installera la bonne.",
      pl: "Ta wersja Minecrafta wymaga innej Javy. Uruchom „Sprawdź integralność” — launcher zainstaluje właściwą.",
      pt: "Esta versão do Minecraft precisa de outro Java. Execute “Verificar integridade” — o launcher vai instalar o correto.",
      tr: "Bu Minecraft sürümü farklı bir Java gerektiriyor. “Bütünlüğü denetle” işlemini çalıştırın — başlatıcı uygun olanı kuracak.",
    },
  },
  {
    id: "optifine_conflict",
    priority: 95,
    allPatterns: [
      "OptiFineTransformationService|\\[OptiFine\\]|xf:OptiFine|OptiFine_\\d|Service failed to load OptiFine|net\\.optifine\\.",
      "MixinApplyError|InvalidMixinException|Mixin apply for mod|Mixin transformation of",
    ],
    flags: "",
    messages: {
      en: "OptiFine conflicts with your mods. Replace it with Sodium/Embeddium from the mod manager, or remove it.",
      ru: "OptiFine конфликтует с модами. Замените его на Sodium/Embeddium из мод-менеджера или удалите.",
      uk: "OptiFine конфліктує з модами. Замініть його на Sodium/Embeddium з мод-менеджера або видаліть.",
      de: "OptiFine verträgt sich nicht mit Ihren Mods. Ersetzen Sie es im Mod-Manager durch Sodium/Embeddium oder entfernen Sie es.",
      es: "OptiFine entra en conflicto con sus mods. Reemplácelo por Sodium/Embeddium desde el gestor de mods o elimínelo.",
      fr: "OptiFine entre en conflit avec vos mods. Remplacez-le par Sodium/Embeddium depuis le gestionnaire de mods, ou supprimez-le.",
      pl: "OptiFine koliduje z modami. Zastąp go Sodium/Embeddium w menedżerze modów albo go usuń.",
      pt: "O OptiFine entra em conflito com seus mods. Substitua-o por Sodium/Embeddium no gerenciador de mods ou remova-o.",
      tr: "OptiFine modlarınızla çakışıyor. Mod yöneticisinden Sodium/Embeddium ile değiştirin veya kaldırın.",
    },
  },
  {
    id: "duplicate_mods",
    priority: 90,
    pattern:
      "DuplicateModsFoundException|Found duplicate mods|ModResolutionException: duplicate mod",
    culpritPattern: "(?:Mod ID: '|duplicate mod )([\\w.-]+)",
    messages: {
      en: "The same mod is installed twice. Open the mods folder and delete the duplicate/older copy — keep only one.",
      ru: "Один и тот же мод установлен дважды. Откройте папку mods и удалите дубликат/старую копию — оставьте только одну.",
      uk: "Один і той самий мод встановлено двічі. Відкрийте теку mods і видаліть дублікат/стару копію — залиште лише одну.",
      de: "Derselbe Mod ist doppelt installiert. Öffnen Sie den Mods-Ordner und löschen Sie das Duplikat bzw. die ältere Kopie — behalten Sie nur eine.",
      es: "El mismo mod está instalado dos veces. Abra la carpeta de mods y borre la copia duplicada o más antigua; deje solo una.",
      fr: "Le même mod est installé deux fois. Ouvrez le dossier des mods et supprimez le doublon ou la copie la plus ancienne — n’en gardez qu’une.",
      pl: "Ten sam mod jest zainstalowany dwa razy. Otwórz folder mods i usuń duplikat lub starszą kopię — zostaw tylko jedną.",
      pt: "O mesmo mod está instalado duas vezes. Abra a pasta de mods e apague a cópia duplicada ou mais antiga — deixe só uma.",
      tr: "Aynı mod iki kez kurulu. Mods klasörünü açın ve kopyayı ya da eski sürümü silin — yalnızca birini bırakın.",
    },
  },
  {
    id: "fabric_missing_dep",
    priority: 86,
    pattern:
      "requires (?:any |version )[^\\n]{0,200}?, which is missing|depends on mod \\{[^\\n]{0,120}?\\}, which is missing|Could not find required mod: [\\w.-]+ requires \\{(?!minecraft @)|Module [\\w.-]+ not found, required by|Could not find adapter '",
    culpritPattern: "Mod '([^']+)'",
    messages: {
      en: "A mod needs another mod that isn’t installed (missing dependency). Open the mod manager and install the required dependency, or remove the mod that needs it.",
      ru: "Моду нужен другой мод, которого нет в сборке (отсутствует зависимость). Откройте мод-менеджер и установите нужную зависимость или удалите мод, которому она требуется.",
      uk: "Моду потрібен інший мод, якого немає у збірці (відсутня залежність). Відкрийте мод-менеджер і встановіть потрібну залежність або видаліть мод, якому вона потрібна.",
      de: "Ein Mod benötigt einen anderen Mod, der nicht installiert ist (fehlende Abhängigkeit). Öffnen Sie den Mod-Manager und installieren Sie die Abhängigkeit oder entfernen Sie den Mod, der sie braucht.",
      es: "Un mod necesita otro mod que no está instalado (falta una dependencia). Abra el gestor de mods e instale la dependencia necesaria, o elimine el mod que la requiere.",
      fr: "Un mod a besoin d’un autre mod qui n’est pas installé (dépendance manquante). Ouvrez le gestionnaire de mods et installez la dépendance requise, ou supprimez le mod qui en a besoin.",
      pl: "Mod wymaga innego moda, którego nie ma w instancji (brakująca zależność). Otwórz menedżer modów i zainstaluj wymaganą zależność albo usuń mod, który jej potrzebuje.",
      pt: "Um mod precisa de outro mod que não está instalado (dependência ausente). Abra o gerenciador de mods e instale a dependência necessária, ou remova o mod que precisa dela.",
      tr: "Bir mod, kurulu olmayan başka bir moda ihtiyaç duyuyor (eksik bağımlılık). Mod yöneticisini açın ve gerekli bağımlılığı kurun ya da ona ihtiyaç duyan modu kaldırın.",
    },
  },
  {
    id: "forge_missing_dep",
    priority: 88,
    pattern:
      "Missing (?:or unsupported )?mandatory dependencies|MissingModsException|requires mods \\[[^\\]\\n]{0,200}\\] to be available|needs language provider|does not wish to run in Minecraft version",
    culpritPattern: "(?:Mod ID: '?|MissingModsException: Mod )([\\w-]+)",
    messages: {
      en: "A mod is missing a required dependency or needs a different version of one. Open the mod manager and install/update the dependency for the affected mod.",
      ru: "Моду не хватает обязательной зависимости или нужна другая её версия. Откройте мод-менеджер и установите/обновите зависимость для затронутого мода.",
      uk: "Моду бракує обов'язкової залежності або потрібна інша її версія. Відкрийте мод-менеджер і встановіть/оновіть залежність для зачепленого мода.",
      de: "Einem Mod fehlt eine erforderliche Abhängigkeit, oder er braucht eine andere Version davon. Öffnen Sie den Mod-Manager und installieren oder aktualisieren Sie die Abhängigkeit für den betroffenen Mod.",
      es: "A un mod le falta una dependencia obligatoria o necesita otra versión de ella. Abra el gestor de mods e instale o actualice la dependencia del mod afectado.",
      fr: "Il manque à un mod une dépendance obligatoire, ou il en faut une autre version. Ouvrez le gestionnaire de mods et installez ou mettez à jour la dépendance du mod concerné.",
      pl: "Modowi brakuje wymaganej zależności albo potrzebuje innej jej wersji. Otwórz menedżer modów i zainstaluj lub zaktualizuj zależność dla tego moda.",
      pt: "Falta a um mod uma dependência obrigatória, ou ele precisa de outra versão dela. Abra o gerenciador de mods e instale ou atualize a dependência do mod afetado.",
      tr: "Bir modun zorunlu bağımlılığı eksik ya da bağımlılığın farklı bir sürümü gerekiyor. Mod yöneticisini açın ve etkilenen mod için bağımlılığı kurun veya güncelleyin.",
    },
  },
  {
    id: NEOFORGE_DEP_VERSION_RULE_ID,
    priority: 89,
    // FML prints this in the player's language and wraps the ids in colour
    // codes: "Failure message: Мод §ecreate§r требует §6flywheel§r".
    pattern:
      "(?:Failure message: |Error during pre-loading phase: |\\]: |^\\s*)(?:El |Le )?(?:Mod|Мод|mod) [§\\w.-]+ (?:requires|требует|вимагає|benötigt|requiere|requiert|only supports|поддерживает только|підтримує тільки|unterstützt nur|solo es compatible con|ne prend en charge que) ",
    flags: "im",
    culpritPattern:
      "(?:Mod|Мод|mod) (?:§[0-9a-or])?([\\w.-]+?)(?:§r)? (?:requires|требует|вимагає|benötigt|requiere|requiert|only supports|поддерживает только|підтримує тільки|unterstützt nur|solo es compatible con|ne prend en charge que) ",
    messages: {
      en: "A mod needs a different version of a dependency, or the dependency is missing. Install the version it asks for, or remove one of the conflicting mods in the mod manager.",
      ru: "Моду нужна другая версия зависимости или её нет в сборке. Поставьте нужную версию зависимости или удалите один из конфликтующих модов в мод-менеджере.",
      uk: "Моду потрібна інша версія залежності або її немає у збірці. Встановіть потрібну версію залежності або видаліть один із конфліктних модів у мод-менеджері.",
      de: "Ein Mod braucht eine andere Version einer Abhängigkeit, oder die Abhängigkeit fehlt. Installieren Sie die verlangte Version oder entfernen Sie im Mod-Manager einen der Mods, die sich nicht vertragen.",
      es: "Un mod necesita otra versión de una dependencia, o la dependencia falta. Instale la versión que pide o elimine uno de los mods en conflicto en el gestor de mods.",
      fr: "Un mod a besoin d’une autre version d’une dépendance, ou la dépendance est absente. Installez la version demandée, ou supprimez l’un des mods en conflit dans le gestionnaire de mods.",
      pl: "Mod potrzebuje innej wersji zależności albo tej zależności brakuje. Zainstaluj wymaganą wersję albo usuń jeden z kolidujących modów w menedżerze modów.",
      pt: "Um mod precisa de outra versão de uma dependência, ou a dependência está ausente. Instale a versão pedida ou remova um dos mods em conflito no gerenciador de mods.",
      tr: "Bir mod, bir bağımlılığın farklı bir sürümüne ihtiyaç duyuyor ya da bağımlılık eksik. İstenen sürümü kurun veya mod yöneticisinden çakışan modlardan birini kaldırın.",
    },
  },
  {
    id: "mixin_error",
    priority: 35,
    pattern:
      "MixinApplyError|Caused by: [\\w.$]*InvalidMixinException|(?:FATAL|ERROR)\\][^\\n]{0,40}?Mixin apply for mod [\\w-]+ failed|Mixin transformation of [\\w.$/]+ failed|Critical injection failure|MixinTransformerError|Mixin apply failed [\\w.-]+\\.json|Error parsing or using Mixin config",
    culpritPattern: "(?:Mixin apply for mod|from mod|for mod) ([\\w-]+)",
    messages: {
      en: "A mod is incompatible with this game version or with another mod. Update or disable it.",
      ru: "Мод несовместим с этой версией игры или с другим модом. Обновите или отключите его.",
      uk: "Мод несумісний із цією версією гри або з іншим модом. Оновіть або вимкніть його.",
      de: "Ein Mod ist mit dieser Spielversion oder einem anderen Mod nicht kompatibel. Aktualisieren oder deaktivieren Sie ihn.",
      es: "Un mod no es compatible con esta versión del juego o con otro mod. Actualícelo o desactívelo.",
      fr: "Un mod est incompatible avec cette version du jeu ou avec un autre mod. Mettez-le à jour ou désactivez-le.",
      pl: "Mod jest niezgodny z tą wersją gry lub z innym modem. Zaktualizuj go albo wyłącz.",
      pt: "Um mod não é compatível com esta versão do jogo ou com outro mod. Atualize-o ou desative-o.",
      tr: "Bir mod bu oyun sürümüyle veya başka bir modla uyumsuz. Güncelleyin ya da devre dışı bırakın.",
    },
  },
  {
    id: "mod_resolution",
    priority: 84,
    pattern:
      "ModResolutionException|Incompatible mods found|Mod resolution (?:failed|encountered an incompatible mod set)|is incompatible with [^\\n]{0,80}?mod '|but only the wrong version is present|NEG_HARD_DEP",
    culpritPattern: "Mod '([^']+)'",
    messages: {
      en: "Some installed mods can’t work together (incompatible versions or a conflict). Update the affected mods to matching versions, or remove one of them in the mod manager.",
      ru: "Некоторые установленные моды не могут работать вместе (несовместимые версии или конфликт). Обновите затронутые моды до совместимых версий или удалите один из них в мод-менеджере.",
      uk: "Деякі встановлені моди не можуть працювати разом (несумісні версії або конфлікт). Оновіть зачеплені моди до сумісних версій або видаліть один із них у мод-менеджері.",
      de: "Einige installierte Mods funktionieren nicht zusammen (inkompatible Versionen oder ein Konflikt). Aktualisieren Sie die betroffenen Mods auf passende Versionen oder entfernen Sie einen davon im Mod-Manager.",
      es: "Algunos mods instalados no pueden funcionar juntos (versiones incompatibles o un conflicto). Actualice los mods afectados a versiones compatibles o elimine uno de ellos en el gestor de mods.",
      fr: "Certains mods installés ne peuvent pas fonctionner ensemble (versions incompatibles ou conflit). Passez les mods concernés à des versions compatibles, ou supprimez l’un d’eux dans le gestionnaire de mods.",
      pl: "Niektóre zainstalowane mody nie mogą działać razem (niezgodne wersje lub konflikt). Zaktualizuj te mody do pasujących wersji albo usuń jeden z nich w menedżerze modów.",
      pt: "Alguns mods instalados não funcionam juntos (versões incompatíveis ou um conflito). Atualize os mods afetados para versões compatíveis ou remova um deles no gerenciador de mods.",
      tr: "Kurulu bazı modlar birlikte çalışamıyor (uyumsuz sürümler veya çakışma). Etkilenen modları uyumlu sürümlere güncelleyin ya da mod yöneticisinden birini kaldırın.",
    },
  },
  {
    id: "ticking_entity",
    priority: 45,
    pattern:
      "Ticking entity|Ticking block entity|Ticking player|Entity being ticked",
    culpritPattern: "Entity Type: ([\\w:-]+)",
    messages: {
      en: "A corrupted entity or block in the world is crashing the game (“ticking entity”). Usually a mod bug — try updating mods; in singleplayer, restoring a world backup helps.",
      ru: "Повреждённая сущность или блок в мире роняет игру («ticking entity»). Обычно это баг мода — обновите моды; в одиночной игре поможет восстановление мира из бэкапа.",
      uk: "Пошкоджена сутність або блок у світі валить гру («ticking entity»). Зазвичай це баг мода — оновіть моди; в одиночній грі допоможе відновлення світу з бекапа.",
      de: "Ein beschädigtes Objekt oder ein Block in der Welt bringt das Spiel zum Absturz („ticking entity“). Meist ist es ein Mod-Fehler — aktualisieren Sie die Mods; im Einzelspieler hilft es, ein Backup der Welt wiederherzustellen.",
      es: "Una entidad o un bloque dañado en el mundo hace que el juego se cierre («ticking entity»). Suele ser un error de un mod: pruebe a actualizar los mods; en un jugador, restaurar una copia de seguridad del mundo ayuda.",
      fr: "Une entité ou un bloc corrompu dans le monde fait planter le jeu (« ticking entity »). C’est souvent un bug de mod : essayez de mettre les mods à jour ; en solo, restaurer une sauvegarde du monde aide.",
      pl: "Uszkodzony byt lub blok w świecie powoduje awarię gry („ticking entity”). Zwykle to błąd moda — spróbuj zaktualizować mody; w trybie jednoosobowym pomaga przywrócenie kopii zapasowej świata.",
      pt: "Uma entidade ou um bloco corrompido no mundo está travando o jogo (“ticking entity”). Geralmente é um bug de mod — tente atualizar os mods; no modo um jogador, restaurar um backup do mundo ajuda.",
      tr: "Dünyadaki bozuk bir varlık veya blok oyunu çökertiyor (“ticking entity”). Genellikle bir mod hatasıdır — modları güncellemeyi deneyin; tek oyunculuda dünya yedeğini geri yüklemek işe yarar.",
    },
  },
  {
    id: "stack_overflow",
    priority: 60,
    pattern: "java\\.lang\\.StackOverflowError",
    messages: {
      en: "Infinite loop between mods (StackOverflowError). Disable recently added mods one by one to find the conflict.",
      ru: "Бесконечный цикл между модами (StackOverflowError). Отключайте недавно добавленные моды по одному, чтобы найти конфликт.",
      uk: "Нескінченний цикл між модами (StackOverflowError). Вимикайте нещодавно додані моди по одному, щоб знайти конфлікт.",
      de: "Endlosschleife zwischen Mods (StackOverflowError). Deaktivieren Sie kürzlich hinzugefügte Mods nacheinander, um den Konflikt zu finden.",
      es: "Bucle infinito entre mods (StackOverflowError). Desactive uno por uno los mods añadidos recientemente para encontrar el conflicto.",
      fr: "Boucle infinie entre des mods (StackOverflowError). Désactivez un par un les mods ajoutés récemment pour trouver le conflit.",
      pl: "Nieskończona pętla między modami (StackOverflowError). Wyłączaj po kolei ostatnio dodane mody, aby znaleźć konflikt.",
      pt: "Loop infinito entre mods (StackOverflowError). Desative um por um os mods adicionados recentemente para encontrar o conflito.",
      tr: "Modlar arasında sonsuz döngü (StackOverflowError). Çakışmayı bulmak için son eklenen modları tek tek devre dışı bırakın.",
    },
  },
  {
    id: "missing_registries",
    priority: 82,
    pattern:
      "MissingMappingsException|Missing required registries|detected missing registry entries|missing entries in this save|This world was saved with mod (?!minecraft )[\\w.-]+ which appears to be missing",
    messages: {
      en: "The world contains blocks/items from mods that are no longer installed. Re-add the removed mods or use a world backup.",
      ru: "В мире есть блоки/предметы модов, которых больше нет в сборке. Верните удалённые моды или восстановите мир из бэкапа.",
      uk: "У світі є блоки/предмети модів, яких більше немає в збірці. Поверніть видалені моди або відновіть світ із бекапа.",
      de: "Die Welt enthält Blöcke oder Gegenstände aus Mods, die nicht mehr installiert sind. Fügen Sie die entfernten Mods wieder hinzu oder verwenden Sie ein Backup der Welt.",
      es: "El mundo contiene bloques u objetos de mods que ya no están instalados. Vuelva a añadir los mods eliminados o use una copia de seguridad del mundo.",
      fr: "Le monde contient des blocs ou des objets de mods qui ne sont plus installés. Réinstallez les mods supprimés ou utilisez une sauvegarde du monde.",
      pl: "Świat zawiera bloki lub przedmioty z modów, których już nie ma. Dodaj z powrotem usunięte mody albo użyj kopii zapasowej świata.",
      pt: "O mundo contém blocos ou itens de mods que não estão mais instalados. Adicione de volta os mods removidos ou use um backup do mundo.",
      tr: "Dünya, artık kurulu olmayan modlara ait bloklar veya eşyalar içeriyor. Kaldırılan modları yeniden ekleyin ya da dünya yedeğini kullanın.",
    },
  },
  {
    id: "watchdog",
    priority: 45,
    pattern:
      "ServerHangWatchdog|ServerWatchdog detected|single server tick took [\\d.]+ seconds",
    messages: {
      en: "The game froze on a heavy tick and was killed by the watchdog. Usually an overloaded mod, a chunk with too many entities, or heavy redstone.",
      ru: "Игра зависла на тяжёлом тике и была остановлена watchdog'ом. Обычно виноват перегруженный мод, чанк с кучей сущностей или тяжёлая редстоун-схема.",
      uk: "Гра зависла на важкому тику й була зупинена watchdog'ом. Зазвичай винен перевантажений мод, чанк із купою сутностей або важка редстоун-схема.",
      de: "Das Spiel ist bei einem schweren Tick eingefroren und wurde vom Watchdog beendet. Meist liegt es an einem überlasteten Mod, einem Chunk mit zu vielen Objekten oder aufwendiger Redstone-Technik.",
      es: "El juego se congeló en un tick pesado y el watchdog lo cerró. Suele deberse a un mod sobrecargado, un chunk con demasiadas entidades o mucha redstone.",
      fr: "Le jeu s’est figé sur un tick trop lourd et a été arrêté par le watchdog. Le plus souvent : un mod surchargé, un chunk avec trop d’entités ou beaucoup de redstone.",
      pl: "Gra zawiesiła się na ciężkim ticku i została zamknięta przez watchdog. Zwykle to przeciążony mod, chunk ze zbyt dużą liczbą bytów albo rozbudowany redstone.",
      pt: "O jogo congelou em um tick pesado e foi encerrado pelo watchdog. Geralmente é um mod sobrecarregado, um chunk com entidades demais ou muita redstone.",
      tr: "Oyun ağır bir tick sırasında dondu ve watchdog tarafından kapatıldı. Genellikle aşırı yüklenen bir mod, çok fazla varlık içeren bir yığın veya yoğun redstone yüzündendir.",
    },
  },
  {
    id: "auth_invalid_session",
    priority: 70,
    pattern:
      "(?<!against Realms server: |with message ')Invalid session|(?<!\\): |lost connection: )Failed to verify username|Authentication servers are down|Не удалось проверить имя пользователя",
    messages: {
      en: "The game session expired. Re-select your account in the launcher (or re-login) and start the game again.",
      ru: "Игровая сессия устарела. Перевыберите аккаунт в лаунчере (или перезайдите в него) и запустите игру снова.",
      uk: "Ігрова сесія застаріла. Перевиберіть акаунт у лаунчері (або перезайдіть у нього) і запустіть гру знову.",
      de: "Die Spielsitzung ist abgelaufen. Wählen Sie Ihr Konto im Launcher erneut aus (oder melden Sie sich neu an) und starten Sie das Spiel noch einmal.",
      es: "La sesión de juego caducó. Vuelva a elegir su cuenta en el launcher (o inicie sesión de nuevo) y abra el juego otra vez.",
      fr: "La session de jeu a expiré. Resélectionnez votre compte dans le launcher (ou reconnectez-vous) et relancez le jeu.",
      pl: "Sesja gry wygasła. Wybierz ponownie konto w launcherze (lub zaloguj się jeszcze raz) i uruchom grę ponownie.",
      pt: "A sessão do jogo expirou. Selecione sua conta de novo no launcher (ou entre novamente) e inicie o jogo outra vez.",
      tr: "Oyun oturumunun süresi doldu. Başlatıcıda hesabınızı yeniden seçin (veya yeniden giriş yapın) ve oyunu tekrar başlatın.",
    },
  },
  {
    // FoxLoader (ReIndev) downloads its own libraries and the game on the
    // first start; a dropped or stalled transfer ends the launch with this
    // (GRB-YCRF-0VPP). Files already downloaded are kept, so another start
    // carries on from where it stopped.
    id: "loader_download_failed",
    priority: 96,
    allPatterns: [
      "RuntimeException: Cannot download [\\w.\\-]+:[\\w.\\-]+:\\S+",
      "Caused by: (?:java\\.net\\.(?:SocketTimeoutException|UnknownHostException|ConnectException|SocketException|NoRouteToHostException)|javax\\.net\\.ssl\\.SSL\\w*Exception)",
    ],
    flags: "",
    messages: {
      en: "FoxLoader could not download its files on the first start: the connection dropped. Start the game again, the files already downloaded are kept. If it fails again, check your internet connection or turn on a VPN for the first start.",
      ru: "FoxLoader не смог скачать свои файлы при первом запуске: оборвалось соединение. Запустите игру ещё раз, уже скачанные файлы сохраняются. Если снова не выйдет, проверьте интернет или включите VPN на время первого запуска.",
      uk: "FoxLoader не зміг завантажити свої файли під час першого запуску: обірвалося з’єднання. Запустіть гру ще раз, уже завантажені файли зберігаються. Якщо знову не вийде, перевірте інтернет або ввімкніть VPN на час першого запуску.",
      de: "FoxLoader konnte beim ersten Start seine Dateien nicht herunterladen: Die Verbindung brach ab. Starten Sie das Spiel erneut, bereits heruntergeladene Dateien bleiben erhalten. Klappt es wieder nicht, prüfen Sie die Internetverbindung oder schalten Sie für den ersten Start ein VPN ein.",
      es: "FoxLoader no pudo descargar sus archivos en el primer inicio: se cortó la conexión. Vuelva a iniciar el juego, los archivos ya descargados se conservan. Si vuelve a fallar, compruebe la conexión a internet o active una VPN para el primer inicio.",
      fr: "FoxLoader n’a pas pu télécharger ses fichiers au premier lancement : la connexion a été coupée. Relancez le jeu, les fichiers déjà téléchargés sont conservés. Si cela échoue encore, vérifiez la connexion Internet ou activez un VPN pour le premier lancement.",
      pl: "FoxLoader nie mógł pobrać swoich plików przy pierwszym uruchomieniu: połączenie zostało przerwane. Uruchom grę ponownie, pobrane już pliki zostają. Jeśli znów się nie uda, sprawdź połączenie z internetem albo włącz VPN na czas pierwszego uruchomienia.",
      pt: "O FoxLoader não conseguiu baixar seus arquivos na primeira inicialização: a conexão caiu. Inicie o jogo novamente, os arquivos já baixados são mantidos. Se falhar de novo, verifique a conexão com a internet ou ative uma VPN para a primeira inicialização.",
      tr: "FoxLoader ilk açılışta kendi dosyalarını indiremedi: bağlantı koptu. Oyunu yeniden başlatın, indirilmiş dosyalar korunur. Yine olmazsa internet bağlantınızı kontrol edin veya ilk açılış için VPN'i açın.",
    },
  },
  {
    id: "auth_server_unreachable",
    priority: 97,
    pattern: "\\[authlib-injector\\] \\[ERROR\\] Failed to fetch metadata",
    flags: "",
    messages: {
      en: "The account login server (Ely.by, LittleSkin or Grubie) did not respond, so the game could not start. Check your internet connection and VPN, then start the game again.",
      ru: "Сервер входа аккаунта (Ely.by, LittleSkin или Grubie) не ответил, поэтому игра не запустилась. Проверьте подключение к интернету и VPN и запустите игру снова.",
      uk: "Сервер входу акаунта (Ely.by, LittleSkin або Grubie) не відповів, тому гра не запустилася. Перевірте підключення до інтернету та VPN і запустіть гру знову.",
      de: "Der Anmeldeserver des Kontos (Ely.by, LittleSkin oder Grubie) hat nicht geantwortet, daher konnte das Spiel nicht starten. Prüfen Sie die Internetverbindung und das VPN und starten Sie das Spiel erneut.",
      es: "El servidor de inicio de sesión de la cuenta (Ely.by, LittleSkin o Grubie) no respondió, así que el juego no pudo iniciarse. Compruebe la conexión a internet y la VPN y vuelva a iniciar el juego.",
      fr: "Le serveur de connexion du compte (Ely.by, LittleSkin ou Grubie) n’a pas répondu, le jeu n’a donc pas pu démarrer. Vérifiez la connexion Internet et le VPN, puis relancez le jeu.",
      pl: "Serwer logowania konta (Ely.by, LittleSkin lub Grubie) nie odpowiedział, więc gra się nie uruchomiła. Sprawdź połączenie z internetem i VPN, a potem uruchom grę ponownie.",
      pt: "O servidor de login da conta (Ely.by, LittleSkin ou Grubie) não respondeu, então o jogo não pôde iniciar. Verifique a conexão com a internet e a VPN e inicie o jogo novamente.",
      tr: "Hesabın giriş sunucusu (Ely.by, LittleSkin veya Grubie) yanıt vermedi, bu yüzden oyun başlatılamadı. İnternet bağlantınızı ve VPN'i kontrol edip oyunu yeniden başlatın.",
    },
  },
  {
    id: VULKAN_STARTUP_RULE_ID,
    priority: 67,
    pattern:
      "\\bat \\S{0,60}?renderpearl\\.backend\\.vulkan\\.(?!VulkanBackend\\.loadLibrary|VulkanInstance\\.<init>)|(?<!mvk-warn\\] )VK_ERROR_[A-Z_]{3,}|client API set to GLFW_NO_API|vkCreate\\w+SurfaceKHR failed",
    flags: "",
    messages: VULKAN_STARTUP_MESSAGES,
  },
  {
    id: "gl_error",
    priority: 66,
    pattern:
      "Failed to create display|does not appear to support OpenGL|Couldn't set pixel format|ail to create window|Pixel format not accelerated|Failed to create backend OpenGL|Could not make context current|Couldn't find matching (?:GLX visual|EGL config)|Failed to create (?:a GLFW window|(?:the )?OpenGL context)|GLFW error 6554[2-5]: (?!Vulkan)",
    messages: {
      en: "Graphics driver problem. Update your GPU driver and try again.",
      ru: "Проблема с видеодрайвером. Обновите драйвер видеокарты и попробуйте снова.",
      uk: "Проблема з відеодрайвером. Оновіть драйвер відеокарти та спробуйте знову.",
      de: "Problem mit dem Grafiktreiber. Aktualisieren Sie den Grafikkartentreiber und versuchen Sie es erneut.",
      es: "Problema con el controlador gráfico. Actualice el controlador de la tarjeta gráfica e inténtelo de nuevo.",
      fr: "Problème de pilote graphique. Mettez à jour le pilote de votre carte graphique et réessayez.",
      pl: "Problem ze sterownikiem grafiki. Zaktualizuj sterownik karty graficznej i spróbuj ponownie.",
      pt: "Problema no driver de vídeo. Atualize o driver da placa de vídeo e tente de novo.",
      tr: "Ekran kartı sürücüsü sorunu. Ekran kartı sürücünüzü güncelleyin ve tekrar deneyin.",
    },
  },
  {
    id: "linux_xrandr_missing",
    priority: 70,
    pattern: "LinuxDisplay\\.getAvailableDisplayModes",
    messages: {
      en: "Older Minecraft versions on Linux need the xrandr tool. Install it (x11-xserver-utils on Ubuntu, Debian and Mint, xrandr on Fedora, xorg-xrandr on Arch) and start the game again.",
      ru: "Старым версиям Minecraft на Linux нужна утилита xrandr. Установите её (пакет x11-xserver-utils в Ubuntu, Debian и Mint, xrandr в Fedora, xorg-xrandr в Arch) и запустите игру снова.",
      uk: "Старим версіям Minecraft на Linux потрібна утиліта xrandr. Встановіть її (пакет x11-xserver-utils в Ubuntu, Debian і Mint, xrandr у Fedora, xorg-xrandr в Arch) і запустіть гру знову.",
      de: "Ältere Minecraft-Versionen benötigen unter Linux das Programm xrandr. Installieren Sie es (x11-xserver-utils unter Ubuntu, Debian und Mint, xrandr unter Fedora, xorg-xrandr unter Arch) und starten Sie das Spiel erneut.",
      es: "Las versiones antiguas de Minecraft en Linux necesitan la herramienta xrandr. Instálela (x11-xserver-utils en Ubuntu, Debian y Mint, xrandr en Fedora, xorg-xrandr en Arch) y vuelva a iniciar el juego.",
      fr: "Les anciennes versions de Minecraft sous Linux ont besoin de l’outil xrandr. Installez-le (x11-xserver-utils sur Ubuntu, Debian et Mint, xrandr sur Fedora, xorg-xrandr sur Arch) et relancez le jeu.",
      pl: "Starsze wersje Minecrafta na Linuksie wymagają narzędzia xrandr. Zainstaluj je (x11-xserver-utils w Ubuntu, Debianie i Mincie, xrandr w Fedorze, xorg-xrandr w Archu) i uruchom grę ponownie.",
      pt: "Versões antigas do Minecraft no Linux precisam da ferramenta xrandr. Instale-a (x11-xserver-utils no Ubuntu, Debian e Mint, xrandr no Fedora, xorg-xrandr no Arch) e inicie o jogo de novo.",
      tr: "Linux’ta eski Minecraft sürümleri xrandr aracına ihtiyaç duyar. Kurun (Ubuntu, Debian ve Mint’te x11-xserver-utils, Fedora’da xrandr, Arch’ta xorg-xrandr) ve oyunu yeniden başlatın.",
    },
  },
  {
    id: "disk_full",
    priority: 78,
    pattern:
      "There is not enough space on the disk|No space left on device|Недостаточно места на диске",
    messages: {
      en: "The disk is full — the game cannot save data. Free up disk space.",
      ru: "Диск заполнен — игре некуда сохранять данные. Освободите место на диске.",
      uk: "Диск заповнений — грі нікуди зберігати дані. Звільніть місце на диску.",
      de: "Der Datenträger ist voll — das Spiel kann keine Daten speichern. Geben Sie Speicherplatz frei.",
      es: "El disco está lleno: el juego no puede guardar datos. Libere espacio en el disco.",
      fr: "Le disque est plein — le jeu ne peut pas enregistrer de données. Libérez de l’espace disque.",
      pl: "Dysk jest pełny — gra nie może zapisać danych. Zwolnij miejsce na dysku.",
      pt: "O disco está cheio — o jogo não consegue salvar dados. Libere espaço em disco.",
      tr: "Disk dolu — oyun verileri kaydedemiyor. Diskte yer açın.",
    },
  },
  {
    id: "access_denied",
    priority: 76,
    pattern:
      "java\\.io\\.IOException: Access is denied|AccessDeniedException|Отказано в доступе",
    messages: {
      en: "Windows blocked access to game files. Add the launcher folder to your antivirus exclusions and check folder permissions.",
      ru: "Windows заблокировала доступ к файлам игры. Добавьте папку лаунчера в исключения антивируса и проверьте права на папку.",
      uk: "Windows заблокувала доступ до файлів гри. Додайте теку лаунчера у винятки антивіруса та перевірте права на теку.",
      de: "Windows hat den Zugriff auf Spieldateien blockiert. Fügen Sie den Launcher-Ordner zu den Ausnahmen Ihres Virenscanners hinzu und prüfen Sie die Ordnerberechtigungen.",
      es: "Windows bloqueó el acceso a los archivos del juego. Añada la carpeta del launcher a las exclusiones del antivirus y revise los permisos de la carpeta.",
      fr: "Windows a bloqué l’accès aux fichiers du jeu. Ajoutez le dossier du launcher aux exclusions de votre antivirus et vérifiez les autorisations du dossier.",
      pl: "Windows zablokował dostęp do plików gry. Dodaj folder launchera do wyjątków antywirusa i sprawdź uprawnienia folderu.",
      pt: "O Windows bloqueou o acesso aos arquivos do jogo. Adicione a pasta do launcher às exclusões do antivírus e verifique as permissões da pasta.",
      tr: "Windows oyun dosyalarına erişimi engelledi. Başlatıcı klasörünü antivirüs istisnalarına ekleyin ve klasör izinlerini kontrol edin.",
    },
  },
  {
    id: "world_corrupt",
    priority: 72,
    pattern:
      "ChunkIoLoadFailure|Failed to load level(?! data or datapacks)|Corrupted chunk|RegionFile .* corrupt",
    messages: {
      en: "The world save looks corrupted. Restore the world from a backup; mods that touch world generation are the usual cause.",
      ru: "Сохранение мира повреждено. Восстановите мир из бэкапа; обычно виноваты моды, меняющие генерацию мира.",
      uk: "Збереження світу пошкоджене. Відновіть світ із бекапа; зазвичай винні моди, що змінюють генерацію світу.",
      de: "Der Weltspeicherstand scheint beschädigt zu sein. Stellen Sie die Welt aus einem Backup wieder her; meist sind Mods schuld, die die Weltgenerierung verändern.",
      es: "El guardado del mundo parece dañado. Restaure el mundo desde una copia de seguridad; la causa habitual son los mods que modifican la generación del mundo.",
      fr: "La sauvegarde du monde semble corrompue. Restaurez le monde depuis une sauvegarde ; les mods qui modifient la génération du monde en sont la cause habituelle.",
      pl: "Zapis świata wygląda na uszkodzony. Przywróć świat z kopii zapasowej; zwykle przyczyną są mody zmieniające generowanie świata.",
      pt: "O save do mundo parece corrompido. Restaure o mundo a partir de um backup; a causa costuma ser mods que mexem na geração do mundo.",
      tr: "Dünya kaydı bozuk görünüyor. Dünyayı bir yedekten geri yükleyin; genellikle dünya oluşturmayı değiştiren modlar buna neden olur.",
    },
  },
  {
    id: "corrupted_files",
    priority: 85,
    pattern:
      'Invalid or corrupt jarfile|error in opening zip file|end of ZLIB input stream|zip END header not found|zip file is empty|failed to read properly|Error analyzing |Could not find or load main class|Hauptklasse \\S+ konnte nicht|загрузить основной класс|launch target fmlclient|Missing minecraft resource|Invalid paths argument|SHA1 digest error|Failed to locate library: lwjgl|find net/minecraft/client/Minecraft\\.class|(?:NoClassDefFoundError|ClassNotFoundException): org[/.]lwjgl[/.]',
    // A missing class of a mod is a missing dependency or a mod made for
    // another version, which checking integrity cannot fix; a missing LWJGL
    // class means the game's own libraries are damaged.
    culpritPattern: "(?:corrupt jarfile|opening zip file)\\s+\\S*?([^\\s/\\\\:]+\\.jar)",
    messages: {
      en: "A game or mod file is damaged and won’t open (corrupted .jar/archive). If a file is named below, delete and re-download that mod; otherwise run “Check integrity” in the version settings to restore game files.",
      ru: "Файл игры или мода повреждён и не открывается (битый .jar/архив). Если файл указан ниже — удалите и скачайте этот мод заново; иначе запустите «Проверку целостности» в настройках сборки, чтобы восстановить файлы игры.",
      uk: "Файл гри або мода пошкоджений і не відкривається (битий .jar/архів). Якщо файл указано нижче — видаліть і завантажте цей мод заново; інакше запустіть «Перевірку цілісності» в налаштуваннях збірки, щоб відновити файли гри.",
      de: "Eine Spiel- oder Mod-Datei ist beschädigt und lässt sich nicht öffnen (defekte .jar-Datei oder defektes Archiv). Wenn unten eine Datei genannt ist, löschen Sie diesen Mod und laden Sie ihn neu herunter; andernfalls starten Sie „Integrität prüfen“ in den Versionseinstellungen, um die Spieldateien wiederherzustellen.",
      es: "Un archivo del juego o de un mod está dañado y no se abre (.jar o archivo comprimido corrupto). Si abajo aparece un archivo, borre ese mod y descárguelo de nuevo; si no, ejecute «Comprobar integridad» en la configuración de la versión para restaurar los archivos del juego.",
      fr: "Un fichier du jeu ou d’un mod est endommagé et ne s’ouvre pas (.jar ou archive corrompu). Si un fichier est indiqué ci-dessous, supprimez ce mod et retéléchargez-le ; sinon, lancez « Vérifier l’intégrité » dans les paramètres de la version pour restaurer les fichiers du jeu.",
      pl: "Plik gry lub moda jest uszkodzony i nie daje się otworzyć (uszkodzony .jar lub archiwum). Jeśli poniżej podano plik, usuń ten mod i pobierz go ponownie; w przeciwnym razie uruchom „Sprawdź integralność” w ustawieniach wersji, aby przywrócić pliki gry.",
      pt: "Um arquivo do jogo ou de um mod está danificado e não abre (.jar ou arquivo compactado corrompido). Se um arquivo aparecer abaixo, apague esse mod e baixe-o de novo; caso contrário, execute “Verificar integridade” nas configurações da versão para restaurar os arquivos do jogo.",
      tr: "Bir oyun veya mod dosyası hasarlı ve açılmıyor (bozuk .jar/arşiv). Aşağıda bir dosya adı varsa o modu silip yeniden indirin; yoksa oyun dosyalarını geri yüklemek için sürüm ayarlarında “Bütünlüğü denetle” işlemini çalıştırın.",
    },
  },
  {
    // F3+C held for ten seconds: the player asked for this crash.
    id: "manual_debug_crash",
    priority: 99,
    pattern: "Manually triggered debug crash",
    flags: "",
    messages: {
      en: "This is not an error: the game was closed on purpose with the debug key combination (F3+C held for 10 seconds). Just start the game again.",
      ru: "Это не ошибка: игру закрыли намеренно сочетанием отладочных клавиш (F3+C, удержание 10 секунд). Просто запустите игру снова.",
      uk: "Це не помилка: гру закрили навмисно комбінацією клавіш налагодження (F3+C, утримання 10 секунд). Просто запустіть гру знову.",
      de: "Das ist kein Fehler: Das Spiel wurde absichtlich mit der Debug-Tastenkombination beendet (F3+C 10 Sekunden lang gedrückt). Starten Sie das Spiel einfach erneut.",
      es: "No es un error: el juego se cerró a propósito con la combinación de teclas de depuración (F3+C mantenidas 10 segundos). Simplemente vuelva a iniciar el juego.",
      fr: "Ce n’est pas une erreur : le jeu a été fermé volontairement avec la combinaison de touches de débogage (F3+C maintenues 10 secondes). Relancez simplement le jeu.",
      pl: "To nie błąd: gra została zamknięta celowo kombinacją klawiszy debugowania (F3+C przytrzymane przez 10 sekund). Po prostu uruchom grę ponownie.",
      pt: "Isto não é um erro: o jogo foi fechado de propósito com a combinação de teclas de depuração (F3+C seguradas por 10 segundos). Basta iniciar o jogo de novo.",
      tr: "Bu bir hata değil: oyun hata ayıklama tuş birleşimiyle bilerek kapatıldı (F3+C 10 saniye basılı tutuldu). Oyunu yeniden başlatmanız yeterli.",
    },
  },
  {
    // The JVM could not set aside the heap, so nothing of the game ran.
    id: JVM_HEAP_RESERVE_RULE_ID,
    priority: 98,
    pattern:
      "Could not reserve enough space for (?:\\d+KB )?object heap|Invalid (?:maximum|initial) heap size|Initial heap size set to a larger value than the maximum heap size|exceeds the maximum representable size",
    messages: {
      en: "Java could not set aside the memory given to the game, so the game did not start. Lower the memory limit in the launcher settings. If you chose Java by hand, set it back to automatic: a 32-bit Java cannot use more than about 1.5 GB.",
      ru: "Java не смогла выделить игре заданный объём памяти, и игра не запустилась. Уменьшите лимит памяти в настройках лаунчера. Если Java выбрана вручную, верните автоматический выбор: 32-битная Java не может использовать больше примерно 1,5 ГБ.",
      uk: "Java не змогла виділити грі заданий обсяг пам'яті, і гра не запустилася. Зменште ліміт пам'яті в налаштуваннях лаунчера. Якщо Java вибрано вручну, поверніть автоматичний вибір: 32-бітна Java не може використовувати більше приблизно 1,5 ГБ.",
      de: "Java konnte den für das Spiel eingestellten Arbeitsspeicher nicht reservieren, daher startete das Spiel nicht. Verringern Sie das Speicherlimit in den Launcher-Einstellungen. Wenn Sie Java manuell gewählt haben, stellen Sie es wieder auf automatisch: Ein 32-Bit-Java kann höchstens etwa 1,5 GB nutzen.",
      es: "Java no pudo reservar la memoria asignada al juego, así que el juego no se inició. Reduzca el límite de memoria en la configuración del launcher. Si eligió Java a mano, vuelva a ponerlo en automático: un Java de 32 bits no puede usar más de unos 1,5 GB.",
      fr: "Java n’a pas pu réserver la mémoire attribuée au jeu, qui n’a donc pas démarré. Réduisez la limite de mémoire dans les paramètres du launcher. Si vous avez choisi Java manuellement, remettez-le en automatique : un Java 32 bits ne peut pas utiliser plus d’environ 1,5 Go.",
      pl: "Java nie mogła zarezerwować pamięci przydzielonej grze, więc gra się nie uruchomiła. Zmniejsz limit pamięci w ustawieniach launchera. Jeśli Java została wybrana ręcznie, przywróć wybór automatyczny: 32-bitowa Java nie może użyć więcej niż około 1,5 GB.",
      pt: "O Java não conseguiu reservar a memória definida para o jogo, então o jogo não iniciou. Diminua o limite de memória nas configurações do launcher. Se você escolheu o Java manualmente, volte para o automático: um Java de 32 bits não usa mais que cerca de 1,5 GB.",
      tr: "Java oyuna ayrılan belleği ayıramadı, bu yüzden oyun başlamadı. Başlatıcı ayarlarından bellek sınırını düşürün. Java'yı elle seçtiyseniz otomatik seçime geri dönün: 32 bit Java yaklaşık 1,5 GB'tan fazlasını kullanamaz.",
    },
  },
  {
    // The computer, not the game's heap, ran out of memory (hs_err header).
    id: NATIVE_MEMORY_RULE_ID,
    priority: 92,
    pattern:
      "insufficient memory for the Java Runtime Environment|Native memory allocation \\((?:mmap|malloc)\\) failed|OutOfMemoryError: unable to create (?:new )?native thread",
    messages: {
      en: "The computer ran out of free memory, so Java could not get more. Close other programs (browser, Discord). If the game’s memory limit is close to all of the computer’s RAM, lower it in the launcher settings. On Windows, make sure the page file is turned on.",
      ru: "Компьютеру не хватило свободной памяти, и Java не смогла получить больше. Закройте другие программы (браузер, Discord). Если лимит памяти игры почти равен всей памяти компьютера, уменьшите его в настройках лаунчера. В Windows проверьте, что включён файл подкачки.",
      uk: "Комп'ютеру забракло вільної пам'яті, і Java не змогла отримати більше. Закрийте інші програми (браузер, Discord). Якщо ліміт пам'яті гри майже дорівнює всій пам'яті комп'ютера, зменште його в налаштуваннях лаунчера. У Windows перевірте, що файл підкачки ввімкнено.",
      de: "Dem Computer ist der freie Arbeitsspeicher ausgegangen, daher konnte Java keinen weiteren bekommen. Schließen Sie andere Programme (Browser, Discord). Liegt das Speicherlimit des Spiels nahe am gesamten Arbeitsspeicher des Computers, verringern Sie es in den Launcher-Einstellungen. Prüfen Sie unter Windows, dass die Auslagerungsdatei aktiviert ist.",
      es: "El equipo se quedó sin memoria libre y Java no pudo obtener más. Cierre otros programas (navegador, Discord). Si el límite de memoria del juego está cerca de toda la RAM del equipo, redúzcalo en la configuración del launcher. En Windows, compruebe que el archivo de paginación esté activado.",
      fr: "L’ordinateur n’avait plus de mémoire libre et Java n’a pas pu en obtenir davantage. Fermez les autres programmes (navigateur, Discord). Si la limite de mémoire du jeu est proche de toute la RAM de l’ordinateur, réduisez-la dans les paramètres du launcher. Sous Windows, vérifiez que le fichier d’échange est activé.",
      pl: "Komputerowi zabrakło wolnej pamięci i Java nie mogła dostać więcej. Zamknij inne programy (przeglądarkę, Discord). Jeśli limit pamięci gry jest bliski całej pamięci RAM komputera, zmniejsz go w ustawieniach launchera. W Windows sprawdź, czy plik stronicowania jest włączony.",
      pt: "O computador ficou sem memória livre e o Java não conseguiu obter mais. Feche outros programas (navegador, Discord). Se o limite de memória do jogo estiver perto de toda a RAM do computador, diminua-o nas configurações do launcher. No Windows, verifique se o arquivo de paginação está ativado.",
      tr: "Bilgisayarın boş belleği bitti, bu yüzden Java daha fazla bellek alamadı. Diğer programları (tarayıcı, Discord) kapatın. Oyunun bellek sınırı bilgisayarın toplam RAM'ine yakınsa başlatıcı ayarlarından düşürün. Windows'ta sayfa dosyasının açık olduğundan emin olun.",
    },
  },
  {
    // A mod's manifest asks LaunchWrapper for the Mixin tweaker, and no
    // mod in a 1.7.10 or 1.12.2 instance ships it.
    id: "mixin_bootstrap_missing",
    priority: 85,
    pattern:
      "ClassNotFoundException: org\\.spongepowered\\.asm\\.launch\\.Mixin(?:Tweaker|Bootstrap)",
    flags: "",
    messages: {
      en: "A mod needs the Mixin library, which this Forge instance does not have. Install a Mixin loader mod from the mod manager: UniMixins for 1.7.10 or MixinBooter for 1.12.2.",
      ru: "Моду нужна библиотека Mixin, которой нет в этой сборке Forge. Установите загрузчик Mixin из мод-менеджера: UniMixins для 1.7.10 или MixinBooter для 1.12.2.",
      uk: "Моду потрібна бібліотека Mixin, якої немає в цій збірці Forge. Встановіть завантажувач Mixin із мод-менеджера: UniMixins для 1.7.10 або MixinBooter для 1.12.2.",
      de: "Ein Mod braucht die Mixin-Bibliothek, die dieser Forge-Instanz fehlt. Installieren Sie im Mod-Manager einen Mixin-Loader: UniMixins für 1.7.10 oder MixinBooter für 1.12.2.",
      es: "Un mod necesita la biblioteca Mixin, que esta instancia de Forge no tiene. Instale un cargador de Mixin desde el gestor de mods: UniMixins para 1.7.10 o MixinBooter para 1.12.2.",
      fr: "Un mod a besoin de la bibliothèque Mixin, absente de cette instance Forge. Installez un chargeur Mixin depuis le gestionnaire de mods : UniMixins pour 1.7.10 ou MixinBooter pour 1.12.2.",
      pl: "Mod wymaga biblioteki Mixin, której nie ma w tej instancji Forge. Zainstaluj w menedżerze modów loader Mixin: UniMixins dla 1.7.10 albo MixinBooter dla 1.12.2.",
      pt: "Um mod precisa da biblioteca Mixin, que esta instância do Forge não tem. Instale um carregador de Mixin pelo gerenciador de mods: UniMixins para 1.7.10 ou MixinBooter para 1.12.2.",
      tr: "Bir mod, bu Forge kurulumunda olmayan Mixin kütüphanesine ihtiyaç duyuyor. Mod yöneticisinden bir Mixin yükleyici kurun: 1.7.10 için UniMixins, 1.12.2 için MixinBooter.",
    },
  },
  {
    // The "Problematic frame" of the JVM's fatal error log sits in a
    // graphics driver: atio6axx (AMD), nvoglv64 (NVIDIA), ig*icd64 (Intel),
    // a Mesa *_dri.so or a macOS GL driver bundle.
    id: GPU_DRIVER_CRASH_RULE_ID,
    priority: 75,
    pattern:
      "^(?:\\[[^\\]\\n]{1,40}\\] )?# +C +\\[(?:atio6axx|atioglxx|amdxx(?:32|64)|amdvlk(?:32|64)|nvoglv(?:32|64)|nvwgf2umx|ig\\w{1,12}icd(?:32|64)|igxelp\\w*|ig4dev\\w*|libnvidia-\\w+|libEGL_nvidia|\\w+_dri\\.so|libGLProgrammability|GLEngine|AMDRadeon\\w*|AppleIntel\\w*|libGFXShared)",
    flags: "im",
    messages: {
      en: "The game crashed inside the graphics card driver. Update the GPU driver from the AMD, NVIDIA or Intel website (a clean install helps). If it keeps crashing, turn off shaders and try without graphics mods.",
      ru: "Игра упала внутри драйвера видеокарты. Обновите драйвер с сайта AMD, NVIDIA или Intel (лучше чистой установкой). Если падения продолжатся, отключите шейдеры и попробуйте без графических модов.",
      uk: "Гра впала всередині драйвера відеокарти. Оновіть драйвер із сайту AMD, NVIDIA або Intel (краще чистим встановленням). Якщо падіння триватимуть, вимкніть шейдери й спробуйте без графічних модів.",
      de: "Das Spiel ist im Grafikkartentreiber abgestürzt. Aktualisieren Sie den Treiber von der Website von AMD, NVIDIA oder Intel (am besten als Neuinstallation). Stürzt es weiter ab, schalten Sie Shader aus und testen Sie ohne Grafik-Mods.",
      es: "El juego se cerró dentro del controlador de la tarjeta gráfica. Actualice el controlador desde la web de AMD, NVIDIA o Intel (mejor con una instalación limpia). Si sigue fallando, desactive los shaders y pruebe sin mods gráficos.",
      fr: "Le jeu a planté dans le pilote de la carte graphique. Mettez à jour le pilote depuis le site d’AMD, NVIDIA ou Intel (de préférence en installation propre). Si le plantage continue, désactivez les shaders et essayez sans mods graphiques.",
      pl: "Gra uległa awarii w sterowniku karty graficznej. Zaktualizuj sterownik ze strony AMD, NVIDIA lub Intel (najlepiej czystą instalacją). Jeśli awarie się powtarzają, wyłącz shadery i spróbuj bez modów graficznych.",
      pt: "O jogo travou dentro do driver da placa de vídeo. Atualize o driver pelo site da AMD, NVIDIA ou Intel (de preferência com instalação limpa). Se continuar travando, desative os shaders e teste sem mods gráficos.",
      tr: "Oyun ekran kartı sürücüsünün içinde çöktü. Sürücüyü AMD, NVIDIA veya Intel sitesinden güncelleyin (temiz kurulum daha iyi olur). Çökmeler sürerse gölgelendiricileri kapatıp grafik modları olmadan deneyin.",
    },
  },
  {
    // A file in mods/ the loader refuses outright: made for another loader,
    // for another Forge, or with broken metadata.
    id: INCOMPATIBLE_MOD_FILE_RULE_ID,
    priority: 87,
    pattern:
      "(?<!Skipping jar\\. )File \\S[^\\n]{0,200}? is an? (?:Fabric|Quilt|LiteLoader|Bukkit)[ -]mod and cannot be loaded|Found (?:§.)?\\d+ incompatible Fabric mod|Invalid mod file found|not a valid mod file|is for an old version of Minecraft Forge|Extracted mod jars found|contains a corrupt or misconfigured toml|Invalid modId found|Missing License Information in |mods\\.toml missing metadata for modid|Error reading fabric\\.mod\\.json file|Mods share ID with builtin mod|has mods that were not found",
    culpritPattern: INCOMPATIBLE_MOD_FILE_CULPRIT,
    messages: INCOMPATIBLE_MOD_FILE_MESSAGES,
  },
  {
    // The same verdict as printed by FML in the player's language.
    id: INCOMPATIBLE_MOD_FILE_RULE_ID,
    priority: 87,
    pattern:
      "является модом Fabric и не может быть загружен|є Fabric модом і не може бути завантаженим|ist eine Fabric-Mod und kann nicht geladen werden|est un mod Fabric et ne peut pas être chargé|es un mod de Fabric y no se puede cargar",
    culpritPattern: INCOMPATIBLE_MOD_FILE_CULPRIT,
    messages: INCOMPATIBLE_MOD_FILE_MESSAGES,
  },
  {
    // The loader names a mod that threw while it was being set up: its
    // constructor, an entrypoint, an event handler or a class it loads.
    id: MOD_FAILED_TO_LOAD_RULE_ID,
    priority: 83,
    pattern:
      "has failed to load correctly|has class loading errors|encountered an error (?:while dispatching|during the \\w+ event phase)|Failed to create mod instance\\. ModID: (?!neoforge,|forge,|minecraft,)|Could not execute entrypoint stage '\\w+' due to errors|Exception while loading entries for entrypoint|Failed to register automatic subscribers\\. ModID: (?!neoforge\\b|forge\\b|minecraft\\b)|-- Mod loading issue for: [\\w.-]+ --",
    culpritPattern: MOD_FAILED_TO_LOAD_CULPRIT,
    culpritFlags: "gim",
    messages: MOD_FAILED_TO_LOAD_MESSAGES,
  },
  {
    // The same verdict in Forge 1.12 and older, and "has failed to load
    // correctly" as printed by FML in the player's language.
    id: MOD_FAILED_TO_LOAD_RULE_ID,
    priority: 83,
    pattern:
      "Caught exception from |Failed to load new mod instance|Fatal errors were detected during the transition|не удалось правильно загрузить|не вдалося завантажити належним чином|konnte nicht korrekt geladen werden|n.a pas réussi à se charger correctement|no se ha cargado correctamente",
    culpritPattern: MOD_FAILED_TO_LOAD_CULPRIT,
    culpritFlags: "gim",
    messages: MOD_FAILED_TO_LOAD_MESSAGES,
  },
  {
    // FML's class loading and event errors in the player's language.
    id: MOD_FAILED_TO_LOAD_RULE_ID,
    priority: 83,
    pattern:
      "содержит ошибки при загрузке классов|містить помилки при завантаженні класів|hat Fehler beim Laden der Klasse|a des erreurs de chargement de classes|tiene errores de carga de clase|зіткнулася з помилкою при диспетчеризації події",
    culpritPattern: MOD_FAILED_TO_LOAD_CULPRIT,
    culpritFlags: "gim",
    messages: MOD_FAILED_TO_LOAD_MESSAGES,
  },
  {
    // The "Problematic frame" of the JVM's fatal error log is in macOS itself:
    // objc_msgSend in libobjc, AppKit or HIToolbox, reached from an old Java
    // build, LWJGL or a mod with native code.
    id: "macos_native_crash",
    priority: 74,
    pattern: "^(?:\\[[^\\]\\n]{1,40}\\] )?# +C +\\[(?:libobjc\\.A\\.dylib|AppKit|HIToolbox)",
    flags: "im",
    messages: {
      en: "The game crashed inside a macOS system library (libobjc). This usually comes from an old Java build or a mod that calls macOS directly, such as CocoaInput. Set Java back to automatic in the instance settings; if it keeps crashing, remove such mods.",
      ru: "Игра упала внутри системной библиотеки macOS (libobjc). Обычно причина в старой сборке Java или в моде, который обращается к macOS напрямую, например CocoaInput. Верните автоматический выбор Java в настройках сборки; если падения продолжатся, удалите такие моды.",
      uk: "Гра впала всередині системної бібліотеки macOS (libobjc). Зазвичай причина в старій збірці Java або в моді, який звертається до macOS напряму, наприклад CocoaInput. Поверніть автоматичний вибір Java в налаштуваннях збірки; якщо падіння триватимуть, видаліть такі моди.",
      de: "Das Spiel ist in einer Systembibliothek von macOS (libobjc) abgestürzt. Meist liegt es an einem alten Java-Build oder an einem Mod, der macOS direkt aufruft, etwa CocoaInput. Stellen Sie Java in den Instanzeinstellungen wieder auf automatisch; stürzt es weiter ab, entfernen Sie solche Mods.",
      es: "El juego se cerró dentro de una biblioteca del sistema de macOS (libobjc). Suele deberse a una versión antigua de Java o a un mod que llama directamente a macOS, como CocoaInput. Vuelva a poner Java en automático en la configuración de la instancia; si sigue fallando, elimine esos mods.",
      fr: "Le jeu a planté dans une bibliothèque système de macOS (libobjc). Cela vient en général d’une ancienne version de Java ou d’un mod qui appelle macOS directement, comme CocoaInput. Remettez Java en automatique dans les paramètres de l’instance ; si le plantage continue, supprimez ces mods.",
      pl: "Gra uległa awarii w bibliotece systemowej macOS (libobjc). Zwykle przyczyną jest stara wersja Javy albo mod, który wywołuje macOS bezpośrednio, np. CocoaInput. Przywróć automatyczny wybór Javy w ustawieniach instancji; jeśli awarie się powtarzają, usuń takie mody.",
      pt: "O jogo travou dentro de uma biblioteca do sistema macOS (libobjc). Geralmente a causa é uma versão antiga do Java ou um mod que chama o macOS diretamente, como o CocoaInput. Volte o Java para automático nas configurações da instância; se continuar travando, remova esses mods.",
      tr: "Oyun bir macOS sistem kütüphanesinin (libobjc) içinde çöktü. Bu genellikle eski bir Java sürümünden ya da CocoaInput gibi macOS'u doğrudan çağıran bir moddan kaynaklanır. Kurulum ayarlarından Java seçimini yeniden otomatik yapın; çökmeler sürerse bu tür modları kaldırın.",
    },
  },
  {
    id: "game_not_responding",
    priority: 71,
    exitCodes: [3489660927, -805306369],
    messages: {
      en: "The game stopped responding and was closed. A large modpack can take several minutes to load — give it time; if it freezes in-game, lower the render distance.",
      ru: "Игра перестала отвечать и была закрыта. Большая сборка может грузиться несколько минут — подождите; если зависает в игре, снизьте дальность прорисовки.",
      uk: "Гра перестала відповідати й була закрита. Велика збірка може завантажуватися кілька хвилин — зачекайте; якщо зависає в грі, зменште дальність промальовування.",
      de: "Das Spiel hat nicht mehr reagiert und wurde geschlossen. Ein großes Modpack kann mehrere Minuten zum Laden brauchen — warten Sie ab; wenn es im Spiel hängt, verringern Sie die Sichtweite.",
      es: "El juego dejó de responder y se cerró. Un modpack grande puede tardar varios minutos en cargar: espere; si se congela durante la partida, reduzca la distancia de renderizado.",
      fr: "Le jeu ne répondait plus et a été fermé. Un gros modpack peut mettre plusieurs minutes à charger — patientez ; s’il se fige en jeu, réduisez la distance d’affichage.",
      pl: "Gra przestała odpowiadać i została zamknięta. Duża paczka modów może ładować się kilka minut — poczekaj; jeśli zawiesza się w grze, zmniejsz zasięg renderowania.",
      pt: "O jogo parou de responder e foi fechado. Um modpack grande pode levar vários minutos para carregar — aguarde; se travar durante o jogo, diminua a distância de renderização.",
      tr: "Oyun yanıt vermeyi bıraktı ve kapatıldı. Büyük bir mod paketinin yüklenmesi birkaç dakika sürebilir — bekleyin; oyun içinde donuyorsa görüş mesafesini düşürün.",
    },
  },
  {
    id: "native_crash",
    priority: 20,
    pattern: "A fatal error has been detected by the Java Runtime Environment",
    exitCodes: [-1073741819, 3221225477, -1073740791, 3221226505],
    messages: {
      en: "The game crashed at the system level. Most often: outdated GPU driver or overlays (Discord, OBS, GeForce Experience). Update the driver and disable overlays.",
      ru: "Игра упала на уровне системы. Чаще всего виноват устаревший видеодрайвер или оверлеи (Discord, OBS, GeForce Experience). Обновите драйвер и отключите оверлеи.",
      uk: "Гра впала на рівні системи. Найчастіше винен застарілий відеодрайвер або оверлеї (Discord, OBS, GeForce Experience). Оновіть драйвер і вимкніть оверлеї.",
      de: "Das Spiel ist auf Systemebene abgestürzt. Meist liegt es an einem veralteten Grafiktreiber oder an Overlays (Discord, OBS, GeForce Experience). Aktualisieren Sie den Treiber und deaktivieren Sie Overlays.",
      es: "El juego falló a nivel del sistema. Lo más habitual: controlador gráfico desactualizado u overlays (Discord, OBS, GeForce Experience). Actualice el controlador y desactive los overlays.",
      fr: "Le jeu a planté au niveau du système. Le plus souvent : pilote graphique obsolète ou overlays (Discord, OBS, GeForce Experience). Mettez à jour le pilote et désactivez les overlays.",
      pl: "Gra uległa awarii na poziomie systemu. Najczęściej: nieaktualny sterownik karty graficznej lub nakładki (Discord, OBS, GeForce Experience). Zaktualizuj sterownik i wyłącz nakładki.",
      pt: "O jogo travou no nível do sistema. Na maioria das vezes: driver de vídeo desatualizado ou overlays (Discord, OBS, GeForce Experience). Atualize o driver e desative os overlays.",
      tr: "Oyun sistem düzeyinde çöktü. Çoğunlukla nedeni eski ekran kartı sürücüsü veya kaplamalardır (Discord, OBS, GeForce Experience). Sürücüyü güncelleyin ve kaplamaları kapatın.",
    },
  },
];

export interface CrashMatch {
  ruleId: string;
  messages: CrashRuleMessages;
  culprits: string[];
}

function isValidRule(rule: unknown): rule is CrashRule {
  const candidate = rule as Partial<CrashRule> | null;
  if (!candidate || typeof candidate.id !== "string") return false;

  const hasPattern = typeof candidate.pattern === "string";
  const hasAllPatterns =
    Array.isArray(candidate.allPatterns) && candidate.allPatterns.length > 0;
  const hasExitCodes =
    Array.isArray(candidate.exitCodes) &&
    candidate.exitCodes.length > 0 &&
    candidate.exitCodes.every((code) => typeof code === "number");
  if (!hasPattern && !hasAllPatterns && !hasExitCodes) return false;

  const messages = candidate.messages as Partial<CrashRuleMessages> | undefined;
  return (
    !!messages &&
    typeof messages.en === "string" &&
    typeof messages.ru === "string" &&
    typeof messages.uk === "string"
  );
}

const MAX_PATTERN_LENGTH = 500;
const MAX_PATTERNS_PER_RULE = 8;
const MAX_REMOTE_RULES = 200;
export const DEFAULT_CRASH_RULE_PRIORITY = 50;
const MAX_CRASH_RULE_PRIORITY = 1000;
const MAX_ADJACENT_QUANTIFIERS = 2;
const MAX_UNGATED_QUANTIFIERS = 1;
const MAX_UNGATED_UNSTOPPABLE = 0;
const MAX_PAIRED_UNSTOPPABLE = 0;
const MAX_AMBIGUOUS_ALTERNATION = 0;
const BROAD_SET_SIZE = 32;

const GROUP_PREFIX = /^\?(?::|=|!|<[=!]|<[A-Za-z_$][\w$]*>)/;

const OPEN_RANGE = /^\{\d*,\d*\}/;

const REPEAT_EXPANSION_CAP = MAX_ADJACENT_QUANTIFIERS + 1;
const MAX_EXPANDED_ATOMS = 1000;
const LARGE_REPEAT_BOUND = 128;
const MAX_WEIGHT_PRODUCT = 16384;

function isQuantifierAt(pattern: string, index: number): boolean {
  const char = pattern[index];
  if (char === "*" || char === "+") return true;
  return char === "{" && OPEN_RANGE.test(pattern.slice(index));
}

function findQuantifiedGroups(pattern: string): string[] {
  const bodies: string[] = [];
  const stack: number[] = [];
  let escaped = false;
  let inClass = false;

  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];

    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
      continue;
    }
    if (char === "[") {
      inClass = true;
      continue;
    }
    if (char === "(") {
      stack.push(index);
      continue;
    }
    if (char === ")") {
      const start = stack.pop();
      if (start === undefined) continue;
      if (isQuantifierAt(pattern, index + 1)) {
        const body = pattern.slice(start + 1, index);
        bodies.push(body.replace(GROUP_PREFIX, ""));
      }
    }
  }

  return bodies;
}

function containsQuantifier(body: string): boolean {
  let escaped = false;
  let inClass = false;
  let previous = "";

  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];

    if (escaped) {
      escaped = false;
      previous = "";
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
      continue;
    }
    if (char === "[") {
      inClass = true;
      previous = char;
      continue;
    }

    if (char === "*" || char === "+") return true;
    if (char === "?" && previous !== "(") return true;
    if (char === "{" && OPEN_RANGE.test(body.slice(index))) return true;

    previous = char;
  }

  return false;
}

function containsAlternation(body: string): boolean {
  let escaped = false;
  let inClass = false;

  for (const char of body) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
      continue;
    }
    if (char === "[") {
      inClass = true;
      continue;
    }
    if (char === "|") return true;
  }

  return false;
}

const LOOKAROUND_PREFIX = /^\?(?:=|!|<[=!])/;

interface CharSet {
  readonly chars: ReadonlySet<string>;
  readonly negated: boolean;
  readonly unknown: boolean;
}

const UNKNOWN_SET: CharSet = {
  chars: new Set(),
  negated: false,
  unknown: true,
};
const EMPTY_SET: CharSet = { chars: new Set(), negated: false, unknown: false };

const DIGITS = "0123456789";
const WORD_CHARS = `${DIGITS}abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_`;
const SPACE_CHARS = " \t\n\r\f\v    ﻿";

const SHORTHAND_SETS: Record<string, CharSet> = {
  d: { chars: new Set(DIGITS), negated: false, unknown: false },
  D: { chars: new Set(DIGITS), negated: true, unknown: false },
  w: { chars: new Set(WORD_CHARS), negated: false, unknown: false },
  W: { chars: new Set(WORD_CHARS), negated: true, unknown: false },
  s: { chars: new Set(SPACE_CHARS), negated: false, unknown: false },
  S: { chars: new Set(SPACE_CHARS), negated: true, unknown: false },
};

const CONTROL_ESCAPES: Record<string, string> = {
  n: "\n",
  r: "\r",
  t: "\t",
  f: "\f",
  v: "\v",
  "0": "\0",
};

const DOT_SET: CharSet = {
  chars: new Set("\n\r  "),
  negated: true,
  unknown: false,
};

function literalSet(char: string): CharSet {
  return { chars: new Set([char]), negated: false, unknown: false };
}

function intersect(left: CharSet, right: CharSet): CharSet {
  if (left.unknown) return right;
  if (right.unknown) return left;

  if (!left.negated && !right.negated) {
    const chars = new Set<string>();
    for (const char of left.chars) {
      if (right.chars.has(char)) chars.add(char);
    }
    return { chars, negated: false, unknown: false };
  }

  if (left.negated && right.negated) {
    const chars = new Set(left.chars);
    for (const char of right.chars) chars.add(char);
    return { chars, negated: true, unknown: false };
  }

  const positive = left.negated ? right : left;
  const negative = left.negated ? left : right;
  const chars = new Set<string>();
  for (const char of positive.chars) {
    if (!negative.chars.has(char)) chars.add(char);
  }
  return { chars, negated: false, unknown: false };
}

function isEmptySet(set: CharSet): boolean {
  return !set.negated && !set.unknown && set.chars.size === 0;
}

function isSubsetOf(inner: CharSet, outer: CharSet): boolean {
  if (outer.unknown) return true;
  if (inner.unknown) return outer.negated && outer.chars.size === 0;

  if (!outer.negated) {
    if (inner.negated) return false;
    for (const char of inner.chars) {
      if (!outer.chars.has(char)) return false;
    }
    return true;
  }

  if (inner.negated) {
    for (const char of outer.chars) {
      if (!inner.chars.has(char)) return false;
    }
    return true;
  }

  for (const char of inner.chars) {
    if (outer.chars.has(char)) return false;
  }
  return true;
}

function unionSets(sets: CharSet[]): CharSet {
  const chars = new Set<string>();
  let excluded: Set<string> | null = null;

  for (const set of sets) {
    if (set.unknown) return UNKNOWN_SET;
    if (set.negated) {
      if (excluded === null) {
        excluded = new Set(set.chars);
      } else {
        for (const char of Array.from(excluded)) {
          if (!set.chars.has(char)) excluded.delete(char);
        }
      }
    } else {
      for (const char of set.chars) chars.add(char);
    }
  }

  if (excluded !== null) {
    for (const char of chars) excluded.delete(char);
    return { chars: excluded, negated: true, unknown: false };
  }

  return { chars, negated: false, unknown: false };
}

function matchesChar(set: CharSet, char: string): boolean {
  if (set.unknown) return true;
  return set.negated ? !set.chars.has(char) : set.chars.has(char);
}

function isBroad(set: CharSet): boolean {
  return set.unknown || set.negated || set.chars.size >= BROAD_SET_SIZE;
}

function runsPastTheNewline(set: CharSet): boolean {
  return isBroad(set) && matchesChar(set, "\n");
}

interface Atom {
  readonly set: CharSet;
  readonly repeats: boolean;
  readonly mandatory: boolean;
  readonly ambiguous?: boolean;
  readonly branchRepeat?: boolean;
  readonly weight: number;
}

interface Quantifier {
  readonly present: boolean;
  readonly unbounded: boolean;
  readonly optional: boolean;
  readonly exact: number;
  readonly bound: number;
}

const NO_QUANTIFIER: Quantifier = {
  present: false,
  unbounded: false,
  optional: false,
  exact: 0,
  bound: 0,
};

function quantifierWeight(quantifier: Quantifier): number {
  if (quantifier.unbounded) return LARGE_REPEAT_BOUND;
  if (quantifier.bound >= 2) {
    return Math.min(quantifier.bound, LARGE_REPEAT_BOUND);
  }
  return 1;
}

function branchSets(branches: Atom[][]): CharSet[] {
  const sets: CharSet[] = [];
  for (const branch of branches) {
    for (const atom of branch) sets.push(atom.set);
  }
  return sets;
}

function branchesMustConsume(branches: Atom[][]): boolean {
  return branches.every((branch) => branch.some((atom) => atom.mandatory));
}

function leadingSet(branch: Atom[]): { set: CharSet; empty: boolean } {
  const sets: CharSet[] = [];

  for (const atom of branch) {
    if (isEmptySet(atom.set)) continue;
    sets.push(atom.set);
    if (atom.mandatory) return { set: unionSets(sets), empty: false };
  }

  return { set: unionSets(sets), empty: true };
}

function branchesAmbiguous(branches: Atom[][]): boolean {
  const leading = branches.map(leadingSet);

  for (let left = 0; left < leading.length; left += 1) {
    if (leading[left].empty) return true;
    for (let right = left + 1; right < leading.length; right += 1) {
      if (!isEmptySet(intersect(leading[left].set, leading[right].set))) {
        return true;
      }
    }
  }

  return false;
}

interface ChainScore {
  readonly length: number;
  readonly weightProduct: number;
  readonly ungated: number;
  readonly ungatedUnstoppable: number;
  readonly pairedUnstoppable: number;
  readonly ambiguousAlternation: number;
  readonly branchRepeat: number;
  readonly expansionOverflow: number;
}

const EMPTY_CHAIN: ChainScore = {
  length: 0,
  weightProduct: 1,
  ungated: 0,
  ungatedUnstoppable: 0,
  pairedUnstoppable: 0,
  ambiguousAlternation: 0,
  branchRepeat: 0,
  expansionOverflow: 0,
};

const AMBIGUOUS_ALTERNATION_CHAIN: ChainScore = {
  ...EMPTY_CHAIN,
  ambiguousAlternation: 1,
};

const BRANCH_REPEAT_CHAIN: ChainScore = {
  ...EMPTY_CHAIN,
  branchRepeat: 1,
};

const EXPANSION_OVERFLOW_CHAIN: ChainScore = {
  ...EMPTY_CHAIN,
  expansionOverflow: 1,
};

function worstChain(left: ChainScore, right: ChainScore): ChainScore {
  return {
    length: Math.max(left.length, right.length),
    weightProduct: Math.max(left.weightProduct, right.weightProduct),
    ungated: Math.max(left.ungated, right.ungated),
    ungatedUnstoppable: Math.max(
      left.ungatedUnstoppable,
      right.ungatedUnstoppable,
    ),
    pairedUnstoppable: Math.max(
      left.pairedUnstoppable,
      right.pairedUnstoppable,
    ),
    ambiguousAlternation: Math.max(
      left.ambiguousAlternation,
      right.ambiguousAlternation,
    ),
    branchRepeat: Math.max(left.branchRepeat, right.branchRepeat),
    expansionOverflow: Math.max(
      left.expansionOverflow,
      right.expansionOverflow,
    ),
  };
}

function separatorsAbsorbed(
  atoms: Atom[],
  from: number,
  to: number,
  shared: CharSet,
): boolean {
  for (let index = from; index < to; index += 1) {
    const atom = atoms[index];
    if (!atom.mandatory) continue;
    if (isEmptySet(atom.set)) return false;
    if (!isSubsetOf(atom.set, shared)) return false;
  }
  return true;
}

function chainScore(atoms: Atom[], gatedAtStart: boolean): ChainScore {
  let best = EMPTY_CHAIN;

  const gatedBefore: boolean[] = [];
  let gated = gatedAtStart;
  for (const atom of atoms) {
    gatedBefore.push(gated);
    if (atom.mandatory) gated = true;
  }

  for (let start = 0; start < atoms.length; start += 1) {
    const first = atoms[start];
    if (!first.repeats) continue;

    const open = !gatedBefore[start];
    let run = 1;
    let unstoppable = runsPastTheNewline(first.set) ? 1 : 0;
    let shared = first.set;
    let previous = start;

    best = worstChain(best, {
      ...EMPTY_CHAIN,
      length: run,
      ungated: open ? run : 0,
      ungatedUnstoppable: open ? unstoppable : 0,
      pairedUnstoppable: run > 1 ? unstoppable : 0,
    });

    for (let next = start + 1; next < atoms.length; next += 1) {
      const atom = atoms[next];
      if (!atom.repeats) continue;

      const candidate = intersect(shared, atom.set);
      if (isEmptySet(candidate)) continue;
      if (!separatorsAbsorbed(atoms, previous + 1, next, candidate)) break;

      shared = candidate;
      previous = next;
      run += 1;
      if (runsPastTheNewline(atom.set)) unstoppable += 1;
      best = worstChain(best, {
        ...EMPTY_CHAIN,
        length: run,
        ungated: open ? run : 0,
        ungatedUnstoppable: open ? unstoppable : 0,
        pairedUnstoppable: run > 1 ? unstoppable : 0,
      });

      if (run > MAX_ADJACENT_QUANTIFIERS) break;
    }
  }

  for (let start = 0; start < atoms.length; start += 1) {
    const first = atoms[start];
    if (first.weight <= 1) continue;

    let product = first.weight;
    let shared = first.set;
    let previous = start;

    best = worstChain(best, { ...EMPTY_CHAIN, weightProduct: product });

    for (let next = start + 1; next < atoms.length; next += 1) {
      const atom = atoms[next];
      if (atom.weight <= 1) continue;

      const candidate = intersect(shared, atom.set);
      if (isEmptySet(candidate)) continue;
      if (!separatorsAbsorbed(atoms, previous + 1, next, candidate)) break;

      shared = candidate;
      previous = next;
      product *= atom.weight;
      best = worstChain(best, { ...EMPTY_CHAIN, weightProduct: product });

      if (product > MAX_WEIGHT_PRODUCT) break;
    }
  }

  return best;
}

function scoreQuantifierChains(pattern: string): ChainScore {
  let index = 0;
  let worst = EMPTY_CHAIN;

  const readQuantifier = (): Quantifier => {
    const char = pattern[index];

    if (char === "*" || char === "+" || char === "?") {
      index += 1;
      if (pattern[index] === "?") index += 1;
      return {
        present: true,
        unbounded: char !== "?",
        optional: char !== "+",
        exact: 0,
        bound: char === "?" ? 1 : 0,
      };
    }

    if (char === "{") {
      const range = /^\{(\d*)(,?)(\d*)\}/.exec(pattern.slice(index));
      if (!range) return NO_QUANTIFIER;
      index += range[0].length;
      if (pattern[index] === "?") index += 1;
      const [, min, comma, max] = range;
      return {
        present: true,
        unbounded:
          (comma === "," && max === "") ||
          (max !== "" && Number(max) >= LARGE_REPEAT_BOUND),
        optional: min === "" || Number(min) === 0,
        exact: comma === "" && min !== "" ? Number(min) : 0,
        bound: max === "" ? 0 : Number(max),
      };
    }

    return NO_QUANTIFIER;
  };

  const readClassItem = (): string | CharSet | null => {
    const char = pattern[index];
    if (char !== "\\") {
      index += 1;
      return char;
    }

    index += 1;
    const escaped = pattern[index];
    if (escaped === undefined) return null;
    index += 1;

    if (SHORTHAND_SETS[escaped]) return SHORTHAND_SETS[escaped];
    if (CONTROL_ESCAPES[escaped] !== undefined) return CONTROL_ESCAPES[escaped];

    if (escaped === "x" || escaped === "u" || escaped === "c") {
      const digits = /^(?:\{[0-9a-fA-F]+\}|[0-9a-fA-F]{1,4})/.exec(
        pattern.slice(index),
      );
      if (digits) index += digits[0].length;
      return null;
    }

    if (escaped === "p" || escaped === "P") {
      const property = /^\{[^}]*\}/.exec(pattern.slice(index));
      if (property) index += property[0].length;
      return null;
    }

    return escaped;
  };

  const readClass = (): CharSet => {
    index += 1;
    let negated = false;
    if (pattern[index] === "^") {
      negated = true;
      index += 1;
    }

    const chars = new Set<string>();
    let excluded: Set<string> | null = null;
    let unknown = false;
    let previous: string | null = null;

    while (index < pattern.length) {
      if (pattern[index] === "]") {
        index += 1;
        break;
      }

      if (
        pattern[index] === "-" &&
        previous !== null &&
        index + 1 < pattern.length &&
        pattern[index + 1] !== "]"
      ) {
        index += 1;
        const upper = readClassItem();
        if (typeof upper === "string") {
          const from = previous.charCodeAt(0);
          const to = upper.charCodeAt(0);
          for (let code = from; code <= to && code - from < 1024; code += 1) {
            chars.add(String.fromCharCode(code));
          }
        } else {
          unknown = true;
        }
        previous = null;
        continue;
      }

      const item = readClassItem();
      if (item === null) {
        unknown = true;
        previous = null;
      } else if (typeof item === "string") {
        chars.add(item);
        previous = item;
      } else {
        if (item.negated) {
          if (excluded === null) {
            excluded = new Set(item.chars);
          } else {
            for (const char of Array.from(excluded)) {
              if (!item.chars.has(char)) excluded.delete(char);
            }
          }
        } else {
          for (const char of item.chars) chars.add(char);
        }
        previous = null;
      }
    }

    if (excluded !== null) {
      for (const char of chars) excluded.delete(char);
      return { chars: excluded, negated: !negated, unknown };
    }

    return { chars, negated, unknown };
  };

  const readBranch = (gatedAtStart: boolean): Atom[] => {
    const atoms: Atom[] = [];

    while (index < pattern.length) {
      const char = pattern[index];
      if (char === "|" || char === ")") break;

      if (char === "(") {
        index += 1;
        const prefix = GROUP_PREFIX.exec(pattern.slice(index));
        const lookaround = !!prefix && LOOKAROUND_PREFIX.test(prefix[0]);
        if (prefix) index += prefix[0].length;

        const gatedHere = gatedAtStart || atoms.some((atom) => atom.mandatory);

        const branches: Atom[][] = [readBranch(gatedHere)];
        while (pattern[index] === "|") {
          index += 1;
          branches.push(readBranch(gatedHere));
        }
        if (pattern[index] === ")") index += 1;

        const quantifier = readQuantifier();
        const repeated = quantifier.unbounded || quantifier.exact >= 2;

        const ambiguousHere =
          branches.length > 1 && branchesAmbiguous(branches);
        const branchRepeatHere =
          branches.length > 1 &&
          branches.some((branch) => branch.some((atom) => atom.repeats));
        const carriesAmbiguous = branches.some((branch) =>
          branch.some((atom) => atom.ambiguous),
        );
        const carriesBranchRepeat = branches.some((branch) =>
          branch.some((atom) => atom.branchRepeat),
        );

        if (repeated && ambiguousHere) {
          worst = worstChain(worst, AMBIGUOUS_ALTERNATION_CHAIN);
        }
        if (repeated && branchRepeatHere) {
          worst = worstChain(worst, BRANCH_REPEAT_CHAIN);
        }

        if (lookaround) {
          atoms.push({
            set: EMPTY_SET,
            repeats: false,
            mandatory: false,
            weight: 1,
          });
        } else if (
          branches.length === 1 &&
          (!quantifier.present || quantifier.exact >= 1)
        ) {
          const copies =
            quantifier.exact >= 2
              ? Math.min(quantifier.exact, REPEAT_EXPANSION_CAP)
              : 1;
          if (copies >= 2) {
            if (carriesAmbiguous) {
              worst = worstChain(worst, AMBIGUOUS_ALTERNATION_CHAIN);
            }
            if (carriesBranchRepeat) {
              worst = worstChain(worst, BRANCH_REPEAT_CHAIN);
            }
          }
          let pushed = 0;
          while (pushed < copies && atoms.length < MAX_EXPANDED_ATOMS) {
            atoms.push(...branches[0]);
            pushed += 1;
          }
          if (pushed < copies) {
            worst = worstChain(worst, EXPANSION_OVERFLOW_CHAIN);
          }
        } else {
          for (const branch of branches) {
            worst = worstChain(worst, chainScore(branch, gatedHere));
          }

          atoms.push({
            set:
              branches.length === 1
                ? unionSets(branchSets(branches))
                : EMPTY_SET,
            repeats: quantifier.unbounded,
            mandatory: !quantifier.optional && branchesMustConsume(branches),
            ambiguous: ambiguousHere || carriesAmbiguous,
            branchRepeat: branchRepeatHere || carriesBranchRepeat,
            weight: quantifierWeight(quantifier),
          });
        }

        continue;
      }

      let set: CharSet;
      let startAnchor = false;

      if (char === "[") {
        set = readClass();
      } else if (char === ".") {
        index += 1;
        set = DOT_SET;
      } else if (char === "^") {
        index += 1;
        set = EMPTY_SET;
        startAnchor = true;
      } else if (char === "$") {
        index += 1;
        set = EMPTY_SET;
      } else if (char === "\\") {
        const escaped = pattern[index + 1];
        if (escaped === "b" || escaped === "B") {
          index += 2;
          set = EMPTY_SET;
        } else if (escaped !== undefined && /[1-9]/.test(escaped)) {
          index += 2;
          while (index < pattern.length && /\d/.test(pattern[index]))
            index += 1;
          set = UNKNOWN_SET;
        } else {
          const item = readClassItem();
          set =
            item === null
              ? UNKNOWN_SET
              : typeof item === "string"
                ? literalSet(item)
                : item;
        }
      } else {
        index += 1;
        set = literalSet(char);
      }

      const quantifier = readQuantifier();
      atoms.push({
        set,
        repeats: quantifier.unbounded,
        mandatory: startAnchor || (!quantifier.optional && !isEmptySet(set)),
        weight: quantifierWeight(quantifier),
      });
    }

    return atoms;
  };

  const branches: Atom[][] = [readBranch(false)];
  while (pattern[index] === "|") {
    index += 1;
    branches.push(readBranch(false));
  }

  for (const branch of branches) {
    worst = worstChain(worst, chainScore(branch, false));
  }

  return worst;
}

export function describeUnsafePattern(pattern: string): string | null {
  if (pattern.length > MAX_PATTERN_LENGTH) {
    return `longer than ${MAX_PATTERN_LENGTH} characters`;
  }

  for (const body of findQuantifiedGroups(pattern)) {
    if (containsQuantifier(body)) {
      return "has a quantifier nested inside a repeated group";
    }
    if (containsAlternation(body)) {
      return "has an alternation inside a repeated group";
    }
  }

  const chain = scoreQuantifierChains(pattern);
  if (chain.expansionOverflow > 0) {
    return "nests counted repetitions deeper than the check can expand";
  }
  if (chain.branchRepeat > 0) {
    return "has a quantifier nested inside a repeated group";
  }
  if (chain.ambiguousAlternation > MAX_AMBIGUOUS_ALTERNATION) {
    return "repeats an alternation whose branches can match the same text";
  }
  if (chain.length > MAX_ADJACENT_QUANTIFIERS) {
    return `chains more than ${MAX_ADJACENT_QUANTIFIERS} overlapping quantifiers`;
  }
  if (chain.weightProduct > MAX_WEIGHT_PRODUCT) {
    return `chains overlapping repetitions whose bounds multiply past ${MAX_WEIGHT_PRODUCT}`;
  }
  if (chain.ungated > MAX_UNGATED_QUANTIFIERS) {
    return "chains overlapping quantifiers with nothing that has to match before them";
  }
  if (chain.pairedUnstoppable > MAX_PAIRED_UNSTOPPABLE) {
    return "chains a repetition of a set that runs past the newline with another repetition";
  }
  if (chain.ungatedUnstoppable > MAX_UNGATED_UNSTOPPABLE) {
    return "repeats a set that runs past the newline with nothing that has to match before it";
  }

  return null;
}

const ALLOWED_MATCH_FLAGS = "im";
const ALLOWED_CULPRIT_FLAGS = "gim";

function describeUnsafeFlags(flags: string, culprit: boolean): string | null {
  const allowed = culprit ? ALLOWED_CULPRIT_FLAGS : ALLOWED_MATCH_FLAGS;
  const seen = new Set<string>();

  for (const flag of flags) {
    if (!allowed.includes(flag)) {
      return `uses the flag "${flag}"; only "${allowed}" are allowed here`;
    }
    if (seen.has(flag)) return `repeats the flag "${flag}"`;
    seen.add(flag);
  }

  if (culprit && flags !== "" && !seen.has("g")) {
    return 'is missing the "g" flag, without which culprit extraction never advances';
  }

  return null;
}

function isBoundedPattern(pattern: string): boolean {
  return describeUnsafePattern(pattern) === null;
}

function normalizeRulePriority(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_CRASH_RULE_PRIORITY;
  }

  return Math.min(Math.max(Math.round(value), 0), MAX_CRASH_RULE_PRIORITY);
}

export function sanitizeCrashRules(rules: unknown): CrashRule[] {
  if (!Array.isArray(rules)) return [];

  return rules
    .filter((rule) => {
      if (!isValidRule(rule)) return false;

      try {
        if (rule.flags !== undefined) {
          if (typeof rule.flags !== "string") return false;
          if (describeUnsafeFlags(rule.flags, false)) return false;
        }
        if (rule.culpritFlags !== undefined) {
          if (typeof rule.culpritFlags !== "string") return false;
          if (describeUnsafeFlags(rule.culpritFlags, true)) return false;
        }
        if (rule.pattern) {
          if (!isBoundedPattern(rule.pattern)) return false;
          new RegExp(rule.pattern, rule.flags || "i");
        }
        if (rule.allPatterns) {
          if (
            !Array.isArray(rule.allPatterns) ||
            rule.allPatterns.length > MAX_PATTERNS_PER_RULE
          ) {
            return false;
          }
          for (const pattern of rule.allPatterns) {
            if (typeof pattern !== "string" || !isBoundedPattern(pattern)) {
              return false;
            }
            new RegExp(pattern, rule.flags || "i");
          }
        }
        if (rule.culpritPattern) {
          if (!isBoundedPattern(rule.culpritPattern)) return false;
          new RegExp(rule.culpritPattern, rule.culpritFlags || "gi");
        }
        return true;
      } catch {
        return false;
      }
    })
    .slice(0, MAX_REMOTE_RULES)
    .map((rule) => ({
      ...rule,
      priority: normalizeRulePriority(rule.priority),
    }));
}

export const MAX_CULPRITS = 5;

function extractCulprits(rule: CrashRule, text: string): string[] {
  if (!rule.culpritPattern || !text) return [];

  const culprits = new Set<string>();
  try {
    const culpritPattern = new RegExp(
      rule.culpritPattern,
      rule.culpritFlags || "gi",
    );
    let match: RegExpExecArray | null;
    while ((match = culpritPattern.exec(text)) && culprits.size < MAX_CULPRITS) {
      if (match[1]) culprits.add(match[1]);
      if (match.index === culpritPattern.lastIndex) {
        culpritPattern.lastIndex += 1;
      }
    }
  } catch {}

  return [...culprits];
}

function stripLogPrefix(line: string): string {
  return line.replace(/^(?:\[[^\]]*\]\s*)+:?\s*/, "");
}

const NON_FATAL_LOG_LINE = /Error rendering overlay|could not find refmap file/i;

function sanitizeSignature(line: string): string {
  return redactSecrets(line)
    .replace(/[A-Za-z]:\\[^\s"']+/g, (match) => match.split(/[\\/]/).pop() || match)
    .replace(/\/(?:[^\s"'/]+\/)+([^\s"'/]+)/g, "$1")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "<ip>")
    .replace(/\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b/gi, "<ip>")
    .replace(/\b(?:[\w-]+\.)+[a-z]{2,}(?=:\d{2,5}\b)/gi, "<host>")
    .replace(
      /\b(?:for user|user|username|player|profile)\s+([\w.-]{3,16})/gi,
      (match, name: string) => match.slice(0, match.length - name.length) + "<user>",
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function extractCrashSignature(text: string, exitCode?: number): string {
  const parts: string[] = [];

  if (text) {
    const description = text.match(/^\s*Description:\s*(.+)$/m);
    if (description?.[1]) parts.push(description[1].trim());

    const relevant =
      /[\w.$]*(?:Exception|Error)\b|invalid or corrupt|could not (?:find|load)|error in opening zip|unexpected end of|no space left|caused by|failed to|fatal/i;
    const errorLine = text
      .split(/\r?\n/)
      .map((line) => stripLogPrefix(line.trim()))
      .find(
        (line) =>
          line &&
          !/^Description:/i.test(line) &&
          relevant.test(line) &&
          !NON_FATAL_LOG_LINE.test(line),
      );
    if (errorLine && !parts.includes(errorLine)) parts.push(errorLine);
  }

  if (parts.length === 0 && typeof exitCode === "number") {
    parts.push(`exit code ${exitCode}`);
  }

  return sanitizeSignature(parts.join(" | ")).slice(0, 200);
}

export interface CrashPattern {
  pattern: string;
  flags: string;
}

export type CrashPatternVerdict = (pattern: string, flags: string) => boolean;

export function crashPatternKey(pattern: string, flags: string): string {
  return `${flags}\u0000${pattern}`;
}

function rulePatternList(rule: CrashRule): string[] {
  if (rule.allPatterns?.length) return rule.allPatterns;
  return rule.pattern ? [rule.pattern] : [];
}

export function crashRulePatterns(rules: CrashRule[]): CrashPattern[] {
  const seen = new Set<string>();
  const patterns: CrashPattern[] = [];

  for (const rule of rules) {
    const flags = rule.flags ?? "i";
    for (const pattern of rulePatternList(rule)) {
      const key = crashPatternKey(pattern, flags);
      if (seen.has(key)) continue;
      seen.add(key);
      patterns.push({ pattern, flags });
    }
  }

  return patterns;
}

export function crashRuleCulpritPattern(rule: CrashRule): CrashPattern | null {
  if (!rule.culpritPattern) return null;
  return { pattern: rule.culpritPattern, flags: rule.culpritFlags || "gi" };
}

function isRuleMatched(
  rule: CrashRule,
  matched: CrashPatternVerdict,
  exitCode?: number,
): boolean {
  const flags = rule.flags ?? "i";
  const patterns = rulePatternList(rule);

  if (
    patterns.length &&
    patterns.every((pattern) => matched(pattern, flags))
  ) {
    return true;
  }

  return (
    typeof exitCode === "number" && rule.exitCodes?.includes(exitCode) === true
  );
}

export function selectCrashRule(
  rules: CrashRule[],
  matched: CrashPatternVerdict,
  exitCode?: number,
): CrashRule | null {
  let best: CrashRule | null = null;
  let bestPriority = -Infinity;

  for (const rule of rules) {
    const priority = rule.priority ?? DEFAULT_CRASH_RULE_PRIORITY;
    if (priority <= bestPriority) continue;
    if (!isRuleMatched(rule, matched, exitCode)) continue;

    best = rule;
    bestPriority = priority;
  }

  return best;
}

const FABRIC_API_MISSING_MESSAGES: CrashRuleMessages = {
  en: "Fabric API is not installed — the mods in this instance need it. Install Fabric API from the mod manager.",
  ru: "Не установлен Fabric API — без него моды сборки не работают. Установите Fabric API в мод-менеджере.",
  uk: "Не встановлено Fabric API — без нього моди збірки не працюють. Встановіть Fabric API у мод-менеджері.",
  de: "Fabric API ist nicht installiert — die Mods dieser Instanz brauchen es. Installieren Sie Fabric API im Mod-Manager.",
  es: "Fabric API no está instalado y los mods de esta instancia lo necesitan. Instale Fabric API desde el gestor de mods.",
  fr: "Fabric API n’est pas installé — les mods de cette instance en ont besoin. Installez Fabric API depuis le gestionnaire de mods.",
  pl: "Fabric API nie jest zainstalowane — mody tej instancji go wymagają. Zainstaluj Fabric API w menedżerze modów.",
  pt: "O Fabric API não está instalado — os mods desta instância precisam dele. Instale o Fabric API pelo gerenciador de mods.",
  tr: "Fabric API kurulu değil — bu kurulumdaki modların ona ihtiyacı var. Fabric API'yi mod yöneticisinden kurun.",
};

const TICKING_PLAYER_MOD_MESSAGES: CrashRuleMessages = {
  en: "The game crashed while updating the player — this is a bug in a mod’s code, not a damaged world, so there is no need to restore it. Update or disable the mod the error came from.",
  ru: "Игра упала при обработке персонажа — это ошибка в коде мода, а не повреждение мира, восстанавливать мир не нужно. Обновите или отключите мод, в котором произошла ошибка.",
  uk: "Гра впала під час обробки персонажа — це помилка в коді мода, а не пошкодження світу, відновлювати світ не потрібно. Оновіть або вимкніть мод, у якому сталася помилка.",
  de: "Das Spiel ist beim Verarbeiten der Spielfigur abgestürzt — das ist ein Fehler im Code eines Mods, die Welt ist nicht beschädigt und muss nicht wiederhergestellt werden. Aktualisieren oder deaktivieren Sie den Mod, aus dem der Fehler stammt.",
  es: "El juego se cerró al procesar al jugador: es un error en el código de un mod, no un mundo dañado, así que no hace falta restaurarlo. Actualice o desactive el mod que causó el error.",
  fr: "Le jeu a planté pendant la mise à jour du joueur — c’est un bug dans le code d’un mod, pas un monde endommagé, inutile de le restaurer. Mettez à jour ou désactivez le mod à l’origine de l’erreur.",
  pl: "Gra uległa awarii podczas przetwarzania postaci gracza — to błąd w kodzie moda, a nie uszkodzony świat, więc nie trzeba go przywracać. Zaktualizuj albo wyłącz mod, w którym wystąpił błąd.",
  pt: "O jogo travou ao processar o jogador — é um bug no código de um mod, não um mundo danificado, então não é preciso restaurá-lo. Atualize ou desative o mod em que o erro ocorreu.",
  tr: "Oyun, oyuncu karakteri işlenirken çöktü — bu bir modun kodundaki hata, dünya bozulmadı ve geri yüklemeye gerek yok. Hatanın çıktığı modu güncelleyin veya devre dışı bırakın.",
};

const MOD_NEWER_JAVA_MESSAGES: CrashRuleMessages = {
  en: "A mod was built for a newer Java and Minecraft version than this instance uses. Install the version of the mod made for your Minecraft version in the mod manager, or remove it.",
  ru: "Мод собран под более новую Java и версию игры, чем у этой сборки. Нужна версия мода для вашей версии Minecraft — замените его в мод-менеджере или удалите.",
  uk: "Мод зібрано під новішу Java і версію гри, ніж у цієї збірки. Потрібна версія мода для вашої версії Minecraft — замініть його в мод-менеджері або видаліть.",
  de: "Ein Mod wurde für eine neuere Java- und Minecraft-Version gebaut, als diese Instanz nutzt. Installieren Sie im Mod-Manager die Version des Mods für Ihre Minecraft-Version oder entfernen Sie ihn.",
  es: "Un mod se compiló para una versión de Java y de Minecraft más nueva que la de esta instancia. Instale en el gestor de mods la versión del mod para su versión de Minecraft o elimínelo.",
  fr: "Un mod a été compilé pour une version de Java et de Minecraft plus récente que celle de cette instance. Installez dans le gestionnaire de mods la version du mod prévue pour votre version de Minecraft, ou supprimez-le.",
  pl: "Mod został zbudowany dla nowszej Javy i wersji Minecrafta niż ta instancja. Zainstaluj w menedżerze modów wersję moda dla swojej wersji Minecrafta albo go usuń.",
  pt: "Um mod foi compilado para um Java e uma versão do Minecraft mais novos que os desta instância. Instale no gerenciador de mods a versão do mod para a sua versão do Minecraft ou remova-o.",
  tr: "Bir mod, bu kurulumun kullandığından daha yeni bir Java ve Minecraft sürümü için derlenmiş. Mod yöneticisinden modun Minecraft sürümünüze uygun sürümünü kurun veya modu kaldırın.",
};

// "requires any version of fabric-api, which is missing", and the older
// "requires {fabric @ [*]}" and "{depends fabric-api @ [*]}".
const FABRIC_MISSING_ID =
  /(?:of (?:mod )?|requires \{|depends on mod \{|\{depends )([\w.+-]+)(?:, which is missing| @)/g;
// "fabric" is what Fabric API was called before 1.19.
const FABRIC_API_ID = /^fabric(?:-api)?$|^fabric-[a-z0-9-]+-v\d+$/i;
const PLAYER_ENTITY_TYPE = "minecraft:player";
const TRANSFORMER_FRAME = /\bat TRANSFORMER\/([a-z][a-z0-9_]*)@/g;
const CORE_MOD_ID = /^(?:minecraft|neoforge|forge|fml\w*|fabric\w*)$/;
const MOD_LOADING_ISSUE = /-- Mod loading issue for: (\S+) --/;
const MIXIN_PLUGIN_OUTGROWN =
  /for mixin config \[([a-z0-9_-]+)(?:\.[\w-]+)*\][^\n]*UnsupportedClassVersionError/i;
const CLASS_FILE_VERSIONS =
  /class file version (\d+)(?:\.\d+)?\), this version of the Java Runtime only recognizes class file versions up to (\d+)/;
const CLASS_FILE_JAVA_OFFSET = 44;
// Fabric checks a mod's Java requirement itself: "Mod 'Foo' (foo) 1.0
// requires version 21 or later of 'OpenJDK 64-Bit Server VM' (java), but only
// the wrong version is present: 17!"
const FABRIC_JAVA_REQUIREMENT =
  /Mod '[^'\n]*' \(([\w.+-]+)\)[^\n]*? requires version \d+[^\n]*?\(java\), but only the wrong version is present: (\d+)/;

export interface CrashMatchContext {
  requiredJavaMajor?: number;
}

function missingFabricDependencies(text: string): string[] {
  const ids = new Set<string>();
  for (const match of text.matchAll(FABRIC_MISSING_ID)) ids.add(match[1]);
  return [...ids];
}

function firstModFrame(text: string, from: number): string | null {
  for (const match of text.slice(from).matchAll(TRANSFORMER_FRAME)) {
    if (!CORE_MOD_ID.test(match[1])) return match[1];
  }
  return null;
}

function playerCrashStart(text: string): number {
  const entity = text.indexOf(`Entity Type: ${PLAYER_ENTITY_TYPE}`);
  const head = entity === -1 ? text : text.slice(0, entity);
  return Math.max(head.lastIndexOf("Description:"), 0);
}

function modBuiltForNewerJava(text: string, requiredJavaMajor: number): boolean {
  const match = CLASS_FILE_VERSIONS.exec(text);
  if (match) {
    return Number(match[2]) - CLASS_FILE_JAVA_OFFSET >= requiredJavaMajor;
  }
  const fabric = FABRIC_JAVA_REQUIREMENT.exec(text);
  return !!fabric && Number(fabric[2]) >= requiredJavaMajor;
}

export function newerJavaModCulprit(text: string): string | null {
  const loadingIssue = MOD_LOADING_ISSUE.exec(text)?.[1];
  if (loadingIssue) return loadingIssue;

  const mixinPlugin = MIXIN_PLUGIN_OUTGROWN.exec(text)?.[1];
  if (mixinPlugin) return mixinPlugin;

  const fabricMod = FABRIC_JAVA_REQUIREMENT.exec(text)?.[1];
  if (fabricMod) return fabricMod;

  const error = text.search(CLASS_FILE_VERSIONS);
  return error === -1 ? null : firstModFrame(text, error);
}

// A fatal Mixin failure that surfaced while the loader was setting a mod up:
// the mixin's owner, not the mod being set up, is what to update or remove.
const FATAL_MIXIN_FAILURE =
  /MixinApplyError|Critical injection failure|MixinTransformerError|Mixin transformation of [\w.$/]+ failed/;
const MIXIN_RULE_ID = "mixin_error";
const OUT_OF_MEMORY_RULE_ID = "out_of_memory";
const HEAP_EXHAUSTED =
  /java\.lang\.OutOfMemoryError(?:: (?:Java heap space|GC overhead limit exceeded|Direct buffer memory))?\s*$/m;

export function refineCrashMatch(
  match: CrashMatch | null,
  text: string,
  context: CrashMatchContext = {},
): CrashMatch | null {
  if (!match || !text) return match;

  if (match.ruleId === "fabric_missing_dep") {
    const missing = missingFabricDependencies(text);
    if (missing.length > 0 && missing.every((id) => FABRIC_API_ID.test(id))) {
      return {
        ruleId: FABRIC_API_MISSING_RULE_ID,
        messages: FABRIC_API_MISSING_MESSAGES,
        culprits: [],
      };
    }
    return match;
  }

  if (match.ruleId === MOD_FAILED_TO_LOAD_RULE_ID) {
    // The mod only failed because of something with its own rule: a fatal
    // mixin, or the heap running out while it was being set up.
    const cause = FATAL_MIXIN_FAILURE.test(text)
      ? MIXIN_RULE_ID
      : HEAP_EXHAUSTED.test(text)
        ? OUT_OF_MEMORY_RULE_ID
        : null;
    const rule = cause
      ? BUILT_IN_CRASH_RULES.find((entry) => entry.id === cause)
      : undefined;
    if (!rule) return match;
    return {
      ruleId: rule.id,
      messages: rule.messages,
      culprits: extractCulprits(rule, text),
    };
  }

  if (match.ruleId === "ticking_entity") {
    if (match.culprits[0] !== PLAYER_ENTITY_TYPE) return match;
    const mod = firstModFrame(text, playerCrashStart(text));
    return {
      ruleId: TICKING_PLAYER_MOD_RULE_ID,
      messages: TICKING_PLAYER_MOD_MESSAGES,
      culprits: mod ? [mod] : [],
    };
  }

  if (match.ruleId === UNSUPPORTED_JAVA_RULE_ID) {
    const required = context.requiredJavaMajor;
    if (!required || !modBuiltForNewerJava(text, required)) return match;
    const mod = newerJavaModCulprit(text);
    return {
      ruleId: MOD_NEWER_JAVA_RULE_ID,
      messages: MOD_NEWER_JAVA_MESSAGES,
      culprits: mod ? [mod] : [],
    };
  }

  return match;
}

export function matchCrashRules(
  text: string,
  rules: CrashRule[] = BUILT_IN_CRASH_RULES,
  exitCode?: number,
  context: CrashMatchContext = {},
): CrashMatch | null {
  const best = selectCrashRule(
    rules,
    (pattern, flags) => {
      if (!text) return false;
      try {
        return new RegExp(pattern, flags).test(text);
      } catch {
        return false;
      }
    },
    exitCode,
  );

  if (!best) return null;

  return refineCrashMatch(
    {
      ruleId: best.id,
      messages: best.messages,
      culprits: extractCulprits(best, text),
    },
    text,
    context,
  );
}
